<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Procurement;

use App\Application\Budget\CafService;
use App\Application\Procurement\PurchaseRequestService;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Http\Controllers\Api\V1\Concerns\RunsTransitions;
use App\Http\Controllers\Controller;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Phase 3: Purchase Requests (FR-PRC-001 to 007) and CAFs (FR-PRC-008). */
final class PurchaseRequestController extends Controller
{
    use RunsTransitions;

    public function store(Request $request, PurchaseRequestService $prs): JsonResponse
    {
        $validated = $request->validate([
            'final_ppmp_item_id' => ['required', 'string', 'size:26'],
            ...self::rules(true),
        ]);

        $pr = $prs->create($validated['final_ppmp_item_id'], $validated, $validated['lines'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $pr->id, 'business_number' => $pr->business_number, 'total' => (string) $pr->total, 'record_version' => $pr->record_version, 'workflow_record_version' => $pr->workflowInstance->record_version], status: 201);
    }

    public function update(string $pr, Request $request, PurchaseRequestService $prs): JsonResponse
    {
        $validated = $request->validate(self::rules(false));
        $record = $prs->update($prs->find($pr), $validated, $validated['lines'] ?? null, $this->user($request), $request->header('If-Match'), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'total' => (string) $record->total, 'record_version' => $record->record_version]);
    }

    public function document(string $pr, Request $request, PurchaseRequestService $prs): JsonResponse
    {
        $validated = $request->validate(['kind' => ['required', 'string', 'in:tor,market_study,specification,other'], 'file' => ['required', 'file', 'max:10240']]);
        $prs->attachDocument($prs->find($pr), $validated['kind'], $validated['file'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['attached' => true], status: 201);
    }

    public function transitionPr(string $pr, string $transition, Request $request, PurchaseRequestService $prs, WorkflowTransitionPipeline $pipeline): JsonResponse
    {
        return $this->transition($prs->find($pr)->workflowInstance, $transition, $request, $pipeline);
    }

    /* ------------------------------------------------------------ CAF */

    public function prepareCaf(string $pr, Request $request, PurchaseRequestService $prs, CafService $cafs): JsonResponse
    {
        $validated = $request->validate(['object_of_expenditure' => ['required', 'string', 'max:255'], 'purpose' => ['nullable', 'string', 'max:5000']]);
        $caf = $cafs->prepare($prs->find($pr), $validated['object_of_expenditure'], $validated['purpose'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $caf->id, 'amount' => (string) $caf->amount, 'record_version' => $caf->record_version], status: 201);
    }

    public function issueCaf(string $caf, Request $request, CafService $cafs): JsonResponse
    {
        $record = $cafs->issue($cafs->find($caf), $this->user($request), $request->header('If-Match'), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'business_number' => $record->business_number, 'status' => $record->status, 'content_hash' => $record->content_hash]);
    }

    public function supersedeCaf(string $caf, Request $request, CafService $cafs): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'max:2000'], 'object_of_expenditure' => ['required', 'string', 'max:255']]);
        $replacement = $cafs->supersede($cafs->find($caf), $validated['reason'], $validated['object_of_expenditure'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $replacement->id, 'supersedes_id' => $replacement->supersedes_id, 'status' => $replacement->status], status: 201);
    }

    public function printCaf(string $caf, Request $request, CafService $cafs): JsonResponse
    {
        return ApiResponse::data($cafs->print($cafs->find($caf), $this->user($request), $this->requestId($request)));
    }

    /** @return array<string, list<string>> */
    private static function rules(bool $creating): array
    {
        $lines = $creating ? 'required' : 'sometimes';

        return [
            'title' => ['sometimes', 'string', 'max:255'],
            'purpose' => [$creating ? 'required' : 'sometimes', 'string', 'max:5000'],
            'market_study' => ['sometimes', 'nullable', 'array'],
            'tor' => ['sometimes', 'nullable', 'array'],
            'lines' => [$lines, 'array', 'min:1'],
            'lines.*.description' => ['required', 'string', 'max:255'],
            'lines.*.specification' => ['nullable', 'string', 'max:5000'],
            'lines.*.unit' => ['required', 'string', 'max:32'],
            'lines.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'lines.*.unit_cost' => ['required', 'numeric', 'min:0'],
        ];
    }
}
