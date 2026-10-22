<?php

declare(strict_types=1);

namespace App\Application\BAC;

use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningContentHasher;
use App\Application\Policy\NumberGenerator;
use App\Application\Procurement\ProcurementRecords;
use App\Models\BacCommittee;
use App\Models\BacMeeting;
use App\Models\BacMeetingAttendance;
use App\Models\BacMeetingMinute;
use App\Models\BacResolution;
use App\Models\ProcurementActivity;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * FR-BAC-005 and FR-BAC-006. Meetings with attendance and minutes (each
 * correction of the minutes is a new version with a reason), and BAC
 * resolutions as documents: drafted, submitted, approved by a different
 * person through the workflow, then frozen by hash and database trigger.
 * Resolution types are labels; what each must contain is BRHMC's to define.
 */
final class BacProceedingsService
{
    public const MEETING_TYPES = ['pre_procurement', 'pre_bid', 'bid_opening', 'evaluation', 'post_qualification', 'deliberation', 'mode_decision', 'regular', 'special'];

    public const RESOLUTION_TYPES = ['recommend_award', 'declare_failure', 'postqual_result', 'recommend_mode', 'bidding_documents', 'other'];

    public const RESOLUTION_WORKFLOW = 'bac.resolution';

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementRecords $records,
        private readonly NumberGenerator $numbers,
        private readonly PlanningContentHasher $hasher,
        private readonly Clock $clock,
    ) {}

    /* ------------------------------------------------------ Meetings */

    /** @param  array{type: string, title: string, scheduled_at: string, venue?: string, procurement_activity_id?: string|null}  $data */
    public function scheduleMeeting(BacCommittee $committee, array $data, User $actor, ?string $requestId): BacMeeting
    {
        $this->authorization->authorize($actor, 'bac.activity.record', null, 'bac');

        if (! in_array($data['type'], self::MEETING_TYPES, true)) {
            throw new BusinessValidationException('MEETING_TYPE_UNKNOWN', 'Unknown meeting type.', ['type' => self::MEETING_TYPES]);
        }

        $activity = isset($data['procurement_activity_id']) ? ProcurementActivity::query()->findOrFail($data['procurement_activity_id']) : null;
        $scheduled = CarbonImmutable::parse($data['scheduled_at'])->utc();

        return DB::transaction(function () use ($committee, $data, $activity, $scheduled, $actor, $requestId): BacMeeting {
            $meeting = BacMeeting::query()->create([
                'id' => Ulid::generate()->toString(),
                'business_number' => $this->numbers->next('bac.meeting', ['fiscal_year' => $scheduled->format('Y')]),
                'bac_committee_id' => $committee->id,
                'procurement_activity_id' => $activity?->id,
                'meeting_type' => $data['type'],
                'title' => $data['title'],
                'scheduled_at' => $scheduled,
                'venue' => $data['venue'] ?? '',
                'status' => 'scheduled',
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);
            $this->records->audit($actor, 'bac.meeting.scheduled', 'bac_meeting', $meeting->id, $activity?->office_id, null, ['business_number' => $meeting->business_number, 'type' => $meeting->meeting_type, 'scheduled_at' => $scheduled->toIso8601String()], null, $requestId);

            return $meeting;
        });
    }

    /** @param  list<array{user_id?: int|null, name: string, kind: string, present: bool}>  $attendees */
    public function recordAttendance(BacMeeting $meeting, array $attendees, User $actor, ?string $requestId): BacMeeting
    {
        $this->authorization->authorize($actor, 'bac.activity.record', null, 'bac');
        $this->assertOpen($meeting);

        return DB::transaction(function () use ($meeting, $attendees, $actor, $requestId): BacMeeting {
            foreach ($attendees as $attendee) {
                if (! in_array($attendee['kind'], ['member', 'secretariat', 'twg', 'observer', 'resource'], true)) {
                    throw new BusinessValidationException('ATTENDEE_KIND_UNKNOWN', 'Unknown attendee kind.', ['kind' => ['member', 'secretariat', 'twg', 'observer', 'resource']]);
                }

                BacMeetingAttendance::query()->create([
                    'bac_meeting_id' => $meeting->id, 'user_id' => $attendee['user_id'] ?? null, 'attendee_name' => $attendee['name'],
                    'attendee_kind' => $attendee['kind'], 'present' => (bool) $attendee['present'], 'recorded_by' => $actor->id,
                ]);
            }

            $this->records->audit($actor, 'bac.meeting.attendance', 'bac_meeting', $meeting->id, null, null, ['attendees' => count($attendees)], null, $requestId);

            return $meeting->refresh();
        });
    }

    public function markHeld(BacMeeting $meeting, User $actor, ?string $requestId): BacMeeting
    {
        return $this->changeStatus($meeting, 'held', null, $actor, $requestId);
    }

    public function cancelMeeting(BacMeeting $meeting, string $reason, User $actor, ?string $requestId): BacMeeting
    {
        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A reason is required for this action.', ['reason' => ['Say why the meeting is cancelled.']]);
        }

        return $this->changeStatus($meeting, 'cancelled', $reason, $actor, $requestId);
    }

    /** Records the minutes; a later version corrects them and needs a reason. */
    public function recordMinutes(BacMeeting $meeting, string $content, ?string $reason, User $actor, ?string $requestId): BacMeetingMinute
    {
        $this->authorization->authorize($actor, 'bac.activity.record', null, 'bac');

        if ($meeting->status !== 'held') {
            throw new BusinessValidationException('MEETING_NOT_HELD', 'Minutes are recorded for a meeting that was held.', ['meeting' => ['Mark the meeting as held first.']]);
        }

        return DB::transaction(function () use ($meeting, $content, $reason, $actor, $requestId): BacMeetingMinute {
            $version = (int) BacMeetingMinute::query()->where('bac_meeting_id', $meeting->id)->lockForUpdate()->max('version') + 1;

            if ($version > 1 && trim((string) $reason) === '') {
                throw new BusinessValidationException('REASON_REQUIRED', 'Correcting the minutes needs a reason.', ['reason' => ['Say what was corrected.']]);
            }

            $minutes = BacMeetingMinute::query()->create([
                'bac_meeting_id' => $meeting->id, 'version' => $version, 'content' => $content,
                'content_hash' => $this->hasher->hash(['meeting' => $meeting->id, 'version' => $version, 'content' => $content]),
                'reason' => $reason, 'recorded_by' => $actor->id, 'recorded_at' => $this->clock->now(),
            ]);
            $this->records->audit($actor, 'bac.meeting.minutes_recorded', 'bac_meeting', $meeting->id, null, null, ['version' => $version, 'content_hash' => $minutes->content_hash], $reason, $requestId);

            return $minutes;
        });
    }

    /* --------------------------------------------------- Resolutions */

    /** @param  array{type: string, title: string, body: string, procurement_activity_id?: string|null, bac_meeting_id?: string|null}  $data */
    public function draftResolution(array $data, User $actor, ?string $requestId): BacResolution
    {
        $this->authorization->authorize($actor, 'bac.resolution.draft', null, 'bac');

        if (! in_array($data['type'], self::RESOLUTION_TYPES, true)) {
            throw new BusinessValidationException('RESOLUTION_TYPE_UNKNOWN', 'Unknown resolution type.', ['type' => self::RESOLUTION_TYPES]);
        }

        $activity = isset($data['procurement_activity_id']) ? ProcurementActivity::query()->findOrFail($data['procurement_activity_id']) : null;
        $meeting = isset($data['bac_meeting_id']) ? BacMeeting::query()->findOrFail($data['bac_meeting_id']) : null;

        return DB::transaction(function () use ($data, $activity, $meeting, $actor, $requestId): BacResolution {
            $id = Ulid::generate()->toString();
            $instance = $this->records->startWorkflow(self::RESOLUTION_WORKFLOW, 'bac_resolution', $id, (int) ($activity?->office_id ?? \App\Models\Office::query()->whereNull('parent_id')->value('id')));
            $resolution = BacResolution::query()->create([
                'id' => $id,
                'business_number' => $this->numbers->next('bac.resolution', ['fiscal_year' => $this->clock->now()->format('Y')]),
                'resolution_type' => $data['type'],
                'procurement_activity_id' => $activity?->id,
                'bac_meeting_id' => $meeting?->id,
                'title' => $data['title'],
                'body' => $data['body'],
                'workflow_instance_id' => $instance->id,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);
            $this->records->audit($actor, 'bac.resolution.drafted', 'bac_resolution', $id, $activity?->office_id, null, ['business_number' => $resolution->business_number, 'type' => $data['type'], 'procurement_activity_id' => $activity?->id], null, $requestId);

            return $this->findResolution($id);
        });
    }

    /** @param  array{title?: string, body?: string}  $changes */
    public function updateResolution(BacResolution $resolution, array $changes, User $actor, ?string $ifMatch, ?string $requestId): BacResolution
    {
        $this->authorization->authorize($actor, 'bac.resolution.draft', null, 'bac');

        if (! in_array($resolution->workflowInstance->current_state, ['draft', 'returned'], true)) {
            throw new BusinessValidationException('RESOLUTION_NOT_EDITABLE', 'Only a draft or returned resolution can be changed.', ['resolution' => ['It is '.$resolution->workflowInstance->current_state.'.']]);
        }

        return DB::transaction(function () use ($resolution, $changes, $actor, $ifMatch, $requestId): BacResolution {
            $locked = BacResolution::query()->whereKey($resolution->id)->lockForUpdate()->firstOrFail();
            $changes = array_intersect_key($changes, array_flip(['title', 'body']));
            $old = $locked->only(array_keys($changes));
            $this->records->bump($locked, $ifMatch);
            $locked->fill($changes)->save();
            $this->records->audit($actor, 'bac.resolution.updated', 'bac_resolution', $locked->id, null, $old, $changes, null, $requestId);

            return $this->findResolution($locked->id);
        });
    }

    /** Runs inside the approve transition. */
    public function freeze(BacResolution $resolution): void
    {
        $resolution->approved_at = $this->clock->now();
        $resolution->content_hash = $this->hasher->hash($resolution->only(['business_number', 'resolution_type', 'procurement_activity_id', 'bac_meeting_id', 'title', 'body']));
        $resolution->record_version = (int) $resolution->record_version + 1;
        $resolution->save();
    }

    public function findResolution(string $id): BacResolution
    {
        return BacResolution::query()->with('workflowInstance.definition')->findOrFail($id);
    }

    private function changeStatus(BacMeeting $meeting, string $status, ?string $reason, User $actor, ?string $requestId): BacMeeting
    {
        $this->authorization->authorize($actor, 'bac.activity.record', null, 'bac');
        $this->assertOpen($meeting);

        return DB::transaction(function () use ($meeting, $status, $reason, $actor, $requestId): BacMeeting {
            $locked = BacMeeting::query()->whereKey($meeting->id)->lockForUpdate()->firstOrFail();
            $locked->fill(['status' => $status, 'held_at' => $status === 'held' ? $this->clock->now() : null, 'cancel_reason' => $reason, 'record_version' => (int) $locked->record_version + 1])->save();
            $this->records->audit($actor, 'bac.meeting.'.$status, 'bac_meeting', $locked->id, null, ['status' => 'scheduled'], ['status' => $status], $reason, $requestId);

            return $locked;
        });
    }

    private function assertOpen(BacMeeting $meeting): void
    {
        if ($meeting->status !== 'scheduled') {
            throw new BusinessValidationException('MEETING_NOT_SCHEDULED', 'This meeting is already '.$meeting->status.'.', ['meeting' => ['Not open for changes.']]);
        }
    }
}
