<?php

declare(strict_types=1);

namespace App\Application\Procurement;

use App\Application\Bidding\AwardService;
use App\Application\Bidding\BidOpeningService;
use App\Application\Bidding\EvaluationService;
use App\Application\Budget\CafService;
use App\Application\Contract\ContractService;
use App\Application\MYCA\MycaService;
use App\Application\Workflow\WorkflowTransitionSideEffect;
use App\Domain\Workflow\TransitionCommand;
use App\Domain\Workflow\TransitionDefinition;
use App\Models\Caf;
use App\Models\MycaRequest;
use App\Models\ProcurementActivity;
use App\Models\PurchaseRequest;
use App\Models\User;
use App\Models\WorkflowInstance;
use App\Models\WorkflowTransitionHistory;
use Illuminate\Contracts\Container\Container;

/**
 * Runs inside the transition's database transaction, so a refusal here
 * rolls the whole step back:
 * - PR approval reserves the amount on the division's allocation;
 * - requesting a mode stores the advisory recommendation;
 * - the authorised opening unseals the bids and writes the opening record;
 * - ranking starts post-qualification of the first-ranked bidder;
 * - the award steps stamp the award, the NTP stamps the contract;
 * - cancellation releases the CAF commitment;
 * - recording a MYCA issuance stamps who recorded it.
 */
final class ProcurementTransitionSideEffect implements WorkflowTransitionSideEffect
{
    public function __construct(private readonly Container $app) {}

    public function supports(WorkflowInstance $instance, TransitionDefinition $transition): bool
    {
        return match ($instance->entity_type) {
            'purchase_request' => $transition->code === 'approve',
            'procurement_activity' => in_array($transition->code, ['request_mode', 'return_mode', 'open_bids', 'rank', 'approve_award', 'decline_award', 'issue_noa', 'issue_ntp', 'cancel'], true),
            'myca_request' => $transition->code === 'record_issuance',
            default => false,
        };
    }

    public function afterTransition(
        WorkflowInstance $instance,
        TransitionDefinition $transition,
        TransitionCommand $command,
        WorkflowTransitionHistory $history,
        User $actor,
        ?string $requestId,
    ): void {
        if ($instance->entity_type === 'purchase_request') {
            $this->app->make(PurchaseRequestService::class)->reserve(PurchaseRequest::query()->whereKey($instance->entity_id)->lockForUpdate()->firstOrFail(), $actor);

            return;
        }

        if ($instance->entity_type === 'myca_request') {
            $this->app->make(MycaService::class)->markRecorded(MycaRequest::query()->whereKey($instance->entity_id)->lockForUpdate()->firstOrFail(), $actor);

            return;
        }

        $activity = ProcurementActivity::query()->whereKey($instance->entity_id)->lockForUpdate()->firstOrFail();

        match ($transition->code) {
            'request_mode' => $activity->fill([
                'mode_recommendation' => $this->app->make(ProcurementActivityService::class)->recommendation($activity),
                'mode_requested_by' => $actor->id,
                'mode_requested_at' => $history->occurred_at,
                'mode_code' => null, 'mode_label' => null, 'mode_justification' => null, 'mode_decided_by' => null, 'mode_decided_at' => null,
                'record_version' => (int) $activity->record_version + 1,
            ])->save(),
            'return_mode' => $activity->fill(['mode_code' => null, 'mode_label' => null, 'mode_justification' => null, 'mode_decided_by' => null, 'mode_decided_at' => null, 'record_version' => (int) $activity->record_version + 1])->save(),
            'open_bids' => $this->app->make(BidOpeningService::class)->execute($activity, $actor, $requestId),
            'rank' => $this->app->make(EvaluationService::class)->startNextPostQualification($activity),
            'approve_award', 'decline_award', 'issue_noa' => $this->app->make(AwardService::class)->applyTransition($activity, $transition->code, $actor, $command->reason),
            'issue_ntp' => $this->app->make(ContractService::class)->issueNtp($activity, $actor),
            'cancel' => $this->releaseOnCancel($activity, $actor, (string) $command->reason),
            default => null,
        };
    }

    private function releaseOnCancel(ProcurementActivity $activity, User $actor, string $reason): void
    {
        $caf = Caf::query()->whereKey($activity->caf_id)->lockForUpdate()->first();

        if ($caf !== null && $caf->status === 'issued') {
            $this->app->make(CafService::class)->releaseCommitment($caf, $actor, 'activity cancelled: '.$reason);
        }
    }
}
