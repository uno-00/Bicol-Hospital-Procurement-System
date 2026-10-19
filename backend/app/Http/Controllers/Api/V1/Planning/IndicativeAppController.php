<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\IndicativeAppService;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Domain\Workflow\TransitionCommand;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\AppItem;
use App\Models\AppVersion;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class IndicativeAppController extends Controller
{
    public function index(string $budgetCall, IndicativeAppService $apps): JsonResponse
    {
        return ApiResponse::data(
            $apps->listForBudgetCall($budgetCall)->map(fn (AppVersion $version): array => $this->summaryPayload($version))->all(),
        );
    }

    public function store(string $budgetCall, Request $request, IndicativeAppService $apps): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $version = $apps->generate($budgetCall, $user, $request->attributes->get(AssignRequestId::ATTRIBUTE));

        return ApiResponse::data($this->detailPayload($version, $apps->permittedActions($version, $user)), status: 201);
    }

    public function show(string $app, Request $request, IndicativeAppService $apps): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $version = $apps->find($app);

        return ApiResponse::data($this->detailPayload($version, $apps->permittedActions($version, $user)));
    }

    public function transition(
        string $app,
        string $transition,
        Request $request,
        IndicativeAppService $apps,
        WorkflowTransitionPipeline $pipeline,
    ): JsonResponse {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:2000'],
            'override_reason' => ['nullable', 'string', 'max:2000'],
        ]);

        $version = $apps->find($app);

        $result = $pipeline->execute($version->workflowInstance, new TransitionCommand(
            transitionCode: $transition,
            actor: $user,
            reason: $validated['reason'] ?? null,
            overrideReason: $validated['override_reason'] ?? null,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        ));

        return ApiResponse::data([
            ...$this->detailPayload($apps->find($app), $result['permitted_actions']),
            'last_transition' => [
                'code' => $result['transition']->transition_code,
                'from_state' => $result['transition']->from_state,
                'to_state' => $result['transition']->to_state,
            ],
        ]);
    }

    public function revise(string $app, Request $request, IndicativeAppService $apps): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:2000'],
        ]);

        $version = $apps->revise(
            source: $apps->find($app),
            reason: $validated['reason'],
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return ApiResponse::data($this->detailPayload($version, $apps->permittedActions($version, $user)), status: 201);
    }

    /** @return array<string, mixed> */
    private function summaryPayload(AppVersion $version): array
    {
        $version->loadMissing(['workflowInstance', 'supersededBy']);

        return [
            'id' => $version->id,
            'business_number' => $version->business_number,
            'budget_call_id' => $version->budget_call_id,
            'fiscal_year' => $version->fiscal_year,
            'app_type' => $version->app_type,
            'version_number' => $version->version_number,
            'status' => $version->workflowInstance?->current_state,
            'total_amount' => (string) $version->total_amount,
            'currency' => $version->currency,
            'supersedes_app_version_id' => $version->supersedes_app_version_id,
            'superseded_by_app_version_id' => $version->supersededBy?->id,
            'content_hash' => $version->content_hash,
            'locked_by' => $version->locked_by,
            'locked_at' => $version->locked_at?->toIso8601String(),
            'record_version' => $version->record_version,
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $permittedActions
     *
     * @return array<string, mixed>
     */
    private function detailPayload(AppVersion $version, array $permittedActions): array
    {
        $version->loadMissing(['items.projectProposal', 'items.office', 'workflowInstance.definition', 'revision', 'dbmPackage']);
        $instance = $version->workflowInstance;

        return [
            ...$this->summaryPayload($version),
            'project_ranking_id' => $version->project_ranking_id,
            'source_ppmp_version_id' => $version->source_ppmp_version_id,
            'revision' => $version->revision === null ? null : [
                'supersedes_app_version_id' => $version->revision->supersedes_app_version_id,
                'reason' => $version->revision->reason,
                'created_by' => $version->revision->created_by,
            ],
            'dbm_package_id' => $version->dbmPackage?->id,
            'items' => $version->items->map(static fn (AppItem $item): array => [
                'id' => $item->id,
                'line_number' => $item->line_number,
                'project_rank' => $item->project_rank,
                'project_proposal_id' => $item->project_proposal_id,
                'project_proposal_business_number' => $item->projectProposal?->business_number,
                'indicative_ppmp_item_id' => $item->indicative_ppmp_item_id,
                'selection_decision_id' => $item->selection_decision_id,
                'office_id' => $item->office_id,
                'office_name' => $item->office?->name,
                'description' => $item->description,
                'amount' => (string) $item->amount,
                'currency' => $item->currency,
                'inclusion_status' => $item->inclusion_status,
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
