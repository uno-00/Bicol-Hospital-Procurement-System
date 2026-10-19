<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Concerns;

use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Domain\Workflow\TransitionCommand;
use App\Http\Middleware\AssignRequestId;
use App\Models\User;
use App\Models\WorkflowInstance;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The named-transition endpoint shared by the Phase 3 controllers. */
trait RunsTransitions
{
    private function transition(WorkflowInstance $instance, string $transition, Request $request, WorkflowTransitionPipeline $pipeline): JsonResponse
    {
        $validated = $request->validate(['reason' => ['nullable', 'string', 'max:2000'], 'override_reason' => ['nullable', 'string', 'max:2000']]);

        $result = $pipeline->execute($instance, new TransitionCommand(
            transitionCode: $transition,
            actor: $this->user($request),
            reason: $validated['reason'] ?? null,
            overrideReason: $validated['override_reason'] ?? null,
            requestId: $this->requestId($request),
            ifMatchHeader: $request->header('If-Match'),
        ));

        return ApiResponse::data([
            'state' => $result['instance']->current_state,
            'workflow_record_version' => $result['instance']->record_version,
            'permitted_actions' => $result['permitted_actions'],
        ]);
    }

    private function user(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    private function requestId(Request $request): ?string
    {
        return $request->attributes->get(AssignRequestId::ATTRIBUTE);
    }
}
