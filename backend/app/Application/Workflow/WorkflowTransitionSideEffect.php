<?php

declare(strict_types=1);

namespace App\Application\Workflow;

use App\Domain\Workflow\TransitionCommand;
use App\Domain\Workflow\TransitionDefinition;
use App\Models\User;
use App\Models\WorkflowInstance;
use App\Models\WorkflowTransitionHistory;

interface WorkflowTransitionSideEffect
{
    public function supports(WorkflowInstance $instance, TransitionDefinition $transition): bool;

    public function afterTransition(
        WorkflowInstance $instance,
        TransitionDefinition $transition,
        TransitionCommand $command,
        WorkflowTransitionHistory $history,
        User $actor,
        ?string $requestId,
    ): void;
}
