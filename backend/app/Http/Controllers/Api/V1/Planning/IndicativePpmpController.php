<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\IndicativePpmpService;
use App\Domain\Planning\PpmpScope;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class IndicativePpmpController extends Controller
{
    public function index(string $budgetCall, Request $request, IndicativePpmpService $ppmp): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $scope = $request->query('scope');

        $versions = $ppmp->listForBudgetCall(
            $budgetCall,
            $user,
            $scope !== null ? PpmpScope::from((string) $scope) : null,
        );

        return ApiResponse::data($versions->map(fn ($version): array => $this->summaryPayload($version))->all());
    }

    public function store(Request $request, IndicativePpmpService $ppmp): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'budget_call_id' => ['required', 'string', 'size:26'],
            'office_id' => ['nullable', 'integer', 'exists:offices,id'],
            'office_code' => ['nullable', 'string', 'exists:offices,code'],
            'scope' => ['required', 'string', 'in:office,division,agency'],
        ]);

        $version = $ppmp->createVersion(
            budgetCallId: $validated['budget_call_id'],
            scope: PpmpScope::from($validated['scope']),
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            officeId: isset($validated['office_id'])
                ? (int) $validated['office_id']
                : (isset($validated['office_code']) ? (int) \App\Models\Office::query()->where('code', $validated['office_code'])->value('id') : null),
        );

        return ApiResponse::data($this->detailPayload($version), status: 201);
    }

    public function show(string $ppmp, Request $request, IndicativePpmpService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return ApiResponse::data($this->detailPayload($service->findVisible($ppmp, $user)));
    }

    public function refresh(string $ppmp, Request $request, IndicativePpmpService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $version = $service->refreshDraft(
            version: $service->find($ppmp),
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data($this->detailPayload($version));
    }

    public function revise(string $ppmp, Request $request, IndicativePpmpService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:2000'],
        ]);

        $version = $service->revise(
            source: $service->find($ppmp),
            reason: $validated['reason'],
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return ApiResponse::data($this->detailPayload($version), status: 201);
    }

    public function consolidate(string $ppmp, Request $request, IndicativePpmpService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $version = $service->consolidate(
            version: $service->find($ppmp),
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data($this->detailPayload($version));
    }

    /** @return array<string, mixed> */
    private function summaryPayload(\App\Models\IndicativePpmpVersion $version): array
    {
        return [
            'id' => $version->id,
            'budget_call_id' => $version->budget_call_id,
            'office_id' => $version->office_id,
            'office_name' => $version->office?->name,
            'scope' => $version->scope,
            'version_number' => $version->version_number,
            'status' => $version->status,
            'supersedes_ppmp_version_id' => $version->supersedes_ppmp_version_id,
            'superseded_by_ppmp_version_id' => $version->supersededBy?->id,
            'revision_reason' => $version->revision_reason,
            'record_version' => $version->record_version,
        ];
    }

    /** @return array<string, mixed> */
    private function detailPayload(\App\Models\IndicativePpmpVersion $version): array
    {
        $version->loadMissing(['items.projectProposal', 'items.projectProposalItem', 'office', 'budgetCall']);

        return [
            ...$this->summaryPayload($version),
            'items' => $version->items->map(static fn ($item): array => [
                'id' => $item->id,
                'line_number' => $item->line_number,
                'description' => $item->description,
                'amount' => $item->amount,
                'currency' => $item->currency,
                'project_proposal_id' => $item->project_proposal_id,
                'project_proposal_business_number' => $item->projectProposal?->business_number,
                'project_proposal_item_id' => $item->project_proposal_item_id,
                'office_id' => $item->office_id,
                'category' => $item->category,
                'expense_class' => $item->expense_class,
                'quantity' => $item->quantity,
                'unit' => $item->unit,
                'schedule' => $item->schedule,
                'requires_myca' => (bool) $item->requires_myca,
                'fund_source' => $item->fund_source,
            ])->all(),
            'totals' => [
                'item_count' => $version->items->count(),
                'amount' => $version->items->sum('amount'),
            ],
        ];
    }
}
