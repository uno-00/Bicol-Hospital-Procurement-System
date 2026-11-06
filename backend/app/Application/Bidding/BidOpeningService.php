<?php

declare(strict_types=1);

namespace App\Application\Bidding;

use App\Application\BAC\BacService;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningContentHasher;
use App\Application\Planning\PlanningPolicyReader;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Procurement\ProcurementRecords;
use App\Models\BidOpening;
use App\Models\BidOpeningAttendance;
use App\Models\BidOpeningObserver;
use App\Models\BidOpeningRecord;
use App\Models\BidSubmission;
use App\Models\ObserverInvitation;
use App\Models\ProcurementActivity;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * FR-BID-002 and FR-BID-004. Intake closes only once the deadline has
 * passed, freezing the count. The opening is prepared (attendance, observers,
 * video reference) and executed through the open_bids transition, whose
 * gates check the quorum and observer rule (open item 7) and the video rule
 * (open item 6) from policy. A wrong reading is corrected by a superseding
 * record version with a reason, never by an edit.
 */
final class BidOpeningService
{
    public const QUORUM_POLICY = 'bidding.opening_quorum';

    public const VIDEO_POLICY = 'bidding.opening_video';

    /** The quorum `basis` rule value that applies IRR Sec. 42.2. */
    public const QUORUM_MAJORITY = 'majority_of_composition';

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementActivityService $activities,
        private readonly BidSubmissionService $submissions,
        private readonly BacService $bac,
        private readonly PlanningPolicyReader $policies,
        private readonly PlanningContentHasher $hasher,
        private readonly ProcurementRecords $records,
        private readonly Clock $clock,
    ) {}

    public function openingFor(ProcurementActivity $activity): BidOpening
    {
        $opening = BidOpening::query()->where('procurement_activity_id', $activity->id)->first();

        if ($opening !== null) {
            return $opening;
        }

        $at = $this->activities->eventAt($activity, 'opening');

        return BidOpening::query()->create([
            'id' => Ulid::generate()->toString(),
            'procurement_activity_id' => $activity->id,
            'scheduled_at' => $at,
            'venue' => (string) \App\Models\ProcurementCalendarEvent::query()->where('procurement_activity_id', $activity->id)->where('type', 'opening')->value('venue'),
            'record_version' => 1,
        ]);
    }

    public function closeIntake(ProcurementActivity $activity, User $actor, ?string $requestId): BidOpening
    {
        $this->authorization->authorize($actor, 'bidding.intake.close', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['receiving']);
        $deadline = $this->activities->eventAt($activity, 'deadline');
        $now = CarbonImmutable::instance($this->clock->now());

        if ($deadline === null || $now->lessThan($deadline)) {
            throw new BusinessValidationException('INTAKE_BEFORE_DEADLINE', 'Bid intake closes only after the submission deadline.', ['deadline' => [$deadline === null ? 'No deadline is set.' : 'The deadline is '.$deadline->toIso8601String().'.']]);
        }

        return DB::transaction(function () use ($activity, $actor, $requestId, $now): BidOpening {
            $opening = BidOpening::query()->whereKey($this->openingFor($activity)->id)->lockForUpdate()->firstOrFail();

            if ($opening->intake_closed_at !== null) {
                throw new BusinessValidationException('INTAKE_ALREADY_CLOSED', 'Bid intake is already closed.', ['opening' => ['Closed at '.$opening->intake_closed_at->toIso8601String().'.']]);
            }

            $opening->intake_closed_at = $now;
            $opening->intake_closed_by = $actor->id;
            $opening->received_count = BidSubmission::query()->where('procurement_activity_id', $activity->id)->where('status', 'submitted')->count();
            $opening->record_version = (int) $opening->record_version + 1;
            $opening->save();
            $this->records->audit($actor, 'bidding.intake.closed', 'procurement_activity', $activity->id, $activity->office_id, null, ['received_count' => $opening->received_count, 'closed_at' => $now->toIso8601String()], null, $requestId);
            $this->markEventDone($activity, 'deadline', $now, 'Bid intake closed at the deadline.', $actor, $requestId);

            return $opening;
        });
    }

    public function recordAttendance(ProcurementActivity $activity, int $userId, bool $present, ?string $note, User $actor, ?string $requestId): BidOpeningAttendance
    {
        $this->authorization->authorize($actor, 'bidding.opening.prepare', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['posted', 'receiving']);

        if (! $this->bac->isActiveBacMember($userId)) {
            throw new BusinessValidationException('NOT_A_BAC_MEMBER', 'Only active BAC members are counted for the quorum.', ['user_id' => ['Add the person to the BAC first.']]);
        }

        return DB::transaction(function () use ($activity, $userId, $present, $note, $actor, $requestId): BidOpeningAttendance {
            $opening = $this->openingFor($activity);
            $row = BidOpeningAttendance::query()->updateOrCreate(['bid_opening_id' => $opening->id, 'user_id' => $userId], ['present' => $present, 'note' => $note, 'recorded_by' => $actor->id]);
            $this->records->audit($actor, 'bidding.opening.attendance', 'procurement_activity', $activity->id, $activity->office_id, null, ['user_id' => $userId, 'present' => $present], $note, $requestId);

            return $row;
        });
    }

    public function recordObserver(ProcurementActivity $activity, string $name, string $organization, string $kind, User $actor, ?string $requestId): BidOpeningObserver
    {
        $this->authorization->authorize($actor, 'bidding.opening.record_observer', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['receiving']);

        return DB::transaction(function () use ($activity, $name, $organization, $kind, $actor, $requestId): BidOpeningObserver {
            $row = BidOpeningObserver::query()->create([
                'bid_opening_id' => $this->openingFor($activity)->id, 'name' => $name, 'organization' => $organization, 'kind' => $kind, 'signed_in_at' => $this->clock->now(), 'recorded_by' => $actor->id,
            ]);
            $this->records->audit($actor, 'bidding.opening.observer', 'procurement_activity', $activity->id, $activity->office_id, null, ['name' => $name, 'organization' => $organization, 'kind' => $kind], null, $requestId);

            return $row;
        });
    }

    /** The kinds of observer IRR Sec. 43.1 requires: the COA, a private group of the sector (43.1.1), a CSO or PO (43.1.2). */
    public const INVITATION_KINDS = ['coa', 'private_sector', 'cso'];

    public function inviteObserver(ProcurementActivity $activity, string $kind, string $name, string $organization, string $invitedOn, string $reference, User $actor, ?string $requestId): ObserverInvitation
    {
        $this->authorization->authorize($actor, 'bidding.opening.prepare', $activity->office_id, 'bidding');

        if (! in_array($kind, self::INVITATION_KINDS, true)) {
            throw new BusinessValidationException('INVITATION_KIND_UNKNOWN', 'Use coa, private_sector or cso.', ['kind' => self::INVITATION_KINDS]);
        }

        if ($invitedOn > CarbonImmutable::instance($this->clock->now())->setTimezone('Asia/Manila')->format('Y-m-d')) {
            throw new BusinessValidationException('INVITATION_DATE_INVALID', 'The invitation date cannot be in the future.', ['invited_on' => ['On or before today.']]);
        }

        return DB::transaction(function () use ($activity, $kind, $name, $organization, $invitedOn, $reference, $actor, $requestId): ObserverInvitation {
            $row = ObserverInvitation::query()->create(['procurement_activity_id' => $activity->id, 'kind' => $kind, 'name' => trim($name), 'organization' => trim($organization), 'invited_on' => $invitedOn, 'reference' => trim($reference), 'recorded_by' => $actor->id]);
            $this->records->audit($actor, 'bidding.observer.invited', 'procurement_activity', $activity->id, $activity->office_id, null, ['kind' => $kind, 'name' => trim($name), 'organization' => trim($organization), 'invited_on' => $invitedOn, 'reference' => trim($reference)], null, $requestId);

            return $row;
        });
    }

    /**
     * IRR Sec. 43.1 and 43.2 for the bid opening of Competitive Bidding: the COA, a private group and a CSO
     * or PO invited in writing at least 5 calendar days before. Absent observers do not stop the opening
     * (Sec. 43.2); missing invitations do. Empty while the quorum rule of the IRR is not loaded.
     *
     * @return list<string>
     */
    public function invitationProblems(ProcurementActivity $activity): array
    {
        $policy = $this->policies->activeVersion(self::QUORUM_POLICY);

        if ($policy === null || ($this->policies->rules($policy)['basis'] ?? null) !== self::QUORUM_MAJORITY || $activity->mode_code !== 'competitive_bidding') {
            return [];
        }

        $opening = $this->activities->eventAt($activity, 'opening');

        if ($opening === null) {
            return [];
        }

        $latest = $opening->setTimezone('Asia/Manila')->startOfDay()->subDays(5)->format('Y-m-d');
        $timely = ObserverInvitation::query()->where('procurement_activity_id', $activity->id)->whereDate('invited_on', '<=', $latest)->pluck('kind')->unique()->all();
        $labels = ['coa' => 'the COA', 'private_sector' => 'an observer from a private group of the sector', 'cso' => 'an observer from a CSO or PO'];
        $missing = array_values(array_diff(self::INVITATION_KINDS, $timely));

        return $missing === [] ? [] : [sprintf('Invite %s in writing at least 5 calendar days before the opening (IRR Sec. 43.1, 43.2).', implode(', ', array_map(static fn (string $kind): string => $labels[$kind], $missing)))];
    }

    public function recordVideo(ProcurementActivity $activity, string $reference, User $actor, ?string $requestId): BidOpening
    {
        $this->authorization->authorize($actor, 'bidding.opening.prepare', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['receiving', 'opened']);

        return DB::transaction(function () use ($activity, $reference, $actor, $requestId): BidOpening {
            $opening = BidOpening::query()->whereKey($this->openingFor($activity)->id)->lockForUpdate()->firstOrFail();
            $opening->video_reference = $reference;
            $opening->record_version = (int) $opening->record_version + 1;
            $opening->save();
            $this->records->audit($actor, 'bidding.opening.video', 'procurement_activity', $activity->id, $activity->office_id, null, ['video_reference' => $reference], null, $requestId);

            return $opening;
        });
    }

    /** @return list<string> */
    public function quorumProblems(ProcurementActivity $activity): array
    {
        $policy = $this->policies->activeVersion(self::QUORUM_POLICY);

        if ($policy === null) {
            return ['The bid-opening quorum and observer rule is not configured yet (decision register, open item 7).'];
        }

        $rules = $this->policies->rules($policy);
        $opening = BidOpening::query()->where('procurement_activity_id', $activity->id)->first();
        $seated = $this->bac->activeBacMembers();
        $roles = array_column($seated, 'member_role', 'user_id');
        $presentIds = $opening === null ? [] : BidOpeningAttendance::query()->where('bid_opening_id', $opening->id)->where('present', true)->pluck('user_id')
            ->map(static fn ($id): int => (int) $id)->filter(static fn (int $id): bool => isset($roles[$id]))->values()->all();
        $present = count($presentIds);
        $observers = $opening === null ? 0 : BidOpeningObserver::query()->where('bid_opening_id', $opening->id)->count();
        $problems = [];

        if (($rules['basis'] ?? null) === self::QUORUM_MAJORITY) {
            // IRR Sec. 42.2: a majority of the total BAC composition, with the Chairperson or Vice-Chairperson present.
            $required = intdiv(count($seated), 2) + 1;

            if ($present < $required) {
                $problems[] = sprintf('%d of the %d BAC members present; a quorum is a majority of the BAC, %d (IRR Sec. 42.2).', $present, count($seated), $required);
            }

            if (filter_var($rules['require_presiding'] ?? false, FILTER_VALIDATE_BOOLEAN)
                && array_filter($presentIds, static fn (int $id): bool => in_array($roles[$id], ['chairperson', 'vice_chairperson'], true)) === []) {
                $problems[] = 'The Chairperson or the Vice-Chairperson must be present (IRR Sec. 42.2).';
            }
        } elseif (! isset($rules['min_members_present'])) {
            $problems[] = 'The configured quorum rule does not state the members required.';
        } elseif ($present < (int) $rules['min_members_present']) {
            $problems[] = sprintf('%d BAC member(s) present; the configured quorum is %d.', $present, (int) $rules['min_members_present']);
        }

        if (isset($rules['min_observers']) && $observers < (int) $rules['min_observers']) {
            $problems[] = sprintf('%d observer(s) signed in; the configured rule requires %d.', $observers, (int) $rules['min_observers']);
        }

        return $problems;
    }

    /** @return list<string> */
    public function videoProblems(ProcurementActivity $activity): array
    {
        $required = $this->videoRequired($activity);

        if ($required === null) {
            return ['Whether the bid-opening video is a blocking requirement is not decided yet (decision register, open item 6).'];
        }

        $reference = BidOpening::query()->where('procurement_activity_id', $activity->id)->value('video_reference');

        return $required && ($reference === null || $reference === '')
            ? ['The configured rule requires the opening video reference before the bids are opened.']
            : [];
    }

    /** Whether the opening of this activity needs the video reference; null while the rule is not configured. */
    public function videoRequired(ProcurementActivity $activity): ?bool
    {
        $policy = $this->policies->activeVersion(self::VIDEO_POLICY);

        if ($policy === null) {
            return null;
        }

        $rules = $this->policies->rules($policy);

        return isset($rules['mandatory_above'])
            ? $this->videoMandatory($activity, (array) $rules['mandatory_above'], (array) ($rules['modes'] ?? []))
            : filter_var($rules['required_before_opening'] ?? false, FILTER_VALIDATE_BOOLEAN);
    }

    /** The members present needed for the quorum under the configured rule, or null when it does not say. */
    public function quorumRequired(): ?int
    {
        $policy = $this->policies->activeVersion(self::QUORUM_POLICY);
        $rules = $policy === null ? [] : $this->policies->rules($policy);

        if (($rules['basis'] ?? null) === self::QUORUM_MAJORITY) {
            return intdiv(count($this->bac->activeBacMembers()), 2) + 1;
        }

        return isset($rules['min_members_present']) ? (int) $rules['min_members_present'] : null;
    }

    /**
     * IRR Sec. 38.3: video recording is mandatory for the listed modes when the ABC is above the
     * amount set for the kind of procurement. The kind follows the plan category, as the PPMP form
     * does: "infrastructure" is Infrastructure, "consult" is Consulting Services, the rest is Goods.
     *
     * @param  array<string, mixed>  $thresholds
     * @param  list<string>  $modes
     */
    private function videoMandatory(ProcurementActivity $activity, array $thresholds, array $modes): bool
    {
        if ($modes !== [] && ! in_array((string) $activity->mode_code, $modes, true)) {
            return false;
        }

        $kind = ProcurementRecords::kindOf($activity->category);

        return isset($thresholds[$kind]) && bccomp(ProcurementRecords::money($activity->abc), ProcurementRecords::money($thresholds[$kind]), 2) > 0;
    }

    /** Runs inside the open_bids transition. */
    public function execute(ProcurementActivity $activity, User $actor, ?string $requestId): void
    {
        $opening = BidOpening::query()->where('procurement_activity_id', $activity->id)->lockForUpdate()->firstOrFail();
        $now = $this->clock->now();
        $readings = $this->submissions->unsealAll($activity, $now);
        $opening->opened_at = $now;
        $opening->opened_by = $actor->id;
        $opening->record_version = (int) $opening->record_version + 1;
        $opening->save();

        $record = BidOpeningRecord::query()->create([
            'bid_opening_id' => $opening->id, 'version' => 1, 'readings' => $readings, 'content_hash' => $this->hasher->hash(['opening' => $opening->id, 'readings' => $readings]),
            'recorded_by' => $actor->id, 'recorded_at' => $now,
        ]);

        $this->records->audit($actor, 'bidding.opening.executed', 'procurement_activity', $activity->id, $activity->office_id, null, ['bids_opened' => count($readings), 'record_hash' => $record->content_hash], null, $requestId);
        $this->markEventDone($activity, 'opening', $now, 'Bids opened at the authorised opening.', $actor, $requestId);
    }

    /**
     * The Calendar of Activities records what actually happened: once intake closes or the
     * bids are opened, the matching scheduled event is marked done at that time (inside the
     * caller's transaction), so it is not reported as an overdue date.
     */
    private function markEventDone(ProcurementActivity $activity, string $type, \DateTimeInterface $at, string $note, User $actor, ?string $requestId): void
    {
        $events = \App\Models\ProcurementCalendarEvent::query()->where('procurement_activity_id', $activity->id)->where('type', $type)->where('status', 'scheduled')->lockForUpdate()->get();

        foreach ($events as $event) {
            $event->fill(['status' => 'done', 'actual_at' => $at, 'note' => $event->note ?? $note])->save();
            $this->records->audit($actor, 'procurement.calendar.event_done', 'procurement_activity', $activity->id, $activity->office_id, null, ['event_id' => $event->id, 'type' => $type], $note, $requestId);
        }
    }

    /**
     * Corrects the opening record by a new version (bidding.opening.supersede_record).
     *
     * @param  array<string, string>  $amountCorrections  submission id => corrected amount as read
     */
    public function supersedeRecord(ProcurementActivity $activity, array $amountCorrections, string $reason, User $actor, ?string $requestId): BidOpeningRecord
    {
        $this->authorization->authorize($actor, 'bidding.opening.supersede_record', $activity->office_id, 'bidding');
        $this->activities->assertState($activity, ['opened', 'evaluating']);

        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A reason is required for this action.', ['reason' => ['Say what was read wrongly.']]);
        }

        return DB::transaction(function () use ($activity, $amountCorrections, $reason, $actor, $requestId): BidOpeningRecord {
            $opening = BidOpening::query()->where('procurement_activity_id', $activity->id)->lockForUpdate()->firstOrFail();
            $latest = BidOpeningRecord::query()->where('bid_opening_id', $opening->id)->orderByDesc('version')->firstOrFail();
            $readings = $latest->readings;

            foreach ($readings as &$reading) {
                if (isset($amountCorrections[$reading['submission_id']])) {
                    $reading['amount_as_read'] = bcadd((string) $amountCorrections[$reading['submission_id']], '0', 2);
                    BidSubmission::query()->whereKey($reading['submission_id'])->update(['amount_as_read' => $reading['amount_as_read']]);
                }
            }
            unset($reading);

            $record = BidOpeningRecord::query()->create([
                'bid_opening_id' => $opening->id, 'version' => $latest->version + 1, 'readings' => $readings,
                'content_hash' => $this->hasher->hash(['opening' => $opening->id, 'readings' => $readings, 'supersedes' => $latest->content_hash]),
                'reason' => $reason, 'recorded_by' => $actor->id, 'recorded_at' => $this->clock->now(),
            ]);
            $this->records->audit($actor, 'bidding.opening.record_superseded', 'procurement_activity', $activity->id, $activity->office_id, ['version' => $latest->version], ['version' => $record->version, 'corrections' => $amountCorrections], $reason, $requestId);

            return $record;
        });
    }
}
