<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Procurement;

use App\Application\Supplier\SupplierService;
use App\Http\Controllers\Api\V1\Concerns\RunsTransitions;
use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Models\SupplierDocument;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Phase 2.5, BAC Secretariat side: registration review, document validation, eligibility. */
final class SupplierController extends Controller
{
    use RunsTransitions;

    public function decide(string $supplier, Request $request, SupplierService $suppliers): JsonResponse
    {
        $validated = $request->validate(['decision' => ['required', 'in:approve,return,reject'], 'reason' => ['nullable', 'string', 'max:2000']]);
        $record = $suppliers->decideRegistration(Supplier::query()->findOrFail($supplier), $validated['decision'], $validated['reason'] ?? null, $this->user($request), $request->header('If-Match'), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'status' => $record->status, 'record_version' => $record->record_version]);
    }

    public function validateDocument(string $document, Request $request, SupplierService $suppliers): JsonResponse
    {
        $validated = $request->validate(['decision' => ['required', 'in:valid,needs_correction'], 'reason' => ['nullable', 'string', 'max:2000']]);
        $record = $suppliers->validateDocument(SupplierDocument::query()->findOrFail($document), $validated['decision'], $validated['reason'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'validation' => $record->validation]);
    }

    public function documentFile(string $document, Request $request, SupplierService $suppliers): Response
    {
        $result = $suppliers->documentFile(SupplierDocument::query()->findOrFail($document), $this->user($request), $this->requestId($request));

        return response($result['contents'], 200, [
            'Content-Type' => 'application/octet-stream',
            'Content-Disposition' => 'attachment; filename="'.addcslashes($result['name'], '"\\').'"',
            'Cache-Control' => 'no-store',
        ]);
    }

    public function eligibility(string $supplier, Request $request, SupplierService $suppliers): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:eligible,suspended,blacklisted'],
            'reason' => ['required', 'string', 'max:2000'],
            'reference' => ['nullable', 'string', 'max:255'],
            'effective_until' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $record = $suppliers->setEligibility(Supplier::query()->findOrFail($supplier), $validated['status'], $validated['reason'], $validated['reference'] ?? null, $validated['effective_until'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'eligibility_status' => $record->eligibility_status]);
    }
}
