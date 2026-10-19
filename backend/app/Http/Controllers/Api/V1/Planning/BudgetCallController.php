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
        ]);

        $budgetCall = $service->create(
            fiscalYear: (int) $validated['fiscal_year'],
            title: $validated['title'],
            instructions: $validated['instructions'] ?? null,
            actor: $user,
            requestId: $request->attributes->get(AssignRequestId::ATTRIBUTE),
        );

        return ApiResponse::data($this->budgetCallPayload($budgetCall), status: 201);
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
