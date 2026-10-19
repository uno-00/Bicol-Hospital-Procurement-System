<?php

declare(strict_types=1);

namespace App\Application\Budget;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Workflow\WorkflowTransitionSideEffect;
use App\Domain\Audit\AuditRecord;
use App\Domain\Workflow\TransitionCommand;
use App\Domain\Workflow\TransitionDefinition;
use App\Models\FinalApp;
use App\Models\FundAllocation;
use App\Models\User;
use App\Models\WorkflowInstance;
use App\Models\WorkflowTransitionHistory;

/**
 * Runs inside the transition's database transaction:
 * - confirming an allocation posts the fund ledger entries (under lock);
 * - locking a Final APP stamps who, when and a content hash.
 * A refusal here rolls the whole transition back.
 */
final class BudgetTransitionSideEffect implements WorkflowTransitionSideEffect
{
    public function __construct(
        private readonly AllocationService $allocations,
        private readonly FinalAppService $finalApps,
        private readonly AuditEventRecorder $auditRecorder,
    ) {}

    public function supports(WorkflowInstance $instance, TransitionDefinition $transition): bool
    {
        return ($instance->entity_type === 'fund_allocation' && $transition->to === 'confirmed')
            || ($instance->entity_type === 'final_app' && $transition->to === 'locked');
    }

    public function afterTransition(
        WorkflowInstance $instance,
        TransitionDefinition $transition,
        TransitionCommand $command,
        WorkflowTransitionHistory $history,
        User $actor,
        ?string $requestId,
    ): void {
        if ($instance->entity_type === 'fund_allocation') {
            $allocation = FundAllocation::query()->whereKey($instance->entity_id)->lockForUpdate()->firstOrFail();
            $this->allocations->postConfirmation($allocation, $actor, $requestId);

            return;
        }

        $app = FinalApp::query()->whereKey($instance->entity_id)->lockForUpdate()->firstOrFail();
        $app->content_hash = $this->finalApps->contentHash($app);
        $app->locked_by = $actor->id;
        $app->locked_at = $history->occurred_at;
        $app->record_version = (int) $app->record_version + 1;
        $app->save();

        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: 'budget.final_app.locked',
            entityType: 'final_app',
            entityId: $app->id,
            officeId: $instance->office_id,
            newData: ['business_number' => $app->business_number, 'content_hash' => $app->content_hash],
            requestId: $requestId,
        ));
    }
}
