<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Planning;

use App\Application\Planning\BudgetCallService;
use App\Application\Planning\PlanningAttachmentService;
use App\Http\Controllers\Controller;
use App\Http\Middleware\AssignRequestId;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class BudgetCallController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $calls = \App\Models\BudgetCall::query()
            ->orderByDesc('fiscal_year')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (\App\Models\BudgetCall $call): array => $this->budgetCallPayload($call));

        return ApiResponse::data($calls->all());
    }

    public function store(Request $request, BudgetCallService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'fiscal_year' => ['required', 'integer', 'min:2000', 'max:2100'],
            'title' => ['required', 'string', 'max:255'],
            'instructions' => ['nullable', 'string', 'max:5000'],
            'opens_on' => ['nullable', 'date_format:Y-m-d'],
            'closes_on' => ['nullable', 'date_format:Y-m-d'],
            ...self::detailRules(),
        ]);

        $budgetCall = $service->create(
            fiscalYear: (int) $validated['fiscal_year'],
            title: $validated['title'],
            instructions: $validated['instructions'] ?? null,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            opensOn: $validated['opens_on'] ?? null,
            closesOn: $validated['closes_on'] ?? null,
            details: $validated['details'] ?? [],
        );

        return ApiResponse::data($this->budgetCallPayload($budgetCall), status: 201);
    }

    public function update(string $budgetCall, Request $request, BudgetCallService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:255'],
            'instructions' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'opens_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'closes_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            ...self::detailRules(),
        ]);

        $record = $service->update(
            budgetCall: $service->find($budgetCall),
            changes: $validated,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data($this->budgetCallPayload($record));
    }

    public function attachDocument(string $budgetCall, Request $request, BudgetCallService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'kind' => ['required', 'string', 'max:64'],
            'review_by' => ['nullable', 'string', 'max:64'],
            'file' => ['required', 'file', 'max:10240'],
        ]);

        $record = $service->attachDocument(
            budgetCall: $service->find($budgetCall),
            kind: $validated['kind'],
            reviewBy: $validated['review_by'] ?? null,
            file: $validated['file'],
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return ApiResponse::data($this->budgetCallPayload($record), status: 201);
    }

    /** @return array<string, list<string>> */
    private static function detailRules(): array
    {
        return [
            'details' => ['sometimes', 'array'],
            'details.instructions' => ['sometimes', 'array'],
            'details.instructions.*' => ['string', 'max:2000'],
            'details.eligibility' => ['sometimes', 'array'],
            'details.eligibility.*' => ['string', 'max:2000'],
            'details.instructionsHtml' => ['sometimes', 'nullable', 'string', 'max:20000'],
            'details.eligibilityHtml' => ['sometimes', 'nullable', 'string', 'max:20000'],
        ];
    }

    public function show(string $budgetCall, BudgetCallService $service): JsonResponse
    {
        return ApiResponse::data($this->budgetCallPayload($service->find($budgetCall)));
    }

    public function open(string $budgetCall, Request $request, BudgetCallService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $record = $service->open(
            budgetCall: $service->find($budgetCall),
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data($this->budgetCallPayload($record));
    }

    public function attachMemorandum(string $budgetCall, Request $request, BudgetCallService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $validated = $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'supersede_reason' => ['nullable', 'string', 'max:2000'],
        ]);

        $record = $service->attachMemorandum(
            budgetCall: $service->find($budgetCall),
            file: $validated['file'],
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
            supersedeReason: $validated['supersede_reason'] ?? null,
        );

        return ApiResponse::data($this->budgetCallPayload($record), status: 201);
    }

    public function close(string $budgetCall, Request $request, BudgetCallService $service): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $record = $service->close(
            budgetCall: $service->find($budgetCall),
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
            ifMatchHeader: $request->header('If-Match'),
        );

        return ApiResponse::data($this->budgetCallPayload($record));
    }

    /** @return array<string, mixed> */
    private function budgetCallPayload(\App\Models\BudgetCall $budgetCall): array
    {
        return [
            'id' => $budgetCall->id,
            'fiscal_year' => $budgetCall->fiscal_year,
            'title' => $budgetCall->title,
            'instructions' => $budgetCall->instructions,
            'status' => $budgetCall->status,
            'opens_at' => $budgetCall->opens_at?->toIso8601String(),
            'closes_at' => $budgetCall->closes_at?->toIso8601String(),
            'memorandum' => app(PlanningAttachmentService::class)->summary($budgetCall->memorandum_artifact_id),
            'record_version' => $budgetCall->record_version,
        ];
    }
}
