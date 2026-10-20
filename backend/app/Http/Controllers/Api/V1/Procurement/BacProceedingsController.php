<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Procurement;

use App\Application\BAC\BacProceedingsService;
use App\Application\BAC\BacService;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Workflow\WorkflowTransitionPipeline;
use App\Http\Controllers\Api\V1\Concerns\RunsTransitions;
use App\Http\Controllers\Controller;
use App\Models\BacCommittee;
use App\Models\BacMeeting;
use App\Models\ProcurementAssignment;
use App\Models\User;
use App\Support\Api\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** BAC meetings, minutes and resolutions (FR-BAC-005/006), COI declarations, activity suspension. */
final class BacProceedingsController extends Controller
{
    use RunsTransitions;

    public function scheduleMeeting(Request $request, BacProceedingsService $proceedings): JsonResponse
    {
        $validated = $request->validate([
            'bac_committee_id' => ['required', 'string', 'size:26'],
            'type' => ['required', 'string', 'in:'.implode(',', BacProceedingsService::MEETING_TYPES)],
            'title' => ['required', 'string', 'max:255'],
            'scheduled_at' => ['required', 'date'],
            'venue' => ['nullable', 'string', 'max:255'],
            'procurement_activity_id' => ['nullable', 'string', 'size:26'],
        ]);

        $meeting = $proceedings->scheduleMeeting(BacCommittee::query()->findOrFail($validated['bac_committee_id']), $validated, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $meeting->id, 'business_number' => $meeting->business_number], status: 201);
    }

    public function attendance(string $meeting, Request $request, BacProceedingsService $proceedings): JsonResponse
    {
        $validated = $request->validate([
            'attendees' => ['required', 'array', 'min:1'],
            'attendees.*.user_email' => ['nullable', 'email', 'exists:users,email'],
            'attendees.*.name' => ['required', 'string', 'max:255'],
            'attendees.*.kind' => ['required', 'in:member,secretariat,twg,observer,resource'],
            'attendees.*.present' => ['required', 'boolean'],
        ]);

        $attendees = array_map(static fn (array $a): array => [...$a, 'user_id' => isset($a['user_email']) ? (int) User::query()->where('email', $a['user_email'])->value('id') : null], $validated['attendees']);
        $proceedings->recordAttendance(BacMeeting::query()->findOrFail($meeting), $attendees, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['recorded' => count($attendees)], status: 201);
    }

    public function held(string $meeting, Request $request, BacProceedingsService $proceedings): JsonResponse
    {
        $record = $proceedings->markHeld(BacMeeting::query()->findOrFail($meeting), $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'status' => $record->status]);
    }

    public function cancel(string $meeting, Request $request, BacProceedingsService $proceedings): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'max:2000']]);
        $record = $proceedings->cancelMeeting(BacMeeting::query()->findOrFail($meeting), $validated['reason'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'status' => $record->status]);
    }

    public function minutes(string $meeting, Request $request, BacProceedingsService $proceedings): JsonResponse
    {
        $validated = $request->validate(['content' => ['required', 'string', 'max:200000'], 'reason' => ['nullable', 'string', 'max:2000']]);
        $minutes = $proceedings->recordMinutes(BacMeeting::query()->findOrFail($meeting), $validated['content'], $validated['reason'] ?? null, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['version' => $minutes->version, 'content_hash' => $minutes->content_hash], status: 201);
    }

    public function draftResolution(Request $request, BacProceedingsService $proceedings): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'string', 'in:'.implode(',', BacProceedingsService::RESOLUTION_TYPES)],
            'title' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string', 'max:200000'],
            'procurement_activity_id' => ['nullable', 'string', 'size:26'],
            'bac_meeting_id' => ['nullable', 'string', 'size:26'],
        ]);

        $resolution = $proceedings->draftResolution($validated, $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $resolution->id, 'business_number' => $resolution->business_number, 'record_version' => $resolution->record_version, 'workflow_record_version' => $resolution->workflowInstance->record_version], status: 201);
    }

    public function updateResolution(string $resolution, Request $request, BacProceedingsService $proceedings): JsonResponse
    {
        $validated = $request->validate(['title' => ['sometimes', 'string', 'max:255'], 'body' => ['sometimes', 'string', 'max:200000']]);
        $record = $proceedings->updateResolution($proceedings->findResolution($resolution), $validated, $this->user($request), $request->header('If-Match'), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'record_version' => $record->record_version]);
    }

    public function transitionResolution(string $resolution, string $transition, Request $request, BacProceedingsService $proceedings, WorkflowTransitionPipeline $pipeline): JsonResponse
    {
        return $this->transition($proceedings->findResolution($resolution)->workflowInstance, $transition, $request, $pipeline);
    }

    public function declare(string $assignment, Request $request, BacService $bac): JsonResponse
    {
        $validated = $request->validate(['declaration' => ['required', 'in:no_conflict,conflict'], 'statement' => ['required', 'string', 'max:2000']]);
        $row = $bac->declare(ProcurementAssignment::query()->findOrFail($assignment), $validated['declaration'], $validated['statement'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $row->id, 'declaration' => $row->declaration], status: 201);
    }

    public function suspend(string $activity, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'max:2000']]);
        $record = $activities->suspend($activities->find($activity), $validated['reason'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'suspended' => true]);
    }

    public function resume(string $activity, Request $request, ProcurementActivityService $activities): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'max:2000']]);
        $record = $activities->resume($activities->find($activity), $validated['reason'], $this->user($request), $this->requestId($request));

        return ApiResponse::data(['id' => $record->id, 'suspended' => false]);
    }
}
