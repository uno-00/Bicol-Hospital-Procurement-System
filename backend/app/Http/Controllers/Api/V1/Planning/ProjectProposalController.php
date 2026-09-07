<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\ProjectProposalService;
use App\Application\Workflow\PermittedTransitionResolver;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Domain\Workflow\TransitionCommand;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\User;
use App\Models\WorkflowInstance;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class ProjectProposalController extends Controller
{
    public function store(Request $request, ProjectProposalService $proposals): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'budget_call_id' => ['required', 'string', 'size:26'],
            'office_id' => ['nullable', 'integer', 'exists:offices,id'],
            'structure_type' => ['required', 'string', 'in:single,multi_item'],
            'title' => ['required', 'string', 'max:255'],
            'objective' => ['nullable', 'string', 'max:5000'],
            'total_estimated_amount' => ['required', 'numeric', 'min:0.01'],
            'requires_myca' => ['sometimes', 'boolean'],
            'target_implementation_year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'items' => ['sometimes', 'array'],
            'items.*.title' => ['required_with:items', 'string', 'max:255'],
            'items.*.description' => ['nullable', 'string', 'max:5000'],
            'items.*.estimated_amount' => ['required_with:items', 'numeric', 'min:0.01'],
            'year_amounts' => ['sometimes', 'array'],
            'year_amounts.*.fiscal_year' => ['required_with:year_amounts', 'integer', 'min:2000', 'max:2100'],
            'year_amounts.*.amount' => ['required_with:year_amounts', 'numeric', 'min:0'],
            'sections' => ['sometimes', 'array'],
        ]);

        $result = $proposals->create($validated, $user, $request->attributes->get(AssignRequestId::ATTRIBUTE));

        return ApiResponse::data(
            $this->proposalPayload($result['proposal'], $result['instance'], $result['permitted_actions']),
            status: 201,
        );
    }

    public function show(
        string $proposal,
        Request $request,
        ProjectProposalService $proposals,
        PermittedTransitionResolver $resolver,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $record = $proposals->find($proposal);
        $instance = $record->workflowInstance;

        return ApiResponse::data(
            $this->proposalPayload(
                $record,
                $instance,
                $resolver->resolve($instance, $user, $instance->definition->schema()),
            ),
        );
    }

    public function update(string $proposal, Request $request, ProjectProposalService $proposals): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'structure_type' => ['sometimes', 'string', 'in:single,multi_item'],
            'title' => ['sometimes', 'string', 'max:255'],
            'objective' => ['nullable', 'string', 'max:5000'],
            'total_estimated_amount' => ['sometimes', 'numeric', 'min:0.01'],
            'requires_myca' => ['sometimes', 'boolean'],
            'target_implementation_year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'items' => ['sometimes', 'array'],
            'items.*.title' => ['required_with:items', 'string', 'max:255'],
            'items.*.description' => ['nullable', 'string', 'max:5000'],
            'items.*.estimated_amount' => ['required_with:items', 'numeric', 'min:0.01'],
            'year_amounts' => ['sometimes', 'array'],
            'year_amounts.*.fiscal_year' => ['required_with:year_amounts', 'integer', 'min:2000', 'max:2100'],
            'year_amounts.*.amount' => ['required_with:year_amounts', 'numeric', 'min:0'],
            'sections' => ['sometimes', 'array'],
        ]);

        $result = $proposals->update(
            proposal: $proposals->find($proposal),
            payload: $validated,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data(
            $this->proposalPayload($result['proposal'], $result['instance'], $result['permitted_actions']),
        );
    }

    public function transition(
        string $proposal,
        string $transition,
        Request $request,
        ProjectProposalService $proposals,
        WorkflowTransitionPipeline $pipeline,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:2000'],
            'override_reason' => ['nullable', 'string', 'max:2000'],
        ]);

        $record = $proposals->find($proposal);
        $instance = $record->workflowInstance;

        $result = $pipeline->execute($instance, new TransitionCommand(
            transitionCode: $transition,
            actor: $user,
            reason: $validated['reason'] ?? null,
            overrideReason: $validated['override_reason'] ?? null,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        ));

        $record->refresh();

        return ApiResponse::data([
            ...$this->proposalPayload($record, $result['instance'], $result['permitted_actions']),
            'last_transition' => [
                'code' => $result['transition']->transition_code,
                'from_state' => $result['transition']->from_state,
                'to_state' => $result['transition']->to_state,
            ],
        ]);
    }

    /** @param  list<array<string, mixed>>  $permittedActions */
    private function proposalPayload(
        \App\Models\ProjectProposal $proposal,
        WorkflowInstance $instance,
        array $permittedActions,
    ): array {
        return [
            'id' => $proposal->id,
            'business_number' => $proposal->business_number,
            'budget_call_id' => $proposal->budget_call_id,
            'office_id' => $proposal->office_id,
            'structure_type' => $proposal->structure_type,
            'title' => $proposal->title,
            'objective' => $proposal->objective,
            'total_estimated_amount' => $proposal->total_estimated_amount,
            'currency' => $proposal->currency,
            'requires_myca' => $proposal->requires_myca,
            'target_implementation_year' => $proposal->target_implementation_year,
            'record_version' => $proposal->record_version,
            'items' => $proposal->items->map(static fn ($item): array => [
                'line_number' => $item->line_number,
                'title' => $item->title,
                'description' => $item->description,
                'estimated_amount' => $item->estimated_amount,
            ])->all(),
            'year_amounts' => $proposal->yearAmounts->map(static fn ($amount): array => [
                'fiscal_year' => $amount->fiscal_year,
                'amount' => $amount->amount,
            ])->all(),
            'planning_sections' => $proposal->planningSections->map(static fn ($section): array => [
                'section_type' => $section->section_type,
                'status' => $section->status,
                'content' => $section->content,
            ])->all(),
            'workflow' => [
                'instance_id' => $instance->id,
                'definition_code' => $instance->definition->code,
                'definition_version' => $instance->definition_version,
                'current_state' => $instance->current_state,
                'record_version' => $instance->record_version,
                'permitted_actions' => $permittedActions,
            ],
        ];
    }
}
