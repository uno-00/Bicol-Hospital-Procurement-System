<?php

declare(strict_types=1);

namespace App\Infrastructure\Workflow\Gates;

use App\Application\Budget\CafService;
use App\Application\Planning\PlanningPolicyReader;
use App\Application\Procurement\PurchaseRequestService;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\Gate;
use App\Models\FinalPpmpItem;
use App\Models\ProcurementActivity;
use App\Models\PurchaseRequest;
use Closure;

/**
 * EPA at the Notice of Award stage.
 *
 * - No active `planning.epa` policy: BLOCK.
 * - Policy with `basis` = `irr_sec_12`: the award conditions of IRR Sec. 12.4 are
 *   checked: the funding is in effect (an issued CAF for the activity) and the
 *   HoPE-approved Final APP holds the line (the current locked Final APP).
 *   ALLOW when both hold, BLOCK with the problems otherwise.
 * - Any other active policy: OVERRIDE REQUIRED with a reason.
 */
final class AwardEpaGate implements Gate
{
    /**
     * @param  Closure(): CafService  $cafs
     * @param  Closure(): PurchaseRequestService  $purchaseRequests
     */
    public function __construct(
        private readonly PlanningPolicyReader $policies,
        private readonly Closure $cafs,
        private readonly Closure $purchaseRequests,
    ) {}

    public function code(): string
    {
        return 'award.epa';
    }

    public function evaluate(GateContext $context): GateEvaluation
    {
        $version = $this->policies->activeVersion(EpaRuleGate::POLICY_CODE);

        if ($version === null) {
            return new GateEvaluation($this->code(), GateOutcome::Block, 'The EPA requirement is not configured (decision register, open item 1). The Notice of Award cannot be issued until it is configured.', ['policy_code' => EpaRuleGate::POLICY_CODE, 'configured' => false]);
        }

        if (($this->policies->rules($version)['basis'] ?? null) !== EpaRuleGate::IRR_BASIS) {
            return new GateEvaluation($this->code(), GateOutcome::OverrideRequired, 'EPA compliance must be confirmed by an authorized user with a reason before the Notice of Award.', ['policy_code' => EpaRuleGate::POLICY_CODE, 'legal_policy_version_id' => $version->id]);
        }

        if ($context->instance->entity_type !== 'procurement_activity') {
            return new GateEvaluation($this->code(), GateOutcome::Allow, 'Not applicable.');
        }

        $problems = $this->awardProblems(ProcurementActivity::query()->findOrFail($context->instance->entity_id));
        $details = ['policy_code' => EpaRuleGate::POLICY_CODE, 'legal_policy_version_id' => $version->id, 'legal_source' => $version->legal_source];

        return $problems === []
            ? new GateEvaluation($this->code(), GateOutcome::Allow, 'The funding is in effect and the HoPE-approved Final APP holds this procurement (IRR of RA 12009, Sec. 12.4).', $details)
            : new GateEvaluation($this->code(), GateOutcome::Block, implode(' ', $problems), [...$details, 'problems' => $problems]);
    }

    /** @return list<string> */
    private function awardProblems(ProcurementActivity $activity): array
    {
        $problems = [];

        if (($this->cafs)()->validFor($activity) === null) {
            $problems[] = 'No award before the funding is in effect (IRR Sec. 12.4): the activity has no valid issued CAF.';
        }

        $pr = PurchaseRequest::query()->find($activity->purchase_request_id);
        $item = $pr === null ? null : FinalPpmpItem::query()->find($pr->final_ppmp_item_id);

        if ($item === null) {
            $problems[] = 'The Final PPMP line of this procurement was not found.';
        } else {
            foreach (($this->purchaseRequests)()->lineageProblems($item) as $problem) {
                if (str_contains($problem, 'Final APP')) {
                    $problems[] = 'The HoPE approves the Final APP before the award (IRR Sec. 12.4): '.$problem;
                }
            }
        }

        return $problems;
    }
}
