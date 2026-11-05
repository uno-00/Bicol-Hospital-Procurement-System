<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Procurement;

use App\Application\Contract\ContractImplementationService;
use App\Http\Controllers\Api\V1\Concerns\RunsTransitions;
use App\Http\Controllers\Controller;
use App\Models\Contract;
use App\Models\ContractDelivery;
use App\Models\ContractPayment;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Phase 6: milestones, deliveries, inspection, acceptance, variations, payments, close-out, rating. */
final class ContractImplementationController extends Controller
{
    use RunsTransitions;

    public function milestone(string $contract, Request $request, ContractImplementationService $service): JsonResponse
    {
        $validated = $request->validate(['title' => ['required', 'string', 'max:255'], 'deliverable' => ['required', 'string', 'max:5000'], 'due_on' => ['required', 'date_format:Y-m-d'], 'responsible' => ['nullable', 'string', 'max:255']]);
        $row = $service->addMilestone(Contract::query()->findOrFail($contract), $validated, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'sequence' => $row->sequence], status: 201);
    }

    public function delivery(string $contract, Request $request, ContractImplementationService $service): JsonResponse
    {
        $validated = $request->validate(['milestone_id' => ['nullable', 'string', 'size:26'], 'reference' => ['required', 'string', 'max:128'], 'delivered_on' => ['required', 'date_format:Y-m-d'], 'description' => ['required', 'string', 'max:5000']]);
        $row = $service->recordDelivery(Contract::query()->findOrFail($contract), $validated['milestone_id'] ?? null, $validated['reference'], $validated['delivered_on'], $validated['description'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'status' => $row->status], status: 201);
    }

    public function inspection(string $delivery, Request $request, ContractImplementationService $service): JsonResponse
    {
        $validated = $request->validate(['result' => ['required', 'in:passed,failed,partial'], 'findings' => ['required', 'string', 'max:5000'], 'inspected_on' => ['required', 'date_format:Y-m-d']]);
        $row = $service->recordInspection(ContractDelivery::query()->findOrFail($delivery), $validated['result'], $validated['findings'], $validated['inspected_on'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'result' => $row->result], status: 201);
    }

    public function acceptance(string $delivery, Request $request, ContractImplementationService $service): JsonResponse
    {
        $validated = $request->validate(['decision' => ['required', 'in:accepted,rejected'], 'reason' => ['nullable', 'string', 'max:2000']]);
        $row = $service->decideAcceptance(ContractDelivery::query()->findOrFail($delivery), $validated['decision'], $validated['reason'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'decision' => $row->decision], status: 201);
    }

    public function variation(string $contract, Request $request, ContractImplementationService $service): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'in:'.implode(',', ContractImplementationService::VARIATION_TYPES)],
            'description' => ['required', 'string', 'max:5000'],
            'amount_change' => ['nullable', 'numeric'],
            'days_change' => ['nullable', 'integer'],
            'authority_reference' => ['required', 'string', 'max:255'],
            'reason' => ['required', 'string', 'max:2000'],
            'hope_approved' => ['sometimes', 'boolean'],
        ]);

        $row = $service->recordVariation(Contract::query()->findOrFail($contract), $validated['type'], $validated['description'], bcadd((string) ($validated['amount_change'] ?? '0'), '0', 2), (int) ($validated['days_change'] ?? 0), $validated['authority_reference'], $validated['reason'], $this->user($request), $this->requestId($request), (bool) ($validated['hope_approved'] ?? false));

        return ApiResponse::data(['id' => $row->id, 'terms' => $service->currentTerms(Contract::query()->findOrFail($contract))], status: 201);
    }

    public function payment(string $contract, Request $request, ContractImplementationService $service): JsonResponse
    {
        $validated = $request->validate(['delivery_id' => ['nullable', 'string', 'size:26'], 'reference' => ['required', 'string', 'max:128'], 'amount' => ['required', 'numeric', 'min:0.01'], 'evidence_reference' => ['required', 'string', 'max:255']]);
        $row = $service->recordPayment(Contract::query()->findOrFail($contract), $validated['delivery_id'] ?? null, $validated['reference'], bcadd((string) $validated['amount'], '0', 2), $validated['evidence_reference'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'status' => $row->status, 'disbursed_by_bpms' => false], status: 201);
    }

    public function paymentStatus(string $payment, Request $request, ContractImplementationService $service): JsonResponse
    {
        $validated = $request->validate(['status' => ['required', 'in:'.implode(',', ContractImplementationService::PAYMENT_STATUSES)], 'evidence_reference' => ['required', 'string', 'max:255'], 'note' => ['nullable', 'string', 'max:2000']]);
        $row = $service->updatePayment(ContractPayment::query()->findOrFail($payment), $validated['status'], $validated['evidence_reference'], $validated['note'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'status' => $row->status, 'disbursed_by_bpms' => false]);
    }

    public function closeout(string $contract, Request $request, ContractImplementationService $service): JsonResponse
    {
        $validated = $request->validate(['evidence_reference' => ['required', 'string', 'max:255'], 'remarks' => ['required', 'string', 'max:5000']]);
        $service->closeOut(Contract::query()->findOrFail($contract), $validated['evidence_reference'], $validated['remarks'], $this->user($request), $this->requestId($request), $request->input('warranty_kind'), $request->filled('retention_percent') ? (string) $request->input('retention_percent') : null, is_array($request->input('checklist')) ? array_values(array_map('strval', $request->input('checklist'))) : null);

        return ApiResponse::data(['status' => 'closed'], status: 201);
    }

    public function rating(string $contract, Request $request, ContractImplementationService $service): JsonResponse
    {
        $validated = $request->validate(['scores' => ['required', 'array', 'min:1'], 'scores.*' => ['numeric'], 'remarks' => ['required', 'string', 'max:5000']]);
        $row = $service->rate(Contract::query()->findOrFail($contract), $validated['scores'], $validated['remarks'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'overall' => (string) $row->overall], status: 201);
    }
}
