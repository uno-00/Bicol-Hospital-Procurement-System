<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\PlanningSectionService;
use App\Application\Planning\ProposalCollaborationService;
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
    public function store(Request $request, ProjectProposalService $proposals, PlanningSectionService $sections): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'budget_call_id' => ['required', 'string', 'size:26'],
            'office_id' => ['nullable', 'integer', 'exists:offices,id'],
            'office_code' => ['nullable', 'string', 'exists:offices,code'],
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
            'items.*.unit' => ['nullable', 'string', 'max:32'],
            'items.*.quantity' => ['nullable', 'numeric', 'min:0'],
            'items.*.unit_cost' => ['nullable', 'numeric', 'min:0'],
            'items.*.expense_class' => ['nullable', 'string', 'in:MOOE,CO'],
            'details' => ['sometimes', 'array'],
            'year_amounts' => ['sometimes', 'array'],
            'year_amounts.*.fiscal_year' => ['required_with:year_amounts', 'integer', 'min:2000', 'max:2100'],
            'year_amounts.*.amount' => ['required_with:year_amounts', 'numeric', 'min:0'],
            'sections' => ['sometimes', 'array'],
        ]);

        $validated = $this->withSectionsAsSent($validated, $request);

        if (! isset($validated['office_id']) && isset($validated['office_code'])) {
            $validated['office_id'] = (int) \App\Models\Office::query()->where('code', $validated['office_code'])->value('id');
        }

        $result = $proposals->create($validated, $user, $request->attributes->get(AssignRequestId::ATTRIBUTE));

        return ApiResponse::data(
            $this->proposalPayload($result['proposal'], $result['instance'], $result['permitted_actions'], $sections),
            status: 201,
        );
    }

    public function show(
        string $proposal,
        Request $request,
        ProjectProposalService $proposals,
        PermittedTransitionResolver $resolver,
        PlanningSectionService $sections,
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
                $sections,
            ),
        );
    }

    public function update(string $proposal, Request $request, ProjectProposalService $proposals, PlanningSectionService $sections): JsonResponse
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
            'items.*.unit' => ['nullable', 'string', 'max:32'],
            'items.*.quantity' => ['nullable', 'numeric', 'min:0'],
            'items.*.unit_cost' => ['nullable', 'numeric', 'min:0'],
            'items.*.expense_class' => ['nullable', 'string', 'in:MOOE,CO'],
            'details' => ['sometimes', 'array'],
            'year_amounts' => ['sometimes', 'array'],
            'year_amounts.*.fiscal_year' => ['required_with:year_amounts', 'integer', 'min:2000', 'max:2100'],
            'year_amounts.*.amount' => ['required_with:year_amounts', 'numeric', 'min:0'],
            'sections' => ['sometimes', 'array'],
        ]);

        $validated = $this->withSectionsAsSent($validated, $request);

        $result = $proposals->update(
            proposal: $proposals->find($proposal),
            payload: $validated,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data(
            $this->proposalPayload($result['proposal'], $result['instance'], $result['permitted_actions'], $sections),
        );
    }

    public function discuss(string $proposal, Request $request, ProjectProposalService $proposals, ProposalCollaborationService $collaboration): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'body' => ['required', 'string', 'max:5000'],
            'parent_id' => ['nullable', 'string', 'size:26'],
            'author_role' => ['nullable', 'string', 'max:64'],
        ]);

        $post = $collaboration->post(
            proposal: $proposals->find($proposal),
            body: $validated['body'],
            parentId: $validated['parent_id'] ?? null,
            authorRole: $validated['author_role'] ?? null,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return ApiResponse::data(['id' => $post->id], status: 201);
    }

    public function attachDocument(string $proposal, Request $request, ProjectProposalService $proposals, ProposalCollaborationService $collaboration): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'kind' => ['required', 'string', 'max:64'],
            'review_by' => ['nullable', 'string', 'max:64'],
            'file' => ['required', 'file', 'max:10240'],
        ]);

        $collaboration->attachDocument(
            proposal: $proposals->find($proposal),
            kind: $validated['kind'],
            reviewBy: $validated['review_by'] ?? null,
            file: $validated['file'],
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return ApiResponse::data(['attached' => true], status: 201);
    }

    public function snapshots(string $proposal, ProjectProposalService $proposals): JsonResponse
    {
        $record = $proposals->find($proposal);

        return ApiResponse::data(
            $record->snapshots()
                ->orderBy('snapshot_number')
                ->get()
                ->map(static fn ($snapshot): array => [
                'id' => $snapshot->id,
                'snapshot_number' => $snapshot->snapshot_number,
                'reason' => $snapshot->reason,
                'workflow_transition_id' => $snapshot->workflow_transition_id,
                'created_at' => $snapshot->created_at?->toIso8601String(),
                'payload' => $snapshot->payload,
            ])->all(),
        );
    }

    public function transition(
        string $proposal,
        string $transition,
        Request $request,
        ProjectProposalService $proposals,
        WorkflowTransitionPipeline $pipeline,
        PlanningSectionService $sections,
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
            ...$this->proposalPayload($record, $result['instance'], $result['permitted_actions'], $sections),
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
        ?PlanningSectionService $sections = null,
    ): array {
        $proposal->loadMissing(['planningSections.documentArtifact.latestVersion']);

        $missingItems = $sections?->missingItems($proposal) ?? [];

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
                'id' => $section->id,
                'section_type' => $section->section_type,
                'status' => $section->status,
                'content' => $section->content,
                'record_version' => $section->record_version,
                'document_artifact_id' => $section->document_artifact_id,
                'document' => $section->documentArtifact === null ? null : [
                    'artifact_id' => $section->documentArtifact->id,
                    'latest_version' => $section->documentArtifact->latestVersion === null ? null : [
                        'id' => $section->documentArtifact->latestVersion->id,
                        'version_number' => $section->documentArtifact->latestVersion->version_number,
                        'status' => $section->documentArtifact->latestVersion->status,
                        'original_filename' => $section->documentArtifact->latestVersion->original_filename,
                    ],
                ],
            ])->all(),
            'submission_readiness' => [
                'is_complete' => $missingItems === [],
                'missing_items' => $missingItems,
            ],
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

    /**
     * Planning sections are the proponent's own content, kept as sent. Laravel turns empty strings
     * into null on the way in; for section text a blank stays blank.
     *
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function withSectionsAsSent(array $validated, Request $request): array
    {
        if (! array_key_exists('sections', $validated)) {
            return $validated;
        }

        $raw = json_decode((string) $request->getContent(), true);

        if (is_array($raw) && is_array($raw['sections'] ?? null)) {
            $validated['sections'] = $raw['sections'];
        }

        return $validated;
    }
}
