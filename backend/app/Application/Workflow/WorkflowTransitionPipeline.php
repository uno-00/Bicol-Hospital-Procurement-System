<?php

declare(strict_types=1);

namespace App\Application\Workflow;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Notification\NotificationDispatcher;
use App\Domain\Audit\AuditRecord;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\GateRegistry;
use App\Domain\Workflow\TransitionCommand;
use App\Domain\Workflow\TransitionDefinition;
use App\Models\GateOverride;
use App\Models\GateResult;
use App\Models\WorkflowAssignment;
use App\Models\WorkflowInstance;
use App\Models\WorkflowTransitionHistory;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Application\Identity\StepUp\StepUpAuthProvider;
use App\Models\Permission;
use App\Support\Api\Exceptions\ForbiddenApiException;
use Illuminate\Support\Facades\DB;

final class WorkflowTransitionPipeline
{
    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly GateRegistry $gateRegistry,
        private readonly SegregationOfDutiesChecker $segregationOfDutiesChecker,
        private readonly PermittedTransitionResolver $permittedTransitionResolver,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly NotificationDispatcher $notificationDispatcher,
        private readonly Clock $clock,
        private readonly StepUpAuthProvider $stepUp,
        /** @var iterable<WorkflowTransitionSideEffect> */
        private readonly iterable $sideEffects = [],
    ) {}

    /** @return array{instance: WorkflowInstance, transition: WorkflowTransitionHistory, permitted_actions: list<array<string, mixed>>} */
    public function execute(WorkflowInstance $instance, TransitionCommand $command): array
    {
        $definition = $instance->definition()->firstOrFail();
        $schema = $definition->schema();
        $transition = $schema->transition($command->transitionCode, $instance->current_state);

        if ($transition->from !== $instance->current_state) {
            throw new BusinessValidationException(
                'INVALID_TRANSITION',
                'This transition is not allowed from the current state.',
                ['transition' => ['The record is not in the required state.']],
            );
        }

        OptimisticLock::assertMatch((int) $instance->record_version, $command->ifMatchHeader);

        $this->authorization->authorize(
            user: $command->actor,
            permissionCode: $transition->permission,
            recordOfficeId: $instance->office_id,
            moduleCode: $schema->moduleCode,
        );

        $this->assertStepUp($transition->permission);

        $this->segregationOfDutiesChecker->assertAllowed($instance, $transition, $command->actor);

        if ($transition->reasonRequired && trim((string) $command->reason) === '') {
            throw new BusinessValidationException(
                'REASON_REQUIRED',
                'A reason is required for this action.',
                ['reason' => ['Give the reason for this action.']],
            );
        }

        $gateEvaluations = $this->gateRegistry->evaluateAll(
            $transition->gates,
            new GateContext($instance, $transition->code, $command->actor),
        );

        $this->assertGateOutcomes($gateEvaluations, $command);

        return DB::transaction(function () use ($instance, $command, $transition, $schema, $gateEvaluations, $definition): array {
            $locked = WorkflowInstance::query()->whereKey($instance->id)->lockForUpdate()->firstOrFail();

            if ($transition->from !== $locked->current_state) {
                throw new BusinessValidationException(
                    'INVALID_TRANSITION',
                    'This transition is not allowed from the current state.',
                    ['transition' => ['The record changed before the transition completed.']],
                );
            }

            OptimisticLock::assertMatch((int) $locked->record_version, $command->ifMatchHeader);

            $occurredAt = $this->clock->now();

            $history = WorkflowTransitionHistory::query()->create([
                'workflow_instance_id' => $locked->id,
                'transition_code' => $transition->code,
                'from_state' => $transition->from,
                'to_state' => $transition->to,
                'actor_type' => 'internal_user',
                'actor_id' => (string) $command->actor->id,
                'reason' => $command->reason,
                'occurred_at' => $occurredAt,
            ]);

            foreach ($gateEvaluations as $evaluation) {
                $gateResult = GateResult::query()->create([
                    'workflow_instance_id' => $locked->id,
                    'transition_code' => $transition->code,
                    'gate_code' => $evaluation->gateCode,
                    'outcome' => $evaluation->outcome->value,
                    'message' => $evaluation->message,
                    'details' => $evaluation->details,
                    'workflow_transition_id' => $history->id,
                    'evaluated_at' => $occurredAt,
                ]);

                if ($evaluation->outcome === GateOutcome::OverrideRequired && $command->overrideReason !== null) {
                    GateOverride::query()->create([
                        'gate_result_id' => $gateResult->id,
                        'overridden_by' => $command->actor->id,
                        'reason' => $command->overrideReason,
                    ]);
                }
            }

            if ($transition->assignmentRole !== null) {
                WorkflowAssignment::query()->create([
                    'workflow_instance_id' => $locked->id,
                    'assignee_type' => 'role',
                    'assignee_id' => $transition->assignmentRole,
                    'assigned_at' => $occurredAt,
                ]);
            }

            $locked->current_state = $transition->to;
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->auditRecorder->record(new AuditRecord(
                actorType: 'internal_user',
                actorId: (string) $command->actor->id,
                action: 'workflow.transition.executed',
                entityType: $locked->entity_type,
                entityId: $locked->entity_id,
                officeId: $locked->office_id,
                oldData: ['state' => $transition->from],
                newData: [
                    'state' => $transition->to,
                    'transition' => $transition->code,
                    'workflow_instance_id' => $locked->id,
                ],
                reason: $command->reason ?? $command->overrideReason,
                requestId: $command->requestId,
            ));

            foreach ($this->sideEffects as $sideEffect) {
                if ($sideEffect->supports($locked, $transition)) {
                    $sideEffect->afterTransition(
                        $locked,
                        $transition,
                        $command,
                        $history,
                        $command->actor,
                        $command->requestId,
                    );
                }
            }

            $this->notificationDispatcher->dispatchEvent(
                eventType: sprintf('workflow.%s.%s', $definition->code, $transition->code),
                variables: [
                    'entity_type' => $locked->entity_type,
                    'entity_id' => $locked->entity_id,
                    'transition' => $transition->code,
                    'from_state' => $transition->from,
                    'to_state' => $transition->to,
                    'actor_name' => $command->actor->name,
                ],
                entityType: $locked->entity_type,
                entityId: $locked->entity_id,
                officeId: $locked->office_id,
                actionPath: $this->actionPathFor($locked->entity_type, $locked->entity_id),
            );

            $locked->refresh();

            return [
                'instance' => $locked,
                'transition' => $history,
                'permitted_actions' => $this->permittedTransitionResolver->resolve(
                    $locked,
                    $command->actor,
                    $definition->schema(),
                ),
            ];
        });
    }

    private function actionPathFor(string $entityType, string $entityId): string
    {
        return match ($entityType) {
            'platform_probe' => '/platform/workflow/probes/'.$entityId,
            'platform_document_probe' => '/platform/documents/probes/'.$entityId,
            'project_proposal' => '/planning/proposals/'.$entityId,
            'app_version' => '/planning/indicative-app/'.$entityId,
            'fund_allocation' => '/budget/allocations?id='.$entityId,
            'final_ppmp' => '/budget/final-ppmp/'.$entityId,
            'final_app' => '/budget/final-app/'.$entityId,
            default => '/records/'.$entityType.'/'.$entityId,
        };
    }

    /** @param  list<GateEvaluation>  $gateEvaluations */
    private function assertGateOutcomes(array $gateEvaluations, TransitionCommand $command): void
    {
        $fieldErrors = [];
        $requiresOverride = false;

        foreach ($gateEvaluations as $evaluation) {
            if ($evaluation->outcome === GateOutcome::Block) {
                $fieldErrors['gates'][] = $evaluation->message;
            }

            if ($evaluation->outcome === GateOutcome::OverrideRequired) {
                $requiresOverride = true;
            }
        }

        if ($fieldErrors !== []) {
            throw new BusinessValidationException(
                'GATE_BLOCKED',
                'One or more gates blocked this transition.',
                $fieldErrors,
            );
        }

        if ($requiresOverride) {
            if ($command->overrideReason === null || trim($command->overrideReason) === '') {
                throw new BusinessValidationException(
                    'GATE_OVERRIDE_REQUIRED',
                    'An authorized override with reason is required.',
                    ['override_reason' => ['Provide override_reason for this transition.']],
                );
            }

            $this->authorization->authorize(
                user: $command->actor,
                permissionCode: 'workflow.gate.override',
                recordOfficeId: null,
                moduleCode: 'workflow',
            );

            $this->assertStepUp('workflow.gate.override');
        }
    }

    /** docs/10 §3: high-risk permissions need step-up re-authentication at the moment of acting. */
    private function assertStepUp(string $permissionCode): void
    {
        if (! Permission::query()->where('code', $permissionCode)->where('requires_step_up', true)->exists()) {
            return;
        }

        if (! $this->stepUp->isEnabled()) {
            throw new ForbiddenApiException('STEP_UP_UNAVAILABLE', 'Step-up authentication is not configured for this environment.');
        }

        if (! $this->stepUp->isVerified(request())) {
            throw new ForbiddenApiException('STEP_UP_REQUIRED', 'Confirm your identity again to continue.');
        }
    }
}
