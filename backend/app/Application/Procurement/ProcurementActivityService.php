<?php

declare(strict_types=1);

namespace App\Application\Procurement;

use App\Application\Budget\CafService;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\PlanningPolicyReader;
use App\Application\Policy\NumberGenerator;
use App\Application\Policy\ReferenceListResolver;
use App\Models\BidBulletin;
use App\Models\Caf;
use App\Models\FinalAppItem;
use App\Models\ProcurementActivity;
use App\Models\ProcurementCalendarChange;
use App\Models\ProcurementCalendarEvent;
use App\Models\ProcurementClarification;
use App\Models\ProcurementPosting;
use App\Models\ProcurementSuspension;
use App\Models\PurchaseRequest;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * FR-PRC-010 to FR-PRC-015. The BAC Secretariat opens the activity from an
 * approved Purchase Request with an issued CAF. The mode is recommended for
 * information only and decided by an authorised person with a justification;
 * no threshold or mode condition is coded here (open item 12). The Calendar of
 * Activities holds every date; a moved date keeps its old value and reason.
 * Postings are recorded by staff: BPMS transmits nothing to PhilGEPS.
 */
final class ProcurementActivityService
{
    public const WORKFLOW = 'procurement.activity';

    public const MODES_LIST = 'procurement.modes';

    public const MODE_RULES_POLICY = 'procurement.mode_rules';

    public const EVENT_TYPES = ['pre_procurement', 'posting', 'prebid', 'deadline', 'opening', 'evaluation', 'postqual', 'resolution', 'award', 'contract', 'ntp', 'other'];

    public const CHANNELS = ['philgeps', 'website', 'bulletin_board', 'newspaper'];

    /** States before bid intake closes, when the calendar and bulletins can still change. */
    private const PRE_OPENING = ['caf_issued', 'method_pending', 'method_approved', 'preparation', 'posted', 'receiving'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly ProcurementRecords $records,
        private readonly NumberGenerator $numbers,
        private readonly CafService $cafs,
        private readonly ReferenceListResolver $referenceLists,
        private readonly PlanningPolicyReader $policies,
        private readonly Clock $clock,
        private readonly \App\Application\Policy\WorkingDayCalculator $workingDays,
    ) {}

    /** @param  array{title?: string, description?: string, delivery_period?: string}  $details */
    public function create(PurchaseRequest $pr, array $details, User $actor, ?string $requestId): ProcurementActivity
    {
        $this->authorization->authorize($actor, 'procurement.activity.open', $pr->office_id, 'procurement');
        $caf = Caf::query()->where('purchase_request_id', $pr->id)->where('status', 'issued')->first();

        if ($pr->workflowInstance->current_state !== 'approved' || $caf === null) {
            throw new BusinessValidationException('ACTIVITY_PREREQUISITES', 'A procurement activity needs an approved Purchase Request with an issued CAF.', ['purchase_request' => ['Approve the PR and issue its CAF first.']]);
        }

        return DB::transaction(function () use ($pr, $caf, $details, $actor, $requestId): ProcurementActivity {
            if (ProcurementActivity::query()->where('purchase_request_id', $pr->id)->lockForUpdate()->exists()) {
                throw new BusinessValidationException('ACTIVITY_EXISTS', 'This Purchase Request already has a procurement activity.', ['purchase_request' => ['Open the existing activity.']]);
            }

            $id = Ulid::generate()->toString();
            $instance = $this->records->startWorkflow(self::WORKFLOW, 'procurement_activity', $id, (int) $pr->office_id);

            $activity = ProcurementActivity::query()->create([
                'id' => $id,
                'business_number' => $this->numbers->next('procurement.activity', ['fiscal_year' => (string) $pr->fiscal_year]),
                'fiscal_year' => $pr->fiscal_year,
                'office_id' => $pr->office_id,
                'purchase_request_id' => $pr->id,
                'caf_id' => $caf->id,
                'title' => $details['title'] ?? $pr->title,
                'abc' => ProcurementRecords::money($caf->amount),
                'category' => $pr->category,
                'description' => $details['description'] ?? $pr->purpose,
                'delivery_period' => $details['delivery_period'] ?? (string) ($pr->tor['deliveryPeriod'] ?? $pr->tor['delivery_period'] ?? ''),
                'workflow_instance_id' => $instance->id,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            $this->records->audit($actor, 'procurement.activity.created', 'procurement_activity', $id, $activity->office_id, null, ['business_number' => $activity->business_number, 'purchase_request_id' => $pr->id, 'caf_id' => $caf->id, 'abc' => (string) $activity->abc], null, $requestId);

            return $this->find($id);
        });
    }

    /* ----------------------------------------------- Procurement mode */

    /**
     * Advisory only (FR-PRC-010). Lists what the configured rules would look
     * at; it never picks a mode while no rule set is configured, and its
     * output is never treated as the decision.
     *
     * @return array<string, mixed>
     */
    public function recommendation(ProcurementActivity $activity): array
    {
        $pr = PurchaseRequest::query()->findOrFail($activity->purchase_request_id);
        $appMode = FinalAppItem::query()->where('final_ppmp_item_id', $pr->final_ppmp_item_id)->latest('created_at')->value('mode_label');
        $policy = $this->policies->activeVersion(self::MODE_RULES_POLICY);
        $basis = [
            'Approved Budget for the Contract: '.number_format((float) $activity->abc, 2),
            'Category: '.($activity->category !== '' ? $activity->category : 'not stated'),
            'Mode in the Final APP: '.($appMode ?? 'not stated'),
        ];

        return [
            'code' => null,
            'label' => 'No recommendation',
            'basis' => [...$basis, $policy === null
                ? 'No procurement mode rules are configured (decision register, open item 12), so the system does not suggest a mode.'
                : 'Mode rules '.$policy->legal_source.' are configured, but automatic evaluation is not built; the decision maker applies them.'],
            'rule_set' => $policy?->id,
            'generated_at' => $this->clock->now()->format(DATE_ATOM),
        ];
    }

    /** Stages the human decision; the approve_mode transition checks it (FR-PRC-011). */
    public function recordModeDecision(ProcurementActivity $activity, string $modeCode, string $justification, User $actor, ?string $ifMatch, ?string $requestId): ProcurementActivity
    {
        $this->authorization->authorize($actor, 'procurement.mode.approve', $activity->office_id, 'procurement');
        $this->assertState($activity, ['method_pending']);

        if (trim($justification) === '') {
            throw new BusinessValidationException('MODE_JUSTIFICATION_REQUIRED', 'The mode decision needs a justification.', ['justification' => ['State the legal basis and reasons.']]);
        }

        $modes = $this->referenceLists->effectiveItems(self::MODES_LIST, $this->clock->now());

        if ($modes === []) {
            throw new BusinessValidationException('MODE_LIST_NOT_CONFIGURED', 'The list of procurement modes is not configured yet (legal reference data, decision register open item 12).', ['mode_code' => ['Ask the BAC Secretariat to load the modes with their legal basis.']]);
        }

        $mode = collect($modes)->firstWhere('code', $modeCode);

        if ($mode === null) {
            throw new BusinessValidationException('MODE_UNKNOWN', 'Choose a mode from the configured list.', ['mode_code' => array_map(static fn ($m): string => $m->code, $modes)]);
        }

        return DB::transaction(function () use ($activity, $mode, $justification, $actor, $ifMatch, $requestId): ProcurementActivity {
            $locked = ProcurementActivity::query()->whereKey($activity->id)->lockForUpdate()->firstOrFail();
            $old = $locked->only(['mode_code', 'mode_label', 'mode_justification']);
            $this->records->bump($locked, $ifMatch);
            $locked->fill(['mode_code' => $mode->code, 'mode_label' => $mode->label, 'mode_justification' => $justification, 'mode_decided_by' => $actor->id, 'mode_decided_at' => $this->clock->now()])->save();
            $this->records->audit($actor, 'procurement.mode.decision_recorded', 'procurement_activity', $locked->id, $locked->office_id, $old, ['mode_code' => $mode->code, 'mode_label' => $mode->label], $justification, $requestId);

            return $locked;
        });
    }

    /* ------------------------------------------ Calendar of Activities */

    /** @param  array{type: string, label: string, planned_at: string, venue?: string, responsible?: string, note?: string}  $data */
    public function addEvent(ProcurementActivity $activity, array $data, User $actor, ?string $requestId): ProcurementCalendarEvent
    {
        $this->authorization->authorize($actor, 'procurement.calendar.manage', $activity->office_id, 'procurement');
        $this->assertState($activity, ['method_approved', 'preparation', 'posted', 'receiving', 'opened', 'evaluating', 'post_qualifying', 'recommended', 'hope_approved', 'noa_issued', 'contracted']);
        $this->assertEventType($data['type']);

        if (in_array($data['type'], ['deadline', 'opening'], true)
            && ProcurementCalendarEvent::query()->where('procurement_activity_id', $activity->id)->where('type', $data['type'])->where('status', '!=', 'cancelled')->exists()) {
            throw new BusinessValidationException('CALENDAR_EVENT_EXISTS', 'The activity already has this date. Move it instead; after posting it moves only through a bid bulletin.', ['type' => ['Already set.']]);
        }

        return DB::transaction(function () use ($activity, $data, $actor, $requestId): ProcurementCalendarEvent {
            $event = ProcurementCalendarEvent::query()->create([
                'id' => Ulid::generate()->toString(),
                'procurement_activity_id' => $activity->id,
                'type' => $data['type'],
                'label' => $data['label'],
                'planned_at' => CarbonImmutable::parse($data['planned_at'])->utc(),
                'venue' => $data['venue'] ?? '',
                'responsible' => $data['responsible'] ?? '',
                'note' => $data['note'] ?? null,
                'status' => 'scheduled',
                'created_by' => $actor->id,
            ]);
            $this->records->audit($actor, 'procurement.calendar.event_added', 'procurement_activity', $activity->id, $activity->office_id, null, ['event_id' => $event->id, 'type' => $event->type, 'planned_at' => $event->planned_at->toIso8601String()], null, $requestId);

            return $event;
        });
    }

    /** Moves a date with a reason; the deadline and opening move only by bulletin once posted. */
    public function moveEvent(ProcurementCalendarEvent $event, string $plannedAt, string $reason, User $actor, ?string $requestId, ?string $bulletinId = null): ProcurementCalendarEvent
    {
        $activity = ProcurementActivity::query()->with('workflowInstance')->findOrFail($event->procurement_activity_id);
        $this->authorization->authorize($actor, 'procurement.calendar.manage', $activity->office_id, 'procurement');

        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A reason is required for this action.', ['reason' => ['Say why the date moves.']]);
        }

        if ($bulletinId === null && in_array($event->type, ['deadline', 'opening'], true) && ! in_array($activity->workflowInstance->current_state, ['method_approved', 'preparation'], true)) {
            throw new BusinessValidationException('CALENDAR_DEADLINE_FIXED', 'After posting, the bid deadline and opening move only through a bid bulletin.', ['planned_at' => ['Issue a bid bulletin to change it.']]);
        }

        return DB::transaction(function () use ($event, $plannedAt, $reason, $actor, $requestId, $bulletinId, $activity): ProcurementCalendarEvent {
            $locked = ProcurementCalendarEvent::query()->whereKey($event->id)->lockForUpdate()->firstOrFail();
            $from = $locked->planned_at;
            $to = CarbonImmutable::parse($plannedAt)->utc();
            ProcurementCalendarChange::query()->create([
                'procurement_calendar_event_id' => $locked->id, 'from_at' => $from, 'to_at' => $to, 'reason' => $reason, 'bid_bulletin_id' => $bulletinId, 'changed_by' => $actor->id, 'changed_at' => $this->clock->now(),
            ]);
            $locked->planned_at = $to;
            $locked->save();
            $this->records->audit($actor, 'procurement.calendar.event_moved', 'procurement_activity', $activity->id, $activity->office_id, ['event_id' => $locked->id, 'planned_at' => $from->toIso8601String()], ['planned_at' => $to->toIso8601String(), 'bid_bulletin_id' => $bulletinId], $reason, $requestId);

            return $locked;
        });
    }

    public function completeEvent(ProcurementCalendarEvent $event, string $status, ?string $note, User $actor, ?string $requestId): ProcurementCalendarEvent
    {
        $activity = ProcurementActivity::query()->findOrFail($event->procurement_activity_id);
        $this->authorization->authorize($actor, 'procurement.calendar.manage', $activity->office_id, 'procurement');

        if (! in_array($status, ['done', 'cancelled'], true) || $event->status !== 'scheduled') {
            throw new BusinessValidationException('CALENDAR_STATUS_INVALID', 'A scheduled event can be marked done or cancelled once.', ['status' => ['Use done or cancelled.']]);
        }

        if ($status === 'cancelled' && in_array($event->type, ['deadline', 'opening'], true)) {
            throw new BusinessValidationException('CALENDAR_DEADLINE_FIXED', 'The bid deadline and opening cannot be cancelled; move them through a bid bulletin.', ['status' => ['Not allowed for this event.']]);
        }

        return DB::transaction(function () use ($event, $status, $note, $actor, $requestId, $activity): ProcurementCalendarEvent {
            $locked = ProcurementCalendarEvent::query()->whereKey($event->id)->lockForUpdate()->firstOrFail();
            $locked->fill(['status' => $status, 'actual_at' => $status === 'done' ? $this->clock->now() : null, 'note' => $note ?? $locked->note])->save();
            $this->records->audit($actor, 'procurement.calendar.event_'.$status, 'procurement_activity', $activity->id, $activity->office_id, null, ['event_id' => $locked->id], $note, $requestId);

            return $locked;
        });
    }

    /** The current planned time of the activity's deadline or opening event. */
    public function eventAt(ProcurementActivity $activity, string $type): ?CarbonImmutable
    {
        $value = ProcurementCalendarEvent::query()->where('procurement_activity_id', $activity->id)->where('type', $type)->where('status', '!=', 'cancelled')->orderBy('created_at')->value('planned_at');

        return $value === null ? null : CarbonImmutable::parse($value);
    }

    /** @return list<string> */
    public function calendarProblems(ProcurementActivity $activity): array
    {
        $problems = [];
        $deadline = $this->eventAt($activity, 'deadline');
        $opening = $this->eventAt($activity, 'opening');

        if ($deadline === null) {
            $problems[] = 'Set the bid submission deadline in the Calendar of Activities.';
        }

        if ($opening === null) {
            $problems[] = 'Set the bid opening in the Calendar of Activities.';
        }

        if ($deadline !== null && $opening !== null && $opening->lessThan($deadline)) {
            $problems[] = 'The bid opening is set before the submission deadline.';
        }

        if ($deadline !== null && $deadline->lessThanOrEqualTo(CarbonImmutable::instance($this->clock->now()))) {
            $problems[] = 'The bid submission deadline has already passed.';
        }

        return $this->irrDeadlinesEnforced() ? [...$problems, ...$this->irrCalendarChecks($activity)] : $problems;
    }

    /**
     * IRR Sec. 51.4 and 51.5: a bid bulletin is issued at least 7 calendar days before the deadline; a
     * later one must move the deadline so that it is. Enforced like the calendar checks.
     */
    private function assertBulletinInTime(ProcurementActivity $activity, ?string $newDeadline): void
    {
        $policy = $this->policies->activeVersion('procurement.calendar_periods');
        $deadline = $newDeadline !== null ? CarbonImmutable::parse($newDeadline) : $this->eventAt($activity, 'deadline');

        if ($policy === null || $deadline === null || ! $this->irrDeadlinesEnforced()) {
            return;
        }

        $days = (int) ($this->policies->rules($policy)['bulletin_days_before_deadline'] ?? 7);
        $today = CarbonImmutable::instance($this->clock->now())->setTimezone('Asia/Manila')->startOfDay();

        if ($today->diffInDays($deadline->setTimezone('Asia/Manila')->startOfDay(), false) < $days) {
            throw new BusinessValidationException('BULLETIN_TOO_LATE', sprintf('A bid bulletin is issued at least %d calendar days before the bid deadline (IRR Sec. 51.4, 51.5). Move the deadline with the bulletin.', $days), ['new_deadline' => ['At least '.$days.' days from today.']]);
        }
    }

    /**
     * The periods the IRR sets after posting, as due dates for this activity: bid validity (Sec. 57.1),
     * post-qualification (63.2, 63.8), notice to the other bidders (66.1), the HoPE's action on the
     * recommendation (66.2), the contract and performance security after the NOA (66.5), and the
     * maximum period from opening to award (67.1). Each is counted from the recorded event; a due date
     * appears once its starting event has happened. Shown, not enforced: the IRR sets the duty, the BAC
     * and the HoPE act.
     *
     * @return list<array{label: string, section: string, dueOn: string, doneOn: ?string}>
     */
    public function irrDueDates(ProcurementActivity $activity): array
    {
        $policy = $this->policies->activeVersion('procurement.calendar_periods');

        if ($policy === null) {
            return [];
        }

        $rules = $this->policies->rules($policy);
        $zone = 'Asia/Manila';
        $day = static fn ($at): ?CarbonImmutable => $at === null ? null : CarbonImmutable::parse($at)->setTimezone($zone)->startOfDay();
        $when = function (string $transition) use ($activity, $day): ?CarbonImmutable {
            $at = \App\Models\WorkflowTransitionHistory::query()->where('workflow_instance_id', $activity->workflow_instance_id)->where('transition_code', $transition)->orderByDesc('occurred_at')->value('occurred_at');

            return $day($at);
        };
        $award = \App\Models\Award::query()->where('procurement_activity_id', $activity->id)->orderByDesc('created_at')->first();
        $contract = \App\Models\Contract::query()->where('procurement_activity_id', $activity->id)->first();
        $opened = $day(\App\Models\BidOpening::query()->where('procurement_activity_id', $activity->id)->value('opened_at'));
        $ranked = $when('rank');
        $recommended = $when('recommend');
        $awarded = $award?->decided_at === null ? null : $day($award->decided_at);
        $noaReceived = $award?->noa_received_on === null ? null : $day($award->noa_received_on);
        $signed = $contract === null ? null : $day(\App\Models\ContractSignature::query()->where('contract_id', $contract->id)->max('signed_at'));
        $iso = static fn (?CarbonImmutable $date): ?string => $date?->format('Y-m-d');
        $due = [];
        $add = function (string $label, string $section, ?CarbonImmutable $from, int $days, ?CarbonImmutable $done) use (&$due, $iso): void {
            if ($from !== null) {
                $due[] = ['label' => $label, 'section' => $section, 'dueOn' => $from->addDays($days)->format('Y-m-d'), 'doneOn' => $iso($done)];
            }
        };

        $add('Bids remain valid until', 'Sec. 57.1', $opened, (int) ($rules['bid_validity_days'] ?? 120), null);
        $add('Post-qualification completed', 'Sec. 63.8', $ranked, (int) ($rules['postqual_days'] ?? 12), $recommended);
        $add('Other bidders notified of the recommendation', 'Sec. 66.1', $recommended, (int) ($rules['notify_bidders_days'] ?? 3), null);
        $add('HoPE acts on the recommendation', 'Sec. 66.2', $recommended, (int) ($rules['hope_action_days'] ?? 10), $awarded);
        $add('Contract signed and performance security posted', 'Sec. 66.5', $noaReceived, (int) ($rules['contract_signing_days'] ?? 10), $signed);
        $add('Award made', 'Sec. 67.1', $opened, (int) ($rules['opening_to_award_days'] ?? 60), $awarded);

        return $due;
    }

    /** Whether the IRR calendar checks block posting ("enforce") or are only shown ("warn", local and testing only). */
    public function irrDeadlinesEnforced(): bool
    {
        return config('bidding.irr_deadlines') !== 'warn' || ! app()->environment(['local', 'testing']);
    }

    /**
     * The Calendar of Activities against the IRR, once `procurement.calendar_periods` is loaded:
     * the posting period (Sec. 50.3), the pre-bid conference (Sec. 51.1, 51.2), the maximum period from
     * the last day of posting to the deadline (Sec. 54.5), and a deadline or opening on a working day
     * (Sec. 67.3). Dates are counted in calendar days, in Manila time.
     *
     * @return list<string>
     */
    public function irrCalendarChecks(ProcurementActivity $activity): array
    {
        $policy = $this->policies->activeVersion('procurement.calendar_periods');
        $deadline = $this->eventAt($activity, 'deadline');

        if ($policy === null || $deadline === null) {
            return [];
        }

        $rules = $this->policies->rules($policy);
        $zone = 'Asia/Manila';
        $deadlineDay = $deadline->setTimezone($zone)->startOfDay();
        $abc = ProcurementRecords::money($activity->abc);
        $mode = (string) $activity->mode_code;
        $kind = ProcurementRecords::kindOf($activity->category);
        $problems = [];

        $posted = ProcurementPosting::query()->where('procurement_activity_id', $activity->id)->orderBy('posted_on')->value('posted_on')
            ?? $this->eventAt($activity, 'posting')?->setTimezone($zone)->format('Y-m-d')
            ?? CarbonImmutable::instance($this->clock->now())->setTimezone($zone)->format('Y-m-d');
        $postedDay = CarbonImmutable::parse((string) $posted, $zone)->startOfDay();

        // Sec. 50.3.1 (Competitive Bidding, 7 days) and 50.3.2 (3 days: Limited Source Bidding, Small Value Procurement above 200,000).
        $postingDays = match (true) {
            $mode === 'competitive_bidding' => (int) ($rules['posting_days_competitive'] ?? 7),
            $mode === 'limited_source_bidding' => (int) ($rules['posting_days_short'] ?? 3),
            $mode === 'small_value_procurement' && bccomp($abc, (string) ($rules['svp_posting_above'] ?? '200000'), 2) > 0 => (int) ($rules['posting_days_short'] ?? 3),
            default => 0,
        };

        if ($postingDays > 0 && $postedDay->diffInDays($deadlineDay, false) < $postingDays) {
            $problems[] = sprintf('The opportunity must be posted at least %d calendar days before the bid deadline (IRR Sec. 50.3).', $postingDays);
        }

        // Sec. 54.5: maximum period from the last day of posting to the deadline.
        $maximum = match ($kind) {
            'infrastructure' => bccomp($abc, '50000000', 2) > 0 ? (int) ($rules['max_bid_days_infrastructure_above_50m'] ?? 65) : (int) ($rules['max_bid_days_infrastructure'] ?? 50),
            'consulting' => (int) ($rules['max_bid_days_consulting'] ?? 75),
            default => (int) ($rules['max_bid_days_goods'] ?? 45),
        };

        if ($postingDays > 0 && $postedDay->addDays($postingDays)->diffInDays($deadlineDay, false) > $maximum) {
            $problems[] = sprintf('The bid deadline is more than %d calendar days after the last day of posting (IRR Sec. 54.5).', $maximum);
        }

        // Sec. 51.1 and 51.2: a pre-bid conference for an ABC of 3,000,000 or more, at least 12 days before the deadline and at least 7 days after posting.
        if ($mode === 'competitive_bidding' && bccomp($abc, (string) ($rules['prebid_from_abc'] ?? '3000000'), 2) >= 0) {
            $prebid = $this->eventAt($activity, 'prebid')?->setTimezone($zone)->startOfDay();

            if ($prebid === null) {
                $problems[] = 'An ABC of 3,000,000 or more needs a pre-bid conference in the Calendar of Activities (IRR Sec. 51.1).';
            } else {
                if ($prebid->diffInDays($deadlineDay, false) < (int) ($rules['prebid_days_before_deadline'] ?? 12)) {
                    $problems[] = 'The pre-bid conference must be at least 12 calendar days before the bid deadline (IRR Sec. 51.2).';
                }

                if ($postedDay->diffInDays($prebid, false) < (int) ($rules['prebid_days_after_posting'] ?? 7)) {
                    $problems[] = 'The pre-bid conference must be at least 7 calendar days after posting (IRR Sec. 51.2).';
                }
            }
        }

        // Sec. 67.3: a deadline on a non-working day moves to the next working day; the calendar must name a working day.
        foreach (['deadline' => 'bid deadline', 'opening' => 'bid opening'] as $type => $label) {
            $at = $this->eventAt($activity, $type);

            if ($at !== null && ! $this->workingDays->isWorkingDay('brhmc.default', $at->setTimezone($zone))) {
                $problems[] = sprintf('The %s falls on a non-working day; move it to the next working day (IRR Sec. 67.3).', $label);
            }
        }

        return $problems;
    }

    /* ---------------------------------------------------- Postings */

    public function recordPosting(ProcurementActivity $activity, string $channel, ?string $reference, string $postedOn, ?string $note, User $actor, ?string $requestId): ProcurementPosting
    {
        $this->authorization->authorize($actor, 'procurement.posting.publish', $activity->office_id, 'procurement');
        $this->assertState($activity, ['preparation', 'posted', 'receiving']);

        if (! in_array($channel, self::CHANNELS, true)) {
            throw new BusinessValidationException('POSTING_CHANNEL_UNKNOWN', 'Unknown posting channel.', ['channel' => self::CHANNELS]);
        }

        if ($channel === 'philgeps' && trim((string) $reference) === '') {
            throw new BusinessValidationException('POSTING_REFERENCE_REQUIRED', 'Give the PhilGEPS reference number shown after posting there.', ['reference' => ['BPMS records the posting; it does not post to PhilGEPS itself.']]);
        }

        return DB::transaction(function () use ($activity, $channel, $reference, $postedOn, $note, $actor, $requestId): ProcurementPosting {
            $posting = ProcurementPosting::query()->create([
                'id' => Ulid::generate()->toString(), 'procurement_activity_id' => $activity->id, 'channel' => $channel, 'reference' => $reference,
                'posted_on' => $postedOn, 'note' => $note, 'recorded_by' => $actor->id, 'recorded_at' => $this->clock->now(),
            ]);
            $this->records->audit($actor, 'procurement.posting.recorded', 'procurement_activity', $activity->id, $activity->office_id, null, ['channel' => $channel, 'reference' => $reference, 'posted_on' => $postedOn, 'transmitted_by_bpms' => false], $note, $requestId);

            return $posting;
        });
    }

    /* ------------------------------------------- Bid bulletins (FR-PRC-014) */

    public function issueBulletin(ProcurementActivity $activity, string $subject, string $content, bool $material, ?string $newDeadline, ?string $newOpening, ?string $reason, User $actor, ?string $requestId): BidBulletin
    {
        $this->authorization->authorize($actor, 'procurement.bulletin.issue', $activity->office_id, 'procurement');
        $this->assertState($activity, ['posted', 'receiving']);

        if ($material) {
            $this->authorization->authorize($actor, 'procurement.bulletin.extend_deadline', $activity->office_id, 'procurement');

            if ($newDeadline === null || trim((string) $reason) === '') {
                throw new BusinessValidationException('BULLETIN_DEADLINE_REQUIRED', 'A material amendment records the new deadline and the reason.', ['new_deadline' => ['Give the new deadline.'], 'reason' => ['Give the reason.']]);
            }
        }

        $this->assertBulletinInTime($activity, $material ? $newDeadline : null);

        return DB::transaction(function () use ($activity, $subject, $content, $material, $newDeadline, $newOpening, $reason, $actor, $requestId): BidBulletin {
            ProcurementActivity::query()->whereKey($activity->id)->lockForUpdate()->firstOrFail();
            $sequence = (int) BidBulletin::query()->where('procurement_activity_id', $activity->id)->max('sequence') + 1;
            $previousDeadline = $this->eventAt($activity, 'deadline');

            if ($material && $previousDeadline !== null && CarbonImmutable::parse((string) $newDeadline)->utc()->lessThanOrEqualTo($previousDeadline)) {
                throw new BusinessValidationException('BULLETIN_DEADLINE_NOT_LATER', 'A material amendment moves the deadline later.', ['new_deadline' => ['Choose a later deadline.']]);
            }

            $bulletin = BidBulletin::query()->create([
                'id' => Ulid::generate()->toString(),
                'procurement_activity_id' => $activity->id,
                'sequence' => $sequence,
                'business_number' => sprintf('%s-BB-%02d', $activity->business_number, $sequence),
                'subject' => $subject,
                'content' => $content,
                'material' => $material,
                'previous_deadline' => $material ? $previousDeadline : null,
                'new_deadline' => $material ? CarbonImmutable::parse((string) $newDeadline)->utc() : null,
                'deadline_reason' => $material ? $reason : null,
                'issued_by' => $actor->id,
                'issued_at' => $this->clock->now(),
            ]);

            if ($material) {
                foreach (['deadline' => $newDeadline, 'opening' => $newOpening] as $type => $at) {
                    $event = ProcurementCalendarEvent::query()->where('procurement_activity_id', $activity->id)->where('type', $type)->where('status', '!=', 'cancelled')->orderBy('created_at')->first();

                    if ($event !== null && $at !== null) {
                        $this->moveEvent($event, $at, 'Bid Bulletin '.$bulletin->business_number.': '.$reason, $actor, $requestId, $bulletin->id);
                    }
                }
            }

            $this->records->audit($actor, 'procurement.bulletin.issued', 'procurement_activity', $activity->id, $activity->office_id, null, ['bulletin' => $bulletin->business_number, 'material' => $material, 'new_deadline' => $newDeadline], $reason, $requestId);
            \App\Application\Supplier\SupplierPortalService::notifyParticipants($activity->id, 'bid_bulletin', 'Bid Bulletin '.$bulletin->business_number, $subject.($material ? ' The deadline moved to '.$newDeadline.'.' : ''));

            return $bulletin;
        });
    }

    /* ------------------------------------------------- Clarifications */

    public function recordClarification(ProcurementActivity $activity, string $question, string $askedByName, ?int $supplierId, string $channel, User $actor, ?string $requestId): ProcurementClarification
    {
        $this->authorization->authorize($actor, 'procurement.clarification.respond', $activity->office_id, 'procurement');
        $this->assertState($activity, ['posted', 'receiving']);

        return DB::transaction(function () use ($activity, $question, $askedByName, $supplierId, $channel, $actor, $requestId): ProcurementClarification {
            $row = ProcurementClarification::query()->create([
                'id' => Ulid::generate()->toString(), 'procurement_activity_id' => $activity->id, 'question' => $question, 'asked_by_name' => $askedByName,
                'supplier_id' => $supplierId, 'channel' => $channel, 'asked_at' => $this->clock->now(), 'recorded_by' => $actor->id,
            ]);
            $this->records->audit($actor, 'procurement.clarification.recorded', 'procurement_activity', $activity->id, $activity->office_id, null, ['clarification_id' => $row->id, 'channel' => $channel], null, $requestId);

            return $row;
        });
    }

    public function answerClarification(ProcurementClarification $clarification, string $answer, ?string $bulletinId, User $actor, ?string $requestId): ProcurementClarification
    {
        $activity = ProcurementActivity::query()->with('workflowInstance')->findOrFail($clarification->procurement_activity_id);
        $this->authorization->authorize($actor, 'procurement.clarification.respond', $activity->office_id, 'procurement');

        if ($clarification->answered_at !== null) {
            throw new BusinessValidationException('CLARIFICATION_ANSWERED', 'This clarification was already answered. Issue a bid bulletin to change the answer.', ['answer' => ['Already answered.']]);
        }

        return DB::transaction(function () use ($clarification, $answer, $bulletinId, $actor, $requestId, $activity): ProcurementClarification {
            $locked = ProcurementClarification::query()->whereKey($clarification->id)->lockForUpdate()->firstOrFail();
            $locked->fill(['answer' => $answer, 'answered_by' => $actor->id, 'answered_at' => $this->clock->now(), 'bid_bulletin_id' => $bulletinId])->save();
            $this->records->audit($actor, 'procurement.clarification.answered', 'procurement_activity', $activity->id, $activity->office_id, null, ['clarification_id' => $locked->id, 'bid_bulletin_id' => $bulletinId], null, $requestId);

            return $locked;
        });
    }

    public function attachDocument(ProcurementActivity $activity, string $kind, \Illuminate\Http\UploadedFile $file, User $actor, ?string $requestId): void
    {
        $this->authorization->authorize($actor, 'procurement.activity.view', $activity->office_id, 'procurement');
        app(\App\Application\Planning\PlanningAttachmentService::class)->attachToRecord('procurement_activity', $activity->id, $kind, null, (int) $activity->office_id, $file, $actor, $requestId);
    }

    /* ------------------------------------------- Suspension */

    /**
     * Halts every forward step (gate procurement.activity.not_suspended) while
     * the activity keeps its stage, so resuming returns it exactly where it was.
     * Cancellation stays possible. Suspension and resumption are kept as events.
     */
    public function suspend(ProcurementActivity $activity, string $reason, User $actor, ?string $requestId): ProcurementActivity
    {
        return $this->setSuspension($activity, true, $reason, $actor, $requestId);
    }

    public function resume(ProcurementActivity $activity, string $reason, User $actor, ?string $requestId): ProcurementActivity
    {
        return $this->setSuspension($activity, false, $reason, $actor, $requestId);
    }

    private function setSuspension(ProcurementActivity $activity, bool $suspend, string $reason, User $actor, ?string $requestId): ProcurementActivity
    {
        $this->authorization->authorize($actor, $suspend ? 'procurement.activity.suspend' : 'procurement.activity.resume', $activity->office_id, 'procurement');

        if (trim($reason) === '') {
            throw new BusinessValidationException('REASON_REQUIRED', 'A reason is required for this action.', ['reason' => ['Give the reason.']]);
        }

        if ($suspend && in_array($activity->workflowInstance()->value('current_state'), ['closed', 'cancelled', 'failed'], true)) {
            throw new BusinessValidationException('ACTIVITY_STATE_INVALID', 'A finished activity cannot be suspended.', ['activity' => ['It has ended.']]);
        }

        return DB::transaction(function () use ($activity, $suspend, $reason, $actor, $requestId): ProcurementActivity {
            $locked = ProcurementActivity::query()->whereKey($activity->id)->lockForUpdate()->firstOrFail();

            if ($suspend === ($locked->suspended_at !== null)) {
                throw new BusinessValidationException('SUSPENSION_UNCHANGED', $suspend ? 'The activity is already suspended.' : 'The activity is not suspended.', ['activity' => ['Nothing to change.']]);
            }

            $locked->fill($suspend ? ['suspended_at' => $this->clock->now(), 'suspended_by' => $actor->id, 'suspend_reason' => $reason] : ['suspended_at' => null, 'suspended_by' => null, 'suspend_reason' => null]);
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();
            ProcurementSuspension::query()->create(['procurement_activity_id' => $locked->id, 'action' => $suspend ? 'suspend' : 'resume', 'reason' => $reason, 'actor_id' => $actor->id, 'occurred_at' => $this->clock->now()]);
            $this->records->audit($actor, 'procurement.activity.'.($suspend ? 'suspended' : 'resumed'), 'procurement_activity', $locked->id, $locked->office_id, null, ['suspended' => $suspend], $reason, $requestId);

            return $locked;
        });
    }

    /* ------------------------------------------------------- Reads */

    public function find(string $id): ProcurementActivity
    {
        return ProcurementActivity::query()->with(['workflowInstance.definition'])->findOrFail($id);
    }

    public function view(ProcurementActivity $activity, User $actor): void
    {
        $this->authorization->authorize($actor, 'procurement.activity.view', $activity->office_id, 'procurement');
    }

    /** @param  list<string>  $states */
    public function assertState(ProcurementActivity $activity, array $states): void
    {
        $state = $activity->workflowInstance()->value('current_state');

        if (! in_array($state, $states, true)) {
            throw new BusinessValidationException('ACTIVITY_STATE_INVALID', 'This cannot be done while the activity is '.str_replace('_', ' ', (string) $state).'.', ['activity' => ['Not allowed in the current stage.']]);
        }
    }

    public function isBeforeOpening(ProcurementActivity $activity): bool
    {
        return in_array($activity->workflowInstance()->value('current_state'), self::PRE_OPENING, true);
    }

    private function assertEventType(string $type): void
    {
        if (! in_array($type, self::EVENT_TYPES, true)) {
            throw new BusinessValidationException('CALENDAR_EVENT_TYPE_UNKNOWN', 'Unknown calendar event type.', ['type' => self::EVENT_TYPES]);
        }
    }
}
