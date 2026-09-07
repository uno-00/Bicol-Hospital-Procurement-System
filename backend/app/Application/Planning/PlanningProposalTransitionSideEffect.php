<?php

declare(strict_types=1);

namespace App\Application\Planning;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Workflow\WorkflowTransitionSideEffect;
use App\Domain\Audit\AuditRecord;
use App\Domain\Workflow\TransitionCommand;
use App\Domain\Workflow\TransitionDefinition;
use App\Models\ProjectProposal;
use App\Models\User;
use App\Models\WorkflowInstance;
use App\Models\WorkflowTransitionHistory;

final class PlanningProposalTransitionSideEffect implements WorkflowTransitionSideEffect
{
    public function __construct(
        private readonly ProjectProposalSnapshotService $snapshotService,
        private readonly AuditEventRecorder $auditRecorder,
    ) {}

    public function supports(WorkflowInstance $instance, TransitionDefinition $transition): bool
    {
        if ($instance->entity_type !== 'project_proposal') {
            return false;
        }

        return ($transition->code === 'submit' && $transition->to === 'submitted')
            || ($transition->code === 'return' && $transition->to === 'returned');
    }

    public function afterTransition(
        WorkflowInstance $instance,
        TransitionDefinition $transition,
        TransitionCommand $command,
        WorkflowTransitionHistory $history,
        User $actor,
        ?string $requestId,
    ): void {
        $proposal = ProjectProposal::query()->find($instance->entity_id);

        if ($proposal === null) {
            return;
        }

        $reason = $transition->code === 'submit' ? 'submitted' : 'returned';

        $snapshot = $this->snapshotService->capture(
            proposal: $proposal,
            reason: $reason,
            workflowTransitionId: $history->id,
            actor: $actor,
            requestId: $requestId,
        );

        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: 'planning.proposal.snapshot.created',
            entityType: 'project_proposal_snapshot',
            entityId: $snapshot->id,
            officeId: $proposal->office_id,
            newData: [
                'project_proposal_id' => $proposal->id,
                'snapshot_number' => $snapshot->snapshot_number,
                'reason' => $reason,
            ],
            reason: $command->reason,
            requestId: $requestId,
        ));
    }
}
