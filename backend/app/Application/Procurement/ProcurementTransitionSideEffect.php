<?php

declare(strict_types=1);

namespace App\Application\Procurement;

use App\Application\BAC\BacProceedingsService;
use App\Application\Bidding\AwardService;
use App\Application\Bidding\BidOpeningService;
use App\Application\Bidding\EvaluationService;
use App\Application\Budget\CafService;
use App\Application\Contract\ContractService;
use App\Application\MYCA\MycaService;
use App\Application\Workflow\WorkflowTransitionSideEffect;
use App\Domain\Workflow\TransitionCommand;
use App\Domain\Workflow\TransitionDefinition;
use App\Application\Supplier\SupplierPortalService;
use App\Models\Award;
use App\Models\BacResolution;
use App\Models\Caf;
use App\Models\SupplierParticipation;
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
            'procurement_activity' => in_array($transition->code, ['request_mode', 'return_mode', 'open_bids', 'rank', 'approve_award', 'decline_award', 'issue_noa', 'issue_ntp', 'cancel', 'declare_failed'], true),
            'myca_request' => $transition->code === 'record_issuance',
            'bac_resolution' => $transition->code === 'approve',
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

        if ($instance->entity_type === 'bac_resolution') {
            $this->app->make(BacProceedingsService::class)->freeze(BacResolution::query()->whereKey($instance->entity_id)->lockForUpdate()->firstOrFail());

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

        $this->noticeSuppliers($activity, $transition->code, (string) $command->reason);
    }

    /** Portal notices to the suppliers taking part (Phase 4). */
    private function noticeSuppliers(ProcurementActivity $activity, string $transition, string $reason): void
    {
        $ref = $activity->business_number.' — '.$activity->title;

        match ($transition) {
            'open_bids' => SupplierPortalService::notifyParticipants($activity->id, 'bids_opened', 'Bids opened', 'The bids for '.$ref.' were opened.'),
            'cancel' => SupplierPortalService::notifyParticipants($activity->id, 'cancelled', 'Procurement cancelled', $ref.' was cancelled: '.$reason),
            'declare_failed' => SupplierPortalService::notifyParticipants($activity->id, 'failed', 'Procurement declared failed', $ref.' was declared failed: '.$reason),
            'issue_noa' => $this->noticeAward($activity, $ref),
            default => null,
        };
    }

    private function noticeAward(ProcurementActivity $activity, string $ref): void
    {
        $award = Award::query()->where('procurement_activity_id', $activity->id)->where('status', 'noa_issued')->first();

        if ($award === null) {
            return;
        }

        foreach (SupplierParticipation::query()->where('procurement_activity_id', $activity->id)->pluck('supplier_id') as $supplierId) {
            (int) $supplierId === (int) $award->supplier_id
                ? SupplierPortalService::notify((int) $supplierId, 'notice_of_award', 'Notice of Award', 'You have been awarded '.$ref.' (Notice of Award '.$award->noa_number.').', 'award', $award->id)
                : SupplierPortalService::notify((int) $supplierId, 'not_awarded', 'Award decided', $ref.' has been awarded to another bidder.', 'procurement_activity', $activity->id);
        }
    }

    private function releaseOnCancel(ProcurementActivity $activity, User $actor, string $reason): void
    {
        $caf = Caf::query()->whereKey($activity->caf_id)->lockForUpdate()->first();

        if ($caf !== null && $caf->status === 'issued') {
            $this->app->make(CafService::class)->releaseCommitment($caf, $actor, 'activity cancelled: '.$reason);
        }
    }
}
