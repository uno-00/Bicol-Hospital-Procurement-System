<?php

declare(strict_types=1);

namespace App\Application\Workflow;

use App\Domain\Workflow\TransitionDefinition;
use App\Models\User;
use App\Models\WorkflowInstance;
use App\Models\WorkflowTransitionHistory;
use App\Support\Api\Exceptions\BusinessValidationException;

final class SegregationOfDutiesChecker
{
    public function assertAllowed(WorkflowInstance $instance, TransitionDefinition $transition, User $actor): void
    {
        if ($transition->forbidsSameActorAfter === []) {
            return;
        }

        foreach ($transition->forbidsSameActorAfter as $priorTransitionCode) {
            $conflict = WorkflowTransitionHistory::query()
                ->where('workflow_instance_id', $instance->id)
                ->where('transition_code', $priorTransitionCode)
                ->where('actor_type', 'internal_user')
                ->where('actor_id', (string) $actor->id)
                ->exists();

            if ($conflict) {
                throw new BusinessValidationException(
                    'SEGREGATION_OF_DUTIES',
                    'The same actor cannot perform both steps in this workflow path.',
                    ['transition' => ["Cannot perform [{$transition->code}] after [{$priorTransitionCode}]."]],
                );
            }
        }
    }
}
