<?php

declare(strict_types=1);

namespace App\Application\Workflow;

use App\Application\Identity\PermissionResolver;
use App\Domain\Workflow\GateContext;
use App\Domain\Workflow\GateEvaluation;
use App\Domain\Workflow\GateOutcome;
use App\Domain\Workflow\Gates\GateRegistry;
use App\Domain\Workflow\TransitionDefinition;
use App\Domain\Workflow\WorkflowDefinitionSchema;
use App\Models\User;
use App\Models\WorkflowInstance;

final class PermittedTransitionResolver
{
    public function __construct(
        private readonly PermissionResolver $permissionResolver,
        private readonly GateRegistry $gateRegistry,
        private readonly SegregationOfDutiesChecker $segregationOfDutiesChecker,
    ) {}

    /** @return list<array<string, mixed>> */
    public function resolve(WorkflowInstance $instance, User $actor, WorkflowDefinitionSchema $schema): array
    {
        $actions = [];

        foreach ($schema->transitionsFrom($instance->current_state) as $transition) {
            $actions[] = $this->describeTransition($instance, $actor, $transition);
        }

        return $actions;
    }

    /** @return array<string, mixed> */
    private function describeTransition(
        WorkflowInstance $instance,
        User $actor,
        TransitionDefinition $transition,
    ): array {
        $permitted = true;
        $reasons = [];

        if (! $this->permissionResolver->hasPermission($actor, $transition->permission)) {
            $permitted = false;
            $reasons[] = 'Missing permission '.$transition->permission.'.';
        }

        try {
            $this->segregationOfDutiesChecker->assertAllowed($instance, $transition, $actor);
        } catch (\App\Support\Api\Exceptions\BusinessValidationException $exception) {
            $permitted = false;
            $reasons[] = $exception->getMessage();
        }

        $gateEvaluations = $this->gateRegistry->evaluateAll(
            $transition->gates,
            new GateContext($instance, $transition->code, $actor),
        );

        foreach ($gateEvaluations as $evaluation) {
            if ($evaluation->outcome === GateOutcome::Block) {
                $permitted = false;
                $reasons[] = $evaluation->message;
            }

            if ($evaluation->outcome === GateOutcome::OverrideRequired) {
                $permitted = false;
                $reasons[] = $evaluation->message;
            }
        }

        return [
            'code' => $transition->code,
            'from_state' => $transition->from,
            'to_state' => $transition->to,
            'permission' => $transition->permission,
            'permitted' => $permitted,
            'reason_required' => $transition->reasonRequired,
            'blocked_reasons' => $reasons,
            'gates' => array_map(
                fn (GateEvaluation $evaluation): array => [
                    'code' => $evaluation->gateCode,
                    'outcome' => $evaluation->outcome->value,
                    'message' => $evaluation->message,
                ],
                $gateEvaluations,
            ),
        ];
    }
}
