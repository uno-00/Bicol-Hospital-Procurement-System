<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Workflow;

use App\Application\Workflow\PermittedTransitionResolver;
use App\Application\Workflow\PlatformProbeService;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Domain\Workflow\TransitionCommand;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PlatformProbeController extends Controller
{
    public function store(Request $request, PlatformProbeService $probes): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'office_id' => ['nullable', 'integer', 'exists:offices,id'],
        ]);

        $result = $probes->create(
            title: $validated['title'],
            officeId: $validated['office_id'] ?? $user->office_id,
            createdBy: $user->id,
        );

        return ApiResponse::data([
            'id' => $result['probe']->id,
            'title' => $result['probe']->title,
            'office_id' => $result['probe']->office_id,
            'workflow' => $this->workflowPayload($result['instance'], $result['permitted_actions']),
        ], status: 201);
    }

    public function show(string $probe, Request $request, PlatformProbeService $probes, PermittedTransitionResolver $resolver): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $record = $probes->find($probe);
        $instance = $record->workflowInstance;
        $definition = $instance->definition;

        return ApiResponse::data([
            'id' => $record->id,
            'title' => $record->title,
            'office_id' => $record->office_id,
            'workflow' => $this->workflowPayload(
                $instance,
                $resolver->resolve($instance, $user, $definition->schema()),
            ),
        ]);
    }

    public function transition(
        string $probe,
        string $transition,
        Request $request,
        PlatformProbeService $probes,
        WorkflowTransitionPipeline $pipeline,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:2000'],
            'override_reason' => ['nullable', 'string', 'max:2000'],
        ]);

        $record = $probes->find($probe);
        $instance = $record->workflowInstance;

        $result = $pipeline->execute($instance, new TransitionCommand(
            transitionCode: $transition,
            actor: $user,
            reason: $validated['reason'] ?? null,
            overrideReason: $validated['override_reason'] ?? null,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        ));

        return ApiResponse::data([
            'id' => $record->id,
            'title' => $record->title,
            'office_id' => $record->office_id,
            'workflow' => $this->workflowPayload($result['instance'], $result['permitted_actions']),
            'last_transition' => [
                'code' => $result['transition']->transition_code,
                'from_state' => $result['transition']->from_state,
                'to_state' => $result['transition']->to_state,
            ],
        ]);
    }

    /** @param  list<array<string, mixed>>  $permittedActions */
    private function workflowPayload(\App\Models\WorkflowInstance $instance, array $permittedActions): array
    {
        return [
            'instance_id' => $instance->id,
            'definition_code' => $instance->definition->code,
            'definition_version' => $instance->definition_version,
            'current_state' => $instance->current_state,
            'record_version' => $instance->record_version,
            'permitted_actions' => $permittedActions,
        ];
    }
}
