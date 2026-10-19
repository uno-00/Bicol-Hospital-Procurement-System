<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Budget;

use App\Application\Budget\AllocationService;
use App\Application\Budget\BudgetWorkspaceQuery;
use App\Application\Budget\FinalAppService;
use App\Application\Budget\FinalPpmpService;
use App\Application\Budget\FundService;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Domain\Workflow\TransitionCommand;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\Office;
use App\Models\User;
use App\Models\WorkflowInstance;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Phase 2 commands: funds, allocations, Final PPMPs and the Final APP. */
final class BudgetController extends Controller
{
    public function workspace(Request $request, BudgetWorkspaceQuery $workspace): JsonResponse
    {
        return ApiResponse::data($workspace->for($this->user($request)));
    }

    /* ---------------------------------------------------------- Funds */

    public function createFund(Request $request, FundService $funds): JsonResponse
    {
        $validated = $request->validate(['fiscal_year' => ['required', 'integer', 'min:2000', 'max:2100'], ...self::fundRules(true)]);
        $fund = $funds->create((int) $validated['fiscal_year'], $validated, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $fund->id, 'record_version' => $fund->record_version], status: 201);
    }

    public function amendFund(string $fund, Request $request, FundService $funds): JsonResponse
    {
        $record = $funds->amend($funds->find($fund), $request->validate(self::fundRules(false)), $this->user($request), $this->requestId($request), $request->header('If-Match'));

        return ApiResponse::data(['id' => $record->id, 'record_version' => $record->record_version]);
    }

    public function recordFund(string $fund, Request $request, FundService $funds): JsonResponse
    {
        $record = $funds->record($funds->find($fund), $this->user($request), $this->requestId($request), $request->header('If-Match'));

        return ApiResponse::data(['id' => $record->id, 'status' => $record->status]);
    }

    public function fundDocument(string $fund, Request $request, FundService $funds): JsonResponse
    {
        $validated = $request->validate(['kind' => ['required', 'string', 'max:64'], 'file' => ['required', 'file', 'max:10240']]);
        $funds->attachDocument($funds->find($fund), $validated['kind'], $validated['file'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['attached' => true], status: 201);
    }

    /* ---------------------------------------------------- Allocations */

    public function createAllocation(Request $request, AllocationService $allocations): JsonResponse
    {
        $validated = $request->validate([
            'fiscal_year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'office_code' => ['required', 'string', 'exists:offices,code'],
            ...self::allocationRules(true),
        ]);

        $allocation = $allocations->create(
            (int) $validated['fiscal_year'],
            (int) Office::query()->where('code', $validated['office_code'])->value('id'),
            $validated,
            $validated['lines'],
            $this->user($request),
            $this->requestId($request),
        );

        return ApiResponse::data(['id' => $allocation->id, 'record_version' => $allocation->record_version, 'workflow_record_version' => $allocation->workflowInstance->record_version], status: 201);
    }

    public function updateAllocation(string $allocation, Request $request, AllocationService $allocations): JsonResponse
    {
        $validated = $request->validate(self::allocationRules(false));
        $record = $allocations->update($allocations->find($allocation), $validated, $validated['lines'], $this->user($request), $this->requestId($request), $request->header('If-Match'));

        return ApiResponse::data(['id' => $record->id, 'record_version' => $record->record_version]);
    }

    public function allocationTransition(string $allocation, string $transition, Request $request, AllocationService $allocations, WorkflowTransitionPipeline $pipeline): JsonResponse
    {
        return $this->transition($allocations->find($allocation)->workflowInstance, $transition, $request, $pipeline);
    }

    /* ----------------------------------------------------- Final PPMP */

    public function createFinalPpmp(Request $request, FinalPpmpService $finalPpmps): JsonResponse
    {
        $validated = $request->validate([
            'fiscal_year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'office_code' => ['required', 'string', 'exists:offices,code'],
        ]);

        $ppmp = $finalPpmps->generate((int) $validated['fiscal_year'], (int) Office::query()->where('code', $validated['office_code'])->value('id'), $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $ppmp->id, 'record_version' => $ppmp->record_version], status: 201);
    }

    public function reviseFinalPpmp(string $ppmp, Request $request, FinalPpmpService $finalPpmps): JsonResponse
    {
        $validated = $request->validate(['note' => ['required', 'string', 'max:2000']]);
        $record = $finalPpmps->revise($finalPpmps->find($ppmp), $validated['note'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id], status: 201);
    }

    public function updateFinalPpmpItem(string $ppmp, string $item, Request $request, FinalPpmpService $finalPpmps): JsonResponse
    {
        $validated = $request->validate([
            'fund_id' => ['sometimes', 'nullable', 'string', 'size:26'],
            'quarter' => ['sometimes', 'string', 'in:Q1,Q2,Q3,Q4'],
            'quantity' => ['sometimes', 'numeric', 'min:0.01'],
            'unit_cost' => ['sometimes', 'numeric', 'min:0'],
            'description' => ['sometimes', 'string', 'max:255'],
        ]);

        $record = $finalPpmps->updateItem($finalPpmps->find($ppmp), $item, $validated, $this->user($request), $this->requestId($request), $request->header('If-Match'));

        return ApiResponse::data(['id' => $record->id, 'record_version' => $record->record_version]);
    }

    public function removeFinalPpmpItem(string $ppmp, string $item, Request $request, FinalPpmpService $finalPpmps): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'max:2000']]);
        $record = $finalPpmps->removeItem($finalPpmps->find($ppmp), $item, $validated['reason'], $this->user($request), $this->requestId($request), $request->header('If-Match'));

        return ApiResponse::data(['id' => $record->id, 'record_version' => $record->record_version]);
    }

    public function finalPpmpTransition(string $ppmp, string $transition, Request $request, FinalPpmpService $finalPpmps, WorkflowTransitionPipeline $pipeline): JsonResponse
    {
        return $this->transition($finalPpmps->find($ppmp)->workflowInstance, $transition, $request, $pipeline);
    }

    public function finalPpmpDocument(string $ppmp, Request $request, FinalPpmpService $finalPpmps): JsonResponse
    {
        $validated = $request->validate(['kind' => ['required', 'string', 'max:64'], 'file' => ['required', 'file', 'max:10240']]);
        $finalPpmps->attachDocument($finalPpmps->find($ppmp), $validated['kind'], $validated['file'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['attached' => true], status: 201);
    }

    /* ------------------------------------------------------ Final APP */

    public function consolidateFinalApp(Request $request, FinalAppService $finalApps): JsonResponse
    {
        $validated = $request->validate(['fiscal_year' => ['required', 'integer', 'min:2000', 'max:2100'], 'note' => ['nullable', 'string', 'max:2000']]);
        $app = $finalApps->consolidate((int) $validated['fiscal_year'], $validated['note'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $app->id, 'workflow_record_version' => $app->workflowInstance->record_version], status: 201);
    }

    public function finalAppTransition(string $app, string $transition, Request $request, FinalAppService $finalApps, WorkflowTransitionPipeline $pipeline): JsonResponse
    {
        return $this->transition($finalApps->find($app)->workflowInstance, $transition, $request, $pipeline);
    }

    public function finalAppDocument(string $app, Request $request, FinalAppService $finalApps): JsonResponse
    {
        $validated = $request->validate(['kind' => ['required', 'string', 'max:64'], 'file' => ['required', 'file', 'max:10240']]);
        $finalApps->attachDocument($finalApps->find($app), $validated['kind'], $validated['file'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['attached' => true], status: 201);
    }

    /* -------------------------------------------------------- Helpers */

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

    /** @return array<string, list<string>> */
    private static function fundRules(bool $creating): array
    {
        $required = $creating ? 'required' : 'sometimes';

        return [
            'title' => [$required, 'string', 'max:255'],
            'source' => [$required, 'string', 'max:255'],
            'classification' => [$required, 'string', 'max:255'],
            'class_code' => [$required, 'string', 'in:MOOE,CO,RHI'],
            'legal_basis' => ['sometimes', 'nullable', 'string', 'max:255'],
            'allotment_ref' => ['sometimes', 'nullable', 'string', 'max:255'],
            'amount' => [$required, 'numeric', 'min:0'],
            'awaiting_enactment' => ['sometimes', 'boolean'],
            'available_until' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
        ];
    }

    /** @return array<string, list<string>> */
    private static function allocationRules(bool $creating): array
    {
        return [
            'title' => [$creating ? 'required' : 'sometimes', 'string', 'max:255'],
            'kind' => ['sometimes', 'string', 'in:annual,augmentation'],
            'purpose' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'requested_amount' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.fund_id' => ['required', 'string', 'size:26'],
            'lines.*.amount' => ['required', 'numeric', 'min:0'],
        ];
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
