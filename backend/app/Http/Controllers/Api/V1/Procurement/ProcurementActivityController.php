<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Procurement;

use App\Application\BAC\BacService;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Procurement\PurchaseRequestService;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Http\Controllers\Api\V1\Concerns\RunsTransitions;
use App\Http\Controllers\Controller;
use App\Models\ProcurementAssignment;
use App\Models\ProcurementCalendarEvent;
use App\Models\ProcurementClarification;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Phase 3: the procurement activity up to bid intake (FR-PRC-010 to 015, FR-BAC-004). */
final class ProcurementActivityController extends Controller
{
    use RunsTransitions;

    public function workspace(Request $request, \App\Application\Procurement\ProcurementWorkspaceQuery $workspace): JsonResponse
    {
        return ApiResponse::data($workspace->for($this->user($request)));
    }

    public function store(Request $request, PurchaseRequestService $prs, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate([
            'purchase_request_id' => ['required', 'string', 'size:26'],
            'title' => ['sometimes', 'string', 'max:255'],
            'description' => ['sometimes', 'string', 'max:5000'],
            'delivery_period' => ['sometimes', 'string', 'max:255'],
        ]);

        $activity = $activities->create($prs->find($validated['purchase_request_id']), $validated, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $activity->id, 'business_number' => $activity->business_number, 'abc' => (string) $activity->abc, 'workflow_record_version' => $activity->workflowInstance->record_version], status: 201);
    }

    public function transitionActivity(string $activity, string $transition, Request $request, ProcurementActivityService $activities, WorkflowTransitionPipeline $pipeline): JsonResponse
    {
        return $this->transition($activities->find($activity)->workflowInstance, $transition, $request, $pipeline);
    }

    public function document(string $activity, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate(['kind' => ['required', 'string', 'max:64'], 'file' => ['required', 'file', 'max:10240']]);
        $activities->attachDocument($activities->find($activity), $validated['kind'], $validated['file'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['attached' => true], status: 201);
    }

    public function modeDecision(string $activity, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate(['mode_code' => ['required', 'string', 'max:64'], 'justification' => ['required', 'string', 'max:5000']]);
        $record = $activities->recordModeDecision($activities->find($activity), $validated['mode_code'], $validated['justification'], $this->user($request), $request->header('If-Match'), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'mode_code' => $record->mode_code, 'mode_label' => $record->mode_label, 'record_version' => $record->record_version]);
    }

    public function addEvent(string $activity, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'string', 'in:'.implode(',', ProcurementActivityService::EVENT_TYPES)],
            'label' => ['required', 'string', 'max:255'],
            'planned_at' => ['required', 'date'],
            'venue' => ['nullable', 'string', 'max:255'],
            'responsible' => ['nullable', 'string', 'max:255'],
            'note' => ['nullable', 'string', 'max:2000'],
        ]);

        $event = $activities->addEvent($activities->find($activity), $validated, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $event->id], status: 201);
    }

    public function moveEvent(string $event, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate(['planned_at' => ['required', 'date'], 'reason' => ['required', 'string', 'max:2000']]);
        $record = $activities->moveEvent(ProcurementCalendarEvent::query()->findOrFail($event), $validated['planned_at'], $validated['reason'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'planned_at' => $record->planned_at->toIso8601String()]);
    }

    public function completeEvent(string $event, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate(['status' => ['required', 'in:done,cancelled'], 'note' => ['nullable', 'string', 'max:2000']]);
        $record = $activities->completeEvent(ProcurementCalendarEvent::query()->findOrFail($event), $validated['status'], $validated['note'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'status' => $record->status]);
    }

    public function posting(string $activity, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate([
            'channel' => ['required', 'string', 'in:'.implode(',', ProcurementActivityService::CHANNELS)],
            'reference' => ['nullable', 'string', 'max:255'],
            'posted_on' => ['required', 'date_format:Y-m-d'],
            'note' => ['nullable', 'string', 'max:2000'],
        ]);

        $posting = $activities->recordPosting($activities->find($activity), $validated['channel'], $validated['reference'] ?? null, $validated['posted_on'], $validated['note'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $posting->id, 'transmitted_by_bpms' => false], status: 201);
    }

    public function bulletin(string $activity, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate([
            'subject' => ['required', 'string', 'max:255'],
            'content' => ['required', 'string', 'max:20000'],
            'material' => ['required', 'boolean'],
            'new_deadline' => ['nullable', 'date'],
            'new_opening' => ['nullable', 'date'],
            'reason' => ['nullable', 'string', 'max:2000'],
        ]);

        $bulletin = $activities->issueBulletin($activities->find($activity), $validated['subject'], $validated['content'], (bool) $validated['material'], $validated['new_deadline'] ?? null, $validated['new_opening'] ?? null, $validated['reason'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $bulletin->id, 'business_number' => $bulletin->business_number], status: 201);
    }

    public function clarification(string $activity, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate([
            'question' => ['required', 'string', 'max:5000'],
            'asked_by_name' => ['required', 'string', 'max:255'],
            'supplier_id' => ['nullable', 'integer', 'exists:suppliers,id'],
            'channel' => ['required', 'string', 'max:64'],
        ]);

        $row = $activities->recordClarification($activities->find($activity), $validated['question'], $validated['asked_by_name'], $validated['supplier_id'] ?? null, $validated['channel'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id], status: 201);
    }

    public function answer(string $clarification, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate(['answer' => ['required', 'string', 'max:5000'], 'bid_bulletin_id' => ['nullable', 'string', 'size:26']]);
        $row = $activities->answerClarification(ProcurementClarification::query()->findOrFail($clarification), $validated['answer'], $validated['bid_bulletin_id'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id]);
    }

    public function assign(string $activity, Request $request, ProcurementActivityService $activities, BacService $bac): JsonResponse
    {
        $validated = $request->validate(['user_email' => ['required', 'email', 'exists:users,email'], 'role' => ['required', 'string', 'in:'.implode(',', BacService::ASSIGNMENT_ROLES)]]);
        $userId = (int) \App\Models\User::query()->where('email', $validated['user_email'])->value('id');
        $row = $bac->assign($activities->find($activity), $userId, $validated['role'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id], status: 201);
    }

    public function release(string $assignment, Request $request, BacService $bac): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'max:2000']]);
        $row = $bac->release(ProcurementAssignment::query()->findOrFail($assignment), $validated['reason'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'released' => true]);
    }
}
