<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Application\Bidding\AwardService;
use App\Application\Bidding\BidOpeningService;
use App\Application\Bidding\EvaluationService;
use App\Application\Budget\CafService;
use App\Application\Contract\ContractService;
use App\Application\MYCA\MycaService;
use App\Application\Planning\PlanningPolicyReader;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Procurement\PurchaseRequestService;
use App\Domain\Bidding\SealedBidVault;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;
use App\Models\BidOpening;
use App\Models\FinalPpmpItem;
use App\Models\MycaRequest;
use App\Models\ProcurementActivity;
use App\Models\ProcurementPosting;
use App\Models\ProjectProposal;
use App\Models\PurchaseRequest;
use Illuminate\Contracts\Container\Container;

/**
 * The Phase 2.5 and Phase 3 gates, attached to transitions in
 * ProcurementFoundationSeeder (docs/diagrams/07 "Where gates attach").
 * Services are resolved when a gate runs, not when the registry is built.
 */
final class ProcurementGates
{
    public function __construct(private readonly Container $app) {}

    /** @return list<Gate> */
    public function all(): array
    {
        $pr = fn (GateContext $c): PurchaseRequest => PurchaseRequest::query()->findOrFail($c->instance->entity_id);
        $activity = fn (GateContext $c): ProcurementActivity => ProcurementActivity::query()->findOrFail($c->instance->entity_id);
        $prs = fn (): PurchaseRequestService => $this->app->make(PurchaseRequestService::class);
        $activities = fn (): ProcurementActivityService => $this->app->make(ProcurementActivityService::class);
        $openings = fn (): BidOpeningService => $this->app->make(BidOpeningService::class);
        $awards = fn (): AwardService => $this->app->make(AwardService::class);
        $contracts = fn (): ContractService => $this->app->make(ContractService::class);

        return [
            // Purchase Request (FR-PRC-002 to FR-PRC-004)
            new ProblemListGate('procurement.pr.lineage', 'purchase_request', 'Every upstream link is in place.',
                fn (GateContext $c): array => $prs()->lineageProblems(FinalPpmpItem::query()->findOrFail($pr($c)->final_ppmp_item_id))),
            new ProblemListGate('procurement.pr.within_plan', 'purchase_request', 'Within the plan line and the remaining allocation.',
                fn (GateContext $c): array => $prs()->planProblems($pr($c))),
            new ProblemListGate('procurement.pr.myca', 'purchase_request', 'MYCA is not needed, or a valid MYCA is recorded.',
                fn (GateContext $c): array => $prs()->mycaProblems($pr($c))),

            // Activity, before bidding (FR-PRC-009, FR-PRC-011, FR-MYCA-004)
            new ProblemListGate('procurement.activity.caf_valid', 'procurement_activity', 'An issued CAF is present.',
                fn (GateContext $c): array => $this->app->make(CafService::class)->validFor($activity($c)) === null ? ['The activity has no valid issued CAF.'] : []),
            new ProblemListGate('procurement.mode.decision_recorded', 'procurement_activity', 'The mode decision and justification are recorded.',
                fn (GateContext $c): array => self::modeProblems($activity($c), $c)),
            new ProblemListGate('procurement.activity.myca', 'procurement_activity', 'MYCA is not needed, or a valid MYCA is recorded.',
                fn (GateContext $c): array => $prs()->mycaProblems(PurchaseRequest::query()->findOrFail($activity($c)->purchase_request_id))),
            new ProblemListGate('procurement.activity.calendar_set', 'procurement_activity', 'The Calendar of Activities sets the deadline and opening.',
                fn (GateContext $c): array => $activities()->calendarProblems($activity($c))),
            new ProblemListGate('procurement.activity.posting_recorded', 'procurement_activity', 'A posting is recorded.',
                fn (GateContext $c): array => ProcurementPosting::query()->where('procurement_activity_id', $c->instance->entity_id)->exists() ? [] : ['Record where and when the opportunity was posted.']),

            new ProblemListGate('procurement.activity.not_suspended', 'procurement_activity', 'The activity is not suspended.',
                fn (GateContext $c): array => $activity($c)->suspended_at === null ? [] : ['The activity is suspended: '.$activity($c)->suspend_reason.' Resume it first.']),

            // Bidding (FR-BID-002 to FR-BID-007)
            new ProblemListGate('bidding.key_custody', 'procurement_activity', 'Sealed-bid key custody is configured.',
                fn (): array => $this->app->make(SealedBidVault::class)->isConfigured() ? [] : ['Who holds the sealed-bid key is not decided yet (decision register, open item 3).']),
            new ProblemListGate('bidding.intake_closed', 'procurement_activity', 'Bid intake is closed.',
                fn (GateContext $c): array => BidOpening::query()->where('procurement_activity_id', $c->instance->entity_id)->whereNotNull('intake_closed_at')->exists() ? [] : ['Close bid intake after the deadline first.']),
            new ProblemListGate('bidding.opening.quorum', 'procurement_activity', 'Quorum and observers satisfy the configured rule.',
                fn (GateContext $c): array => [...$openings()->quorumProblems($activity($c)), ...($activities()->irrDeadlinesEnforced() ? $openings()->invitationProblems($activity($c)) : [])]),
            new ProblemListGate('bidding.opening.video', 'procurement_activity', 'The opening video rule is satisfied.',
                fn (GateContext $c): array => $openings()->videoProblems($activity($c))),
            new ProblemListGate('bidding.ranking.ready', 'procurement_activity', 'The abstract and ranking are current.',
                fn (GateContext $c): array => $this->app->make(EvaluationService::class)->rankingProblems($activity($c))),
            new ProblemListGate('bidding.postqual.passed', 'procurement_activity', 'A bidder passed post-qualification.',
                fn (GateContext $c): array => $this->app->make(EvaluationService::class)->passedPostQualification($activity($c)) === null ? ['No bidder has passed post-qualification.'] : []),
            new ProblemListGate('bidding.no_open_protest', 'procurement_activity', 'No protest or motion is pending.',
                fn (GateContext $c): array => ($n = $awards()->openProtests($activity($c))) === 0 ? [] : [$n.' protest(s) or motion(s) for reconsideration are unresolved.']),

            // Award (FR-BID-010 to FR-BID-012)
            new ProblemListGate('award.resolution_recorded', 'procurement_activity', 'The BAC resolution is recorded.',
                fn (GateContext $c): array => $awards()->current($activity($c))?->status === 'recommended' ? [] : ['Record the BAC resolution recommending the award.']),
            new ProblemListGate('award.funding', 'procurement_activity', 'The award is within the certified funds.',
                fn (GateContext $c): array => $awards()->fundingProblems($activity($c))),
            new ProblemListGate('award.conflict_check', 'procurement_activity', 'The conflict-of-interest check is recorded and clear.',
                fn (GateContext $c): array => $awards()->conflictProblems($activity($c))),
            new ProblemListGate('award.supplier_eligible', 'procurement_activity', 'The supplier is eligible (not suspended or blacklisted).',
                fn (GateContext $c): array => $awards()->supplierProblems($activity($c))),
            new AwardEpaGate($this->app->make(PlanningPolicyReader::class), fn (): CafService => $this->app->make(CafService::class), $prs),

            // Contract (FR-CON-002, FR-CON-003)
            new ProblemListGate('contract.signed', 'procurement_activity', 'Every required signature is recorded.',
                fn (GateContext $c): array => $contracts()->signatureProblems($activity($c))),
            new ProblemListGate('contract.performance_security', 'procurement_activity', 'The performance security is validated.',
                fn (GateContext $c): array => $contracts()->securityProblems($activity($c))),

            // MYCA (FR-MYCA-003)
            new ProblemListGate('myca.issuance_evidence', 'myca_request', 'The issuance details and evidence are recorded.',
                fn (GateContext $c): array => $this->app->make(MycaService::class)->issuanceProblems(MycaRequest::query()->findOrFail($c->instance->entity_id))),
        ];
    }

    /** @return list<string> */
    private static function modeProblems(ProcurementActivity $activity, GateContext $context): array
    {
        if ($activity->mode_code === null || trim((string) $activity->mode_justification) === '') {
            return ['Record the selected mode and its justification first.'];
        }

        // The person approving is the person who recorded the decision.
        return (int) $activity->mode_decided_by === (int) $context->actor->id ? [] : ['The mode decision was recorded by someone else; the person deciding approves it.'];
    }
}
