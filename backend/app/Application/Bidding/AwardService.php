<?php

declare(strict_types=1);

namespace App\Application\Bidding;

use App\Application\Budget\CafService;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningPolicyReader;
use App\Application\Policy\NumberGenerator;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Procurement\ProcurementRecords;
use App\Application\Supplier\SupplierService;
use App\Models\Award;
use App\Models\BacResolution;
use App\Models\BidProtest;
use App\Models\BidSubmission;
use App\Models\ProcurementActivity;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

/**
 * FR-BID-009 to FR-BID-012. Award sits in the Bidding context, as open item 9
 * recommends. The BAC records a resolution recommending the post-qualified
 * bidder; the conflict-of-interest and beneficial-ownership check is recorded
 * by a person (its exact content still needs validation, FR-BID-011); the
 * HoPE approves with step-up through the approve_award transition, and the
 * Notice of Award follows. An unresolved protest blocks every downstream step
 * as a gate, not a banner. The filing periods of IRR Sec. 83 are enforced once loaded
 * (bidding.protest_periods); the decision periods are shown as due dates.
 */
final class AwardService
{
    public const CONFLICT_ANSWERS = ['clear', 'flagged', 'not_applicable'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementActivityService $activities,
        private readonly EvaluationService $evaluations,
        private readonly SupplierService $suppliers,
        private readonly CafService $cafs,
        private readonly NumberGenerator $numbers,
        private readonly PlanningPolicyReader $policies,
        private readonly ProcurementRecords $records,
        private readonly Clock $clock,
    ) {}

    /* ------------------------------------------------------- Protests */

    public function fileProtest(ProcurementActivity $activity, string $kind, ?int $supplierId, string $contestedDecision, string $grounds, User $actor, ?string $requestId, ?string $notifiedOn = null): BidProtest
    {
        $this->authorization->authorize($actor, 'bidding.protest.record', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['opened', 'evaluating', 'post_qualifying', 'recommended', 'hope_approved', 'noa_issued', 'contracted']);

        if (! in_array($kind, ['motion_for_reconsideration', 'protest'], true)) {
            throw new BusinessValidationException('PROTEST_KIND_UNKNOWN', 'Use motion_for_reconsideration or protest.', ['kind' => ['Unknown kind.']]);
        }

        $this->assertFiledInTime($activity, $kind, $supplierId, $notifiedOn);

        return DB::transaction(function () use ($activity, $kind, $supplierId, $contestedDecision, $grounds, $actor, $requestId, $notifiedOn): BidProtest {
            $protest = BidProtest::query()->create([
                'id' => Ulid::generate()->toString(), 'business_number' => $this->numbers->next('bidding.protest', ['fiscal_year' => (string) $activity->fiscal_year]),
                'procurement_activity_id' => $activity->id, 'supplier_id' => $supplierId, 'kind' => $kind, 'contested_decision' => $contestedDecision,
                'grounds' => $grounds, 'filed_at' => $this->clock->now(), 'received_by' => $actor->id, 'status' => 'filed', 'notified_on' => $notifiedOn,
            ]);
            $this->records->audit($actor, 'bidding.protest.filed', 'procurement_activity', $activity->id, $activity->office_id, null, ['protest' => $protest->business_number, 'kind' => $kind, 'supplier_id' => $supplierId], null, $requestId);

            return $protest;
        });
    }

    /** The periods of IRR Sec. 83 and 84.1 in calendar days, or null while they are not loaded. @return array<string, int>|null */
    public function protestPeriods(): ?array
    {
        $policy = $this->policies->activeVersion('bidding.protest_periods');

        return $policy === null ? null : array_map('intval', $this->policies->rules($policy));
    }

    /** When the BAC (Sec. 83.1) or the HoPE (Sec. 84.1) must decide, counted from the filing; null while not loaded. */
    public function decisionDueOn(BidProtest $protest): ?string
    {
        $periods = $this->protestPeriods();

        if ($periods === null || $protest->filed_at === null) {
            return null;
        }

        $days = $protest->kind === 'protest' ? ($periods['protest_decision_days'] ?? 7) : ($periods['reconsideration_decision_days'] ?? 7);

        return $protest->filed_at->copy()->addDays($days)->format('Y-m-d');
    }

    /**
     * IRR Sec. 83: a request for reconsideration within 3 calendar days of the bidder's notice of the BAC
     * decision; a protest to the HoPE only after a request for reconsideration by the same bidder was
     * denied, within 7 calendar days of its receipt of the denial. Not checked while the periods are not loaded.
     */
    private function assertFiledInTime(ProcurementActivity $activity, string $kind, ?int $supplierId, ?string $notifiedOn): void
    {
        $periods = $this->protestPeriods();

        if ($periods === null) {
            return;
        }

        $today = $this->clock->now()->format('Y-m-d');

        if ($notifiedOn === null || $notifiedOn > $today) {
            throw new BusinessValidationException('PROTEST_NOTICE_DATE_REQUIRED', 'Give the date the bidder received the decision it contests, not in the future (IRR Sec. 83).', ['notified_on' => ['Required.']]);
        }

        if ($kind === 'protest') {
            $denied = BidProtest::query()->where('procurement_activity_id', $activity->id)->where('kind', 'motion_for_reconsideration')
                ->where('supplier_id', $supplierId)->where('decision', 'denied')->orderByDesc('resolved_at')->first();

            if ($supplierId === null || $denied === null) {
                throw new BusinessValidationException('PROTEST_NEEDS_RECONSIDERATION', 'A protest to the HoPE needs a prior request for reconsideration by the same bidder, denied by the BAC (IRR Sec. 83).', ['kind' => ['File and resolve the request for reconsideration first.']]);
            }

            if ($notifiedOn < $denied->resolved_at?->format('Y-m-d')) {
                throw new BusinessValidationException('PROTEST_NOTICE_DATE_INVALID', 'The bidder cannot have received the denial before the BAC decided it.', ['notified_on' => ['On or after '.$denied->resolved_at?->format('Y-m-d').'.']]);
            }
        }

        $limit = $kind === 'protest' ? ($periods['protest_filing_days'] ?? 7) : ($periods['reconsideration_filing_days'] ?? 3);
        $elapsed = (int) \Carbon\CarbonImmutable::parse($notifiedOn)->diffInDays(\Carbon\CarbonImmutable::parse($today));

        if ($elapsed > $limit) {
            throw new BusinessValidationException('PROTEST_LATE', sprintf('Filed %d calendar days after the notice; the limit is %d (IRR Sec. %s).', $elapsed, $limit, $kind === 'protest' ? '83.2' : '83.1'), ['notified_on' => ['Too late to file.']]);
        }
    }

    public function resolveProtest(BidProtest $protest, string $decision, string $reason, User $actor, ?string $requestId): BidProtest
    {
        $activity = ProcurementActivity::query()->findOrFail($protest->procurement_activity_id);
        $this->authorization->authorize($actor, 'bidding.protest.resolve', $activity->office_id, 'bidding');

        if (! in_array($decision, ['granted', 'denied'], true) || trim($reason) === '') {
            throw new BusinessValidationException('PROTEST_DECISION_INVALID', 'Record granted or denied with the reasons.', ['decision' => ['granted', 'denied'], 'reason' => ['Required.']]);
        }

        return DB::transaction(function () use ($protest, $decision, $reason, $actor, $requestId, $activity): BidProtest {
            $locked = BidProtest::query()->whereKey($protest->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === 'resolved') {
                throw new BusinessValidationException('PROTEST_RESOLVED', 'This protest is already resolved.', ['protest' => ['Resolved.']]);
            }

            $locked->fill(['status' => 'resolved', 'decision' => $decision, 'decision_reason' => $reason, 'resolved_by' => $actor->id, 'resolved_at' => $this->clock->now()])->save();
            $this->records->audit($actor, 'bidding.protest.resolved', 'procurement_activity', $activity->id, $activity->office_id, null, ['protest' => $locked->business_number, 'decision' => $decision], $reason, $requestId);

            return $locked;
        });
    }

    public function openProtests(ProcurementActivity $activity): int
    {
        return BidProtest::query()->where('procurement_activity_id', $activity->id)->where('status', '!=', 'resolved')->count();
    }

    /* --------------------------------------------------------- Award */

    /** A linked BAC resolution must be approved, recommend award, and belong to this activity; its number is then used. */
    public function recordResolution(ProcurementActivity $activity, string $resolutionNumber, string $resolutionDate, string $summary, User $actor, ?string $requestId, ?string $bacResolutionId = null): Award
    {
        $this->authorization->authorize($actor, 'award.resolution.record', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['post_qualifying']);
        $passed = $this->evaluations->passedPostQualification($activity);

        if ($passed === null) {
            throw new BusinessValidationException('POSTQUAL_NOT_PASSED', 'No bidder has passed post-qualification.', ['post_qualification' => ['Complete post-qualification first.']]);
        }

        if ($bacResolutionId !== null) {
            $document = BacResolution::query()->find($bacResolutionId);

            if ($document === null || $document->approved_at === null || $document->resolution_type !== 'recommend_award' || $document->procurement_activity_id !== $activity->id) {
                throw new BusinessValidationException('BAC_RESOLUTION_INVALID', 'Link an approved BAC resolution recommending award for this activity.', ['bac_resolution_id' => ['Not an approved award resolution of this activity.']]);
            }

            $resolutionNumber = $document->business_number;
        }

        if (trim($resolutionNumber) === '') {
            throw new BusinessValidationException('RESOLUTION_NUMBER_REQUIRED', 'Give the BAC resolution number or link the approved resolution.', ['resolution_number' => ['Required.']]);
        }

        return DB::transaction(function () use ($activity, $passed, $resolutionNumber, $resolutionDate, $summary, $actor, $requestId, $bacResolutionId): Award {
            if (Award::query()->where('procurement_activity_id', $activity->id)->whereIn('status', ['recommended', 'approved', 'noa_issued'])->lockForUpdate()->exists()) {
                throw new BusinessValidationException('AWARD_EXISTS', 'An award recommendation is already on record.', ['award' => ['The HoPE must decline it before another is recorded.']]);
            }

            $submission = BidSubmission::query()->findOrFail($passed->bid_submission_id);
            $award = Award::query()->create([
                'id' => Ulid::generate()->toString(), 'procurement_activity_id' => $activity->id, 'bid_submission_id' => $submission->id, 'supplier_id' => $submission->supplier_id,
                'amount' => $passed->calculated_amount, 'resolution_number' => $resolutionNumber, 'resolution_date' => $resolutionDate, 'resolution_summary' => $summary,
                'recorded_by' => $actor->id, 'status' => 'recommended', 'record_version' => 1, 'bac_resolution_id' => $bacResolutionId,
            ]);
            $this->records->audit($actor, 'award.resolution.recorded', 'procurement_activity', $activity->id, $activity->office_id, null, ['award_id' => $award->id, 'resolution_number' => $resolutionNumber, 'supplier_id' => $award->supplier_id, 'amount' => (string) $award->amount], null, $requestId);

            return $award;
        });
    }

    /** @param  list<array{item: string, answer: string, note?: string}>  $items */
    public function recordConflictCheck(Award $award, array $items, User $actor, ?string $requestId): Award
    {
        $activity = ProcurementActivity::query()->findOrFail($award->procurement_activity_id);
        $this->authorization->authorize($actor, 'award.conflict_check.record', $activity->office_id, 'bidding');

        if ($award->status !== 'recommended') {
            throw new BusinessValidationException('AWARD_NOT_RECOMMENDED', 'The check is recorded on a pending recommendation.', ['award' => ['It is '.$award->status.'.']]);
        }

        if ($items === []) {
            throw new BusinessValidationException('CONFLICT_CHECK_EMPTY', 'Record at least one check.', ['items' => ['Required.']]);
        }

        foreach ($items as $item) {
            if (! in_array($item['answer'] ?? null, self::CONFLICT_ANSWERS, true) || trim((string) ($item['item'] ?? '')) === '') {
                throw new BusinessValidationException('CONFLICT_CHECK_INVALID', 'Each check names what was checked and answers clear, flagged or not_applicable.', ['items' => self::CONFLICT_ANSWERS]);
            }
        }

        return DB::transaction(function () use ($award, $items, $actor, $requestId, $activity): Award {
            $locked = Award::query()->whereKey($award->id)->lockForUpdate()->firstOrFail();
            $old = $locked->conflict_check;
            $locked->fill(['conflict_check' => $items, 'conflict_checked_by' => $actor->id, 'conflict_checked_at' => $this->clock->now(), 'record_version' => (int) $locked->record_version + 1])->save();
            $this->records->audit($actor, 'award.conflict_check.recorded', 'procurement_activity', $activity->id, $activity->office_id, $old === null ? null : ['items' => $old], ['award_id' => $locked->id, 'items' => $items], null, $requestId);

            return $locked;
        });
    }

    public function current(ProcurementActivity $activity): ?Award
    {
        return Award::query()->where('procurement_activity_id', $activity->id)->whereIn('status', ['recommended', 'approved', 'noa_issued'])->latest('created_at')->first();
    }

    /** @return list<string> */
    public function fundingProblems(ProcurementActivity $activity): array
    {
        $award = $this->current($activity);
        $caf = $this->cafs->validFor($activity);

        if ($caf === null) {
            return ['The activity has no issued CAF.'];
        }

        return $award !== null && bccomp((string) $award->amount, (string) $caf->amount, 2) > 0
            ? [sprintf('The award amount %s is more than the certified %s on %s.', number_format((float) $award->amount, 2), number_format((float) $caf->amount, 2), $caf->business_number)]
            : [];
    }

    /** @return list<string> */
    public function conflictProblems(ProcurementActivity $activity): array
    {
        $award = $this->current($activity);

        if ($award === null || $award->conflict_check === null) {
            return ['Record the conflict-of-interest and beneficial-ownership check.'];
        }

        $flagged = array_filter($award->conflict_check, static fn (array $item): bool => $item['answer'] === 'flagged');

        return $flagged === [] ? [] : array_map(static fn (array $item): string => 'Flagged: '.$item['item'], array_values($flagged));
    }

    /** @return list<string> */
    public function supplierProblems(ProcurementActivity $activity): array
    {
        $award = $this->current($activity);

        if ($award === null) {
            return ['No award recommendation is recorded.'];
        }

        $supplier = Supplier::query()->findOrFail($award->supplier_id);

        return $supplier->eligibility_status === 'eligible' ? [] : ['The recommended supplier is '.$supplier->eligibility_status.'.'];
    }

    /** Side effects of the award transitions, inside the transaction. */
    public function applyTransition(ProcurementActivity $activity, string $transition, User $actor, ?string $reason): void
    {
        $award = Award::query()->where('procurement_activity_id', $activity->id)->whereIn('status', ['recommended', 'approved'])->latest('created_at')->lockForUpdate()->first();

        if ($award === null) {
            return;
        }

        match ($transition) {
            'approve_award' => $award->fill(['status' => 'approved', 'decided_by' => $actor->id, 'decided_at' => $this->clock->now()]),
            'decline_award' => $award->fill(['status' => 'declined', 'decided_by' => $actor->id, 'decided_at' => $this->clock->now(), 'decline_reason' => $reason]),
            'issue_noa' => $award->fill(['status' => 'noa_issued', 'noa_number' => $this->numbers->next('award.noa', ['fiscal_year' => (string) $activity->fiscal_year]), 'noa_issued_by' => $actor->id, 'noa_issued_at' => $this->clock->now()]),
            default => null,
        };

        $award->record_version = (int) $award->record_version + 1;
        $award->save();
    }
}
