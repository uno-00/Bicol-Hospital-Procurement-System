<?php

declare(strict_types=1);

namespace App\Application\Supplier;

use App\Application\Procurement\ProcurementActivityService;
use App\Application\Procurement\ProcurementRecords;
use App\Models\Award;
use App\Models\BidBulletin;
use App\Models\BidSubmission;
use App\Models\ProcurementActivity;
use App\Models\ProcurementClarification;
use App\Models\Supplier;
use App\Models\SupplierAccount;
use App\Models\SupplierNotice;
use App\Models\SupplierParticipation;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Exceptions\NotFoundApiException;
use App\Support\Clock;
use App\Support\Ulid;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Phase 4 (FR-SUP-001, FR-SUP-007). The public opportunity listing shows only
 * what a bidder may see: no internal notes, no bids, no supplier names. A
 * supplier joins an opportunity before it can bid; joining checks eligibility
 * and the deadline. Suppliers ask clarifications through the portal and see
 * every answer without the asker's name. Notices tell a supplier what
 * happened to its registration, documents and bids.
 */
final class SupplierPortalService
{
    /** Stages a member of the public may see. */
    public const PUBLIC_STAGES = ['posted', 'receiving', 'opened', 'evaluating', 'post_qualifying', 'recommended', 'hope_approved', 'noa_issued', 'contracted', 'ntp_issued', 'closed', 'failed', 'cancelled'];

    public function __construct(
        private readonly ProcurementActivityService $activities,
        private readonly SupplierService $suppliers,
        private readonly ProcurementRecords $records,
        private readonly Clock $clock,
    ) {}

    /** @return list<array<string, mixed>> */
    public function publicOpportunities(bool $openOnly): array
    {
        $states = $openOnly ? ['posted', 'receiving'] : self::PUBLIC_STAGES;

        return ProcurementActivity::query()
            ->whereHas('workflowInstance', static fn ($q) => $q->whereIn('current_state', $states))
            ->orderByDesc('created_at')->get()
            ->map(fn (ProcurementActivity $a): array => $this->publicView($a, false))->all();
    }

    /** @return array<string, mixed> */
    public function publicOpportunity(string $id): array
    {
        $activity = ProcurementActivity::query()->find($id);

        if ($activity === null || ! in_array($activity->workflowInstance()->value('current_state'), self::PUBLIC_STAGES, true)) {
            throw new NotFoundApiException('NOT_FOUND', 'Opportunity not found.');
        }

        return $this->publicView($activity, true);
    }

    public function join(ProcurementActivity $activity, SupplierAccount $account, ?string $requestId): SupplierParticipation
    {
        $supplier = Supplier::query()->findOrFail($account->supplier_id);
        $problems = $this->suppliers->biddingProblems($supplier);

        if ($problems !== []) {
            throw new BusinessValidationException('SUPPLIER_NOT_ELIGIBLE_TO_BID', 'This supplier cannot join yet.', ['supplier' => $problems]);
        }

        if (! in_array($activity->workflowInstance()->value('current_state'), ['posted', 'receiving'], true)) {
            throw new BusinessValidationException('OPPORTUNITY_CLOSED', 'This opportunity is not open for participation.', ['activity' => ['Not open.']]);
        }

        $deadline = $this->activities->eventAt($activity, 'deadline');

        if ($deadline !== null && CarbonImmutable::instance($this->clock->now())->greaterThanOrEqualTo($deadline)) {
            throw new BusinessValidationException('BID_LATE', 'The submission deadline has passed.', ['activity' => ['Too late to join.']]);
        }

        return DB::transaction(function () use ($activity, $account, $supplier, $requestId): SupplierParticipation {
            $existing = SupplierParticipation::query()->where('supplier_id', $supplier->id)->where('procurement_activity_id', $activity->id)->first();

            if ($existing !== null) {
                return $existing;
            }

            $row = SupplierParticipation::query()->create(['supplier_id' => $supplier->id, 'procurement_activity_id' => $activity->id, 'joined_by_account' => $account->id, 'joined_at' => $this->clock->now()]);
            $this->records->audit($account, 'supplier.participation.joined', 'procurement_activity', $activity->id, null, null, ['supplier_id' => $supplier->id], null, $requestId);

            return $row;
        });
    }

    public function hasJoined(int $supplierId, string $activityId): bool
    {
        return SupplierParticipation::query()->where('supplier_id', $supplierId)->where('procurement_activity_id', $activityId)->exists();
    }

    /** @return list<array<string, mixed>> the supplier's opportunities with where each stands for it */
    public function participations(SupplierAccount $account): array
    {
        return SupplierParticipation::query()->where('supplier_id', $account->supplier_id)->orderByDesc('joined_at')->get()
            ->map(function (SupplierParticipation $p): array {
                $activity = ProcurementActivity::query()->findOrFail($p->procurement_activity_id);
                $bid = BidSubmission::query()->where('procurement_activity_id', $activity->id)->where('supplier_id', $p->supplier_id)->latest('submitted_at')->first();
                $award = Award::query()->where('procurement_activity_id', $activity->id)->where('status', 'noa_issued')->first();

                $status = match (true) {
                    $award !== null && (int) $award->supplier_id === (int) $p->supplier_id => 'awarded',
                    $award !== null => 'not_awarded',
                    $bid === null => 'joined',
                    $bid->status === 'withdrawn' => 'withdrawn',
                    $bid->opened_at !== null => 'opened',
                    default => 'submitted',
                };

                // The supplier's own questions on this opportunity, with any answer.
                $questions = ProcurementClarification::query()->where('procurement_activity_id', $activity->id)->where('supplier_id', $p->supplier_id)->orderBy('asked_at')->get()
                    ->map(static fn (ProcurementClarification $c): array => ['id' => $c->id, 'question' => $c->question, 'asked_at' => $c->asked_at?->toIso8601String(), 'answer' => $c->answer, 'answered_at' => $c->answered_at?->toIso8601String()])->all();

                return ['activity_id' => $activity->id, 'reference' => $activity->business_number, 'title' => $activity->title, 'joined_at' => $p->joined_at?->toIso8601String(), 'status' => $status, 'receipt_number' => $bid?->receipt_number, 'clarifications' => $questions];
            })->all();
    }

    public function askClarification(ProcurementActivity $activity, SupplierAccount $account, string $question, ?string $requestId): ProcurementClarification
    {
        if (! $this->hasJoined((int) $account->supplier_id, $activity->id)) {
            throw new BusinessValidationException('NOT_PARTICIPATING', 'Join the opportunity before asking a question.', ['activity' => ['Join first.']]);
        }

        if (! in_array($activity->workflowInstance()->value('current_state'), ['posted', 'receiving'], true)) {
            throw new BusinessValidationException('OPPORTUNITY_CLOSED', 'Questions are accepted only while the opportunity is open.', ['activity' => ['Not open.']]);
        }

        return DB::transaction(function () use ($activity, $account, $question, $requestId): ProcurementClarification {
            $supplier = Supplier::query()->findOrFail($account->supplier_id);
            $row = ProcurementClarification::query()->create([
                'id' => Ulid::generate()->toString(), 'procurement_activity_id' => $activity->id, 'question' => $question,
                'asked_by_name' => $supplier->legal_name, 'supplier_id' => $supplier->id, 'channel' => 'portal', 'asked_at' => $this->clock->now(),
            ]);
            $this->records->audit($account, 'procurement.clarification.asked', 'procurement_activity', $activity->id, null, null, ['clarification_id' => $row->id], null, $requestId);

            return $row;
        });
    }

    /* --------------------------------------------------- Notices */

    public static function notify(int $supplierId, string $kind, string $title, string $body, ?string $entityType = null, ?string $entityId = null): void
    {
        SupplierNotice::query()->create([
            'id' => Ulid::generate()->toString(), 'supplier_id' => $supplierId, 'kind' => $kind, 'title' => $title, 'body' => $body,
            'entity_type' => $entityType, 'entity_id' => $entityId,
        ]);
    }

    /** Tells every participant of an activity. */
    public static function notifyParticipants(string $activityId, string $kind, string $title, string $body): void
    {
        foreach (SupplierParticipation::query()->where('procurement_activity_id', $activityId)->pluck('supplier_id') as $supplierId) {
            self::notify((int) $supplierId, $kind, $title, $body, 'procurement_activity', $activityId);
        }
    }

    /** @return list<array<string, mixed>> */
    public function notices(SupplierAccount $account): array
    {
        return SupplierNotice::query()->where('supplier_id', $account->supplier_id)->orderByDesc('created_at')->get()
            ->map(static fn (SupplierNotice $n): array => ['id' => $n->id, 'kind' => $n->kind, 'title' => $n->title, 'body' => $n->body, 'entity_type' => $n->entity_type, 'entity_id' => $n->entity_id, 'read_at' => $n->read_at?->toIso8601String(), 'created_at' => $n->created_at?->toIso8601String()])->all();
    }

    public function markRead(string $noticeId, SupplierAccount $account): void
    {
        $notice = SupplierNotice::query()->whereKey($noticeId)->where('supplier_id', $account->supplier_id)->first();

        if ($notice === null) {
            throw new NotFoundApiException('NOT_FOUND', 'Notice not found.');
        }

        if ($notice->read_at === null) {
            $notice->read_at = $this->clock->now();
            $notice->save();
        }
    }

    /** @return array<string, mixed> */
    private function publicView(ProcurementActivity $activity, bool $detail): array
    {
        $view = [
            'id' => $activity->id,
            'reference' => $activity->business_number,
            'title' => $activity->title,
            'category' => $activity->category,
            'abc' => (string) $activity->abc,
            'mode' => $activity->mode_label,
            'status' => $activity->workflowInstance()->value('current_state'),
            'bid_deadline' => $this->activities->eventAt($activity, 'deadline')?->toIso8601String(),
            'opening_at' => $this->activities->eventAt($activity, 'opening')?->toIso8601String(),
            'delivery_period' => $activity->delivery_period,
            'posted_at' => ($posted = $activity->postings()->min('recorded_at')) === null ? null : CarbonImmutable::parse($posted)->toIso8601String(),
            'philgeps_reference' => $activity->postings()->where('channel', 'philgeps')->value('reference'),
        ];

        if (! $detail) {
            return $view;
        }

        return [
            ...$view,
            'description' => $activity->description,
            'bulletins' => BidBulletin::query()->where('procurement_activity_id', $activity->id)->orderBy('sequence')->get()
                ->map(static fn (BidBulletin $b): array => ['number' => $b->business_number, 'subject' => $b->subject, 'content' => $b->content, 'material' => (bool) $b->material, 'new_deadline' => $b->new_deadline?->toIso8601String(), 'issued_at' => $b->issued_at?->toIso8601String()])->all(),
            // Answers are shared with everyone; who asked is never shown.
            'clarifications' => ProcurementClarification::query()->where('procurement_activity_id', $activity->id)->whereNotNull('answered_at')->orderBy('asked_at')->get()
                ->map(static fn (ProcurementClarification $c): array => ['question' => $c->question, 'answer' => $c->answer, 'answered_at' => $c->answered_at?->toIso8601String()])->all(),
        ];
    }
}
