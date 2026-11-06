<?php

declare(strict_types=1);

namespace App\Application\Procurement;

use App\Application\Bidding\EvaluationService;
use App\Application\Budget\ProcurementLedger;
use App\Application\Budget\WorkspaceFormatting;
use App\Application\Identity\OfficeScopeChecker;
use App\Application\Identity\PermissionResolver;
use App\Models\Award;
use App\Models\BacCommittee;
use App\Models\BidAbstract;
use App\Models\BidOpening;
use App\Models\BidOpeningRecord;
use App\Models\BidProtest;
use App\Models\BidSubmission;
use App\Models\Caf;
use App\Models\Contract;
use App\Models\ContractSignature;
use App\Models\FundLedgerEntry;
use App\Models\MycaRequest;
use App\Models\PostQualification;
use App\Models\ProcurementActivity;
use App\Models\ProcurementAssignment;
use App\Models\ProcurementCalendarEvent;
use App\Models\PurchaseRequest;
use App\Models\Supplier;
use App\Models\User;

/**
 * Read model for the Phase 2.5 and Phase 3 screens, shaped like the records
 * they render: offices by code, people by email, history from the audit
 * trail. CAFs and the procurement ledger are served by the budget workspace.
 * Every collection is filtered by permission and office scope. Bid
 * amounts appear only for opened bids; sealed bids show metadata only.
 */
final class ProcurementWorkspaceQuery
{
    public function __construct(
        private readonly PermissionResolver $permissions,
        private readonly OfficeScopeChecker $scope,
        private readonly WorkspaceFormatting $format,
        private readonly ProcurementActivityService $activities,
        private readonly EvaluationService $evaluations,
        private readonly PurchaseRequestService $prs,
    ) {}

    /** @return array<string, mixed> */
    public function for(User $actor): array
    {
        $can = fn (string $permission): bool => $this->permissions->hasPermission($actor, $permission);
        $inScope = fn (?int $officeId): bool => $this->scope->allows($actor, $officeId);
        $visible = fn (): \Illuminate\Support\Collection => ProcurementActivity::query()->with('workflowInstance')->orderBy('business_number')->get()->filter(fn (ProcurementActivity $a): bool => $inScope((int) $a->office_id) || ProcurementAssignment::query()->where('procurement_activity_id', $a->id)->where('user_id', $actor->id)->whereNull('released_at')->exists())->values();
        $activities = $can('procurement.activity.view') ? $visible() : collect();
        $activityIds = $activities->pluck('id')->all();
        // Accounting and inspection see contracts without seeing the bidding behind them,
        // so the contract list follows contract.record.view and the same scope or assignment.
        $contractActivityIds = $can('procurement.activity.view') ? $activityIds : ($can('contract.record.view') ? $visible()->pluck('id')->all() : []);
        $seesBids = $can('bidding.submission.view_metadata') || $can('bidding.evaluation.view');

        return [
            'collections' => [
                'purchaseRequests' => $can('procurement.pr.view') ? $this->purchaseRequests($inScope) : [],
                'procurementActivities' => $activities->map(fn (ProcurementActivity $a): array => $this->activity($a))->all(),
                'bidSubmissions' => $seesBids ? $this->submissions($activityIds) : [],
                'bidOpenings' => $seesBids ? $this->openings($activities) : [],
                'bidEvaluations' => $can('bidding.evaluation.view') ? $this->evaluationRows($activities) : [],
                'postQualifications' => $can('bidding.evaluation.view') ? $this->postQualifications($activityIds) : [],
                'bidProtests' => $can('procurement.activity.view') ? $this->protests($activityIds) : [],
                // Whoever prepares contracts sees the awards whose Notice of Award was issued, which the contract is created from.
                'awards' => $can('award.decision.view') ? $this->awards($activityIds) : ($can('contract.record.create') ? array_values(array_filter($this->awards($activityIds), static fn (array $award): bool => $award['status'] === 'noa_issued')) : []),
                'contracts' => $can('contract.record.view') ? $this->contracts($contractActivityIds) : [],
                'suppliers' => $can('supplier.record.view') ? $this->suppliers($can('supplier.document.view'), $can('supplier.beneficial_ownership.view')) : [],
                'supplierParticipations' => $can('supplier.participation.view') ? $this->participations($activityIds) : [],
                // Legal reference data (questions A9): empty until BRHMC loads the required-document list.
                'supplierRequirements' => array_map(static fn ($item): array => ['code' => $item->code, 'label' => $item->label], app(\App\Application\Policy\ReferenceListResolver::class)->effectiveItems(\App\Application\Supplier\SupplierService::REQUIRED_DOCUMENTS_LIST, now())),
                'bacCommittees' => $can('bac.committee.view') ? $this->committees() : [],
                'twgAssignments' => $can('bac.activity.view') ? $this->assignments($activityIds) : [],
                'mycaRequests' => $can('myca.request.view') ? $this->myca($inScope) : [],
                // Records tied to a procurement follow that procurement's visibility; general
                // BAC records are for those who see the committee itself.
                'bacMeetings' => $can('bac.activity.view') ? $this->meetings($activityIds, $can('bac.committee.view')) : [],
                'bacResolutions' => $can('bac.activity.view') ? $this->resolutions($activityIds, $can('bac.committee.view')) : [],
                // Legal reference data (open item 12): empty until BRHMC loads the modes with their basis.
                'procurementModes' => array_map(static fn ($item): array => ['id' => $item->code, 'code' => $item->code, 'label' => $item->label], app(\App\Application\Policy\ReferenceListResolver::class)->effectiveItems(ProcurementActivityService::MODES_LIST, now())),
            ],
        ];
    }

    /** @return list<array<string, mixed>> */
    private function purchaseRequests(callable $inScope): array
    {
        return PurchaseRequest::query()->with(['lines', 'workflowInstance'])->orderBy('business_number')->get()
            ->filter(fn (PurchaseRequest $pr): bool => $inScope((int) $pr->office_id))
            ->map(function (PurchaseRequest $pr): array {
                $caf = Caf::query()->where('purchase_request_id', $pr->id)->whereIn('status', ['prepared', 'issued'])->latest('created_at')->first();
                $history = $this->format->history('purchase_request', $pr->id);
                $find = static fn (string $to) => collect($history)->firstWhere('toStatus', $to);

                return [
                    'id' => $pr->id,
                    'officeId' => $this->format->officeCode($pr->office_id),
                    'divisionId' => $this->format->officeCode($pr->division_id),
                    'status' => $pr->workflowInstance->current_state,
                    'workflowRecordVersion' => (int) $pr->workflowInstance->record_version,
                    'recordVersion' => (int) $pr->record_version,
                    'number' => $pr->business_number,
                    'title' => $pr->title,
                    'fiscalYear' => (int) $pr->fiscal_year,
                    'category' => $pr->category,
                    'purpose' => $pr->purpose,
                    'ppmpItemId' => $pr->final_ppmp_item_id,
                    'ppmpItemRef' => $this->planLineRef($pr->final_ppmp_item_id),
                    'appItemRef' => $this->appLineRef($pr->final_ppmp_item_id),
                    'appItemId' => \App\Models\FinalAppItem::query()->where('final_ppmp_item_id', $pr->final_ppmp_item_id)->latest('created_at')->value('id'),
                    'fundSource' => \App\Models\Fund::query()->whereKey($pr->fund_id)->value('title') ?? '',
                    'ppmpAvailable' => $this->prs->lineRemaining(\App\Models\FinalPpmpItem::query()->findOrFail($pr->final_ppmp_item_id), $pr->id),
                    'finalPpmpId' => $pr->final_ppmp_id,
                    'proposalId' => $proposalId = $pr->project_proposal_id ?? \App\Models\FinalPpmpItem::query()->whereKey($pr->final_ppmp_item_id)->value('project_proposal_id'),
                    'proposalNo' => $proposalId === null ? null : \App\Models\ProjectProposal::query()->whereKey($proposalId)->value('business_number'),
                    'fundId' => $pr->fund_id,
                    'requestedById' => $this->format->email($pr->created_by),
                    'requestedByName' => $this->format->name($pr->created_by),
                    'lineItems' => $pr->lines->sortBy('line_number')->map(static fn ($l): array => ['id' => $l->id, 'description' => $l->description, 'specification' => $l->specification, 'unit' => $l->unit, 'quantity' => (float) $l->quantity, 'unitCost' => (string) $l->unit_cost, 'amount' => (string) $l->amount])->values()->all(),
                    'total' => (string) $pr->total,
                    'marketStudy' => $pr->market_study,
                    'tor' => $pr->tor,
                    'mycaId' => $pr->myca_request_id,
                    'documents' => $this->format->documents('purchase_request', $pr->id),
                    'submittedAt' => $find('submitted')['at'] ?? null,
                    'endorsedAt' => $find('endorsed')['at'] ?? null,
                    'approvedAt' => $find('approved')['at'] ?? null,
                    'cafId' => $caf?->id,
                    'cafNo' => $caf?->business_number,
                    'cafIssuedAt' => $this->format->iso($caf?->issued_at),
                    'activityId' => ProcurementActivity::query()->where('purchase_request_id', $pr->id)->value('id'),
                    'history' => $history,
                    'createdAt' => $this->format->iso($pr->created_at),
                    'updatedAt' => $this->format->iso($pr->updated_at),
                ];
            })->values()->all();
    }

    /** @return list<array<string, mixed>> */
    public function cafs(callable $inScope): array
    {
        return Caf::query()->orderBy('created_at')->get()
            ->filter(fn (Caf $caf): bool => $inScope((int) $caf->office_id))
            ->map(function (Caf $caf): array {
                $pr = PurchaseRequest::query()->find($caf->purchase_request_id);

                return [
                    'id' => $caf->id,
                    'status' => $caf->status,
                    'officeId' => $this->format->officeCode($caf->office_id),
                    'divisionId' => $this->format->officeCode($caf->division_id),
                    'number' => $caf->business_number,
                    'title' => $pr?->title,
                    'fiscalYear' => (int) $caf->fiscal_year,
                    'prId' => $caf->purchase_request_id,
                    'prNo' => $pr?->business_number,
                    'ppmpItemId' => $pr?->final_ppmp_item_id,
                    'fundId' => $caf->fund_id,
                    'objectOfExpenditure' => $caf->object_of_expenditure,
                    'amount' => (string) $caf->amount,
                    'amountLocked' => $caf->issued_at !== null,
                    'purpose' => $caf->purpose,
                    'requestedByName' => $this->format->name($pr?->created_by),
                    'preparedById' => $this->format->email($caf->prepared_by),
                    'preparedByName' => $this->format->name($caf->prepared_by),
                    'preparedAt' => $this->format->iso($caf->prepared_at),
                    'issuedById' => $this->format->email($caf->issued_by),
                    'issuedAt' => $this->format->iso($caf->issued_at),
                    'contentHash' => $caf->content_hash,
                    'supersedesId' => $caf->supersedes_id,
                    'supersededById' => Caf::query()->where('supersedes_id', $caf->id)->value('id'),
                    'supersessionReason' => $caf->supersession_reason,
                    'commitmentReleasedAt' => $this->format->iso($caf->released_at),
                    'recordVersion' => (int) $caf->record_version,
                    'documents' => [],
                    'history' => $this->format->history('caf', $caf->id),
                    'createdAt' => $this->format->iso($caf->created_at),
                    'updatedAt' => $this->format->iso($caf->updated_at),
                ];
            })->values()->all();
    }

    /**
     * The screens' ledger: a commitment consumes the PR's reservation and every
     * amount is positive. The backend records the conversion as its own negative
     * entry; it is left out here because the commitment row already implies it.
     *
     * @return list<array<string, mixed>>
     */
    public function ledger(callable $inScope): array
    {
        $types = [
            ProcurementLedger::RESERVATION => 'reservation',
            ProcurementLedger::RESERVATION_RELEASE => 'reversal',
            ProcurementLedger::COMMITMENT => 'commitment',
            ProcurementLedger::COMMITMENT_RELEASE => 'release',
        ];

        return FundLedgerEntry::query()->whereIn('entry_type', array_keys($types))->orderBy('posted_at')->orderBy('entry_number')->get()
            ->filter(fn (FundLedgerEntry $e): bool => $inScope((int) $e->office_id) && ! ($e->entry_type === ProcurementLedger::RESERVATION_RELEASE && $e->caf_id !== null))
            ->map(fn (FundLedgerEntry $e): array => [
                'id' => $e->id,
                'entryNo' => $e->entry_number,
                'fiscalYear' => (int) $e->fiscal_year,
                'postedAt' => $this->format->iso($e->posted_at),
                'type' => $types[$e->entry_type],
                'divisionId' => $this->format->officeCode($e->office_id),
                'officeId' => $this->format->officeCode(PurchaseRequest::query()->whereKey($e->purchase_request_id)->value('office_id') ?? $e->office_id),
                'fundId' => $e->fund_id,
                'amount' => ltrim((string) $e->amount, '-'),
                'prId' => $e->purchase_request_id,
                'prNo' => PurchaseRequest::query()->whereKey($e->purchase_request_id)->value('business_number'),
                'cafId' => $e->caf_id,
                'cafNo' => Caf::query()->whereKey($e->caf_id)->value('business_number'),
                'description' => $e->description,
                'postedById' => $this->format->email($e->posted_by),
                'postedByName' => $this->format->name($e->posted_by),
            ])->values()->all();
    }

    /** @return array<string, mixed> */
    private function activity(ProcurementActivity $a): array
    {
        $pr = PurchaseRequest::query()->find($a->purchase_request_id);
        $caf = Caf::query()->find($a->caf_id);
        $calendar = $a->calendarEvents()->with('changes')->orderBy('planned_at')->get();

        return [
            'id' => $a->id,
            'officeId' => $this->format->officeCode($a->office_id),
            'status' => $a->workflowInstance->current_state,
            'workflowRecordVersion' => (int) $a->workflowInstance->record_version,
            'recordVersion' => (int) $a->record_version,
            'referenceNo' => $a->business_number,
            'title' => $a->title,
            'prIds' => [$a->purchase_request_id],
            'prNos' => [$pr?->business_number],
            'abc' => (string) $a->abc,
            'modeCode' => $a->mode_code,
            'modeLabel' => $a->mode_label,
            'fiscalYear' => (int) $a->fiscal_year,
            'category' => $a->category,
            // The Calendar of Activities against the IRR (Sec. 50.3, 51, 54.5, 67.3), and whether it blocks posting.
            'irrCalendarChecks' => app(ProcurementActivityService::class)->irrCalendarChecks($a),
            'irrDeadlinesEnforced' => app(ProcurementActivityService::class)->irrDeadlinesEnforced(),
            'irrDueDates' => app(ProcurementActivityService::class)->irrDueDates($a),
            // IRR Sec. 56.2: the minimum bid security per form, from the ABC.
            'bidSecurityMinimums' => $this->bidSecurityMinimums((string) $a->abc),
            'cafId' => $a->caf_id,
            'cafNo' => $caf?->business_number,
            'mycaId' => $pr?->myca_request_id,
            'description' => (string) $a->description,
            'deliveryPeriod' => $a->delivery_period,
            'endUserName' => $this->format->name($pr?->created_by),
            'mode' => [
                'recommendation' => $a->mode_recommendation === null ? null : [
                    'code' => $a->mode_recommendation['code'], 'label' => $a->mode_recommendation['label'], 'basis' => $a->mode_recommendation['basis'],
                    'ruleSet' => $a->mode_recommendation['rule_set'] ?? 'not configured', 'generatedAt' => $a->mode_recommendation['generated_at'],
                ],
                'requestedAt' => $this->format->iso($a->mode_requested_at),
                'requestedByName' => $this->format->name($a->mode_requested_by),
                'decidedCode' => $a->mode_code,
                'decidedLabel' => $a->mode_label,
                'justification' => $a->mode_justification,
                'decidedAt' => $this->format->iso($a->mode_decided_at),
                'decidedById' => $this->format->email($a->mode_decided_by),
                'decidedByName' => $this->format->name($a->mode_decided_by),
            ],
            'calendar' => $calendar->map(fn ($event): array => [
                'id' => $event->id, 'type' => $event->type, 'label' => $event->label, 'plannedAt' => $this->format->iso($event->planned_at), 'actualAt' => $this->format->iso($event->actual_at),
                'venue' => $event->venue, 'responsible' => $event->responsible, 'status' => $event->status, 'note' => $event->note,
                'changes' => $event->changes->map(fn ($c): array => ['id' => (string) $c->id, 'at' => $this->format->iso($c->changed_at), 'byName' => $this->format->name($c->changed_by), 'from' => $this->format->iso($c->from_at), 'to' => $this->format->iso($c->to_at), 'reason' => $c->reason, 'bulletinId' => $c->bid_bulletin_id])->all(),
            ])->all(),
            'postings' => $a->postings()->orderBy('recorded_at')->get()->map(fn ($p): array => ['id' => $p->id, 'channel' => $p->channel, 'reference' => $p->reference, 'postedOn' => $p->posted_on?->format('Y-m-d'), 'recordedByName' => $this->format->name($p->recorded_by), 'recordedAt' => $this->format->iso($p->recorded_at), 'note' => $p->note])->all(),
            'bulletins' => $a->bulletins()->orderBy('sequence')->get()->map(fn ($b): array => ['id' => $b->id, 'sequence' => $b->sequence, 'number' => $b->business_number, 'subject' => $b->subject, 'content' => $b->content, 'material' => (bool) $b->material, 'previousDeadline' => $this->format->iso($b->previous_deadline), 'newDeadline' => $this->format->iso($b->new_deadline), 'deadlineReason' => $b->deadline_reason, 'issuedAt' => $this->format->iso($b->issued_at), 'issuedByName' => $this->format->name($b->issued_by)])->all(),
            'clarifications' => $a->clarifications()->orderBy('asked_at')->get()->map(fn ($c): array => ['id' => $c->id, 'question' => $c->question, 'askedByName' => $c->asked_by_name, 'supplierId' => $c->supplier_id, 'channel' => $c->channel, 'askedAt' => $this->format->iso($c->asked_at), 'status' => $c->answered_at === null ? 'pending' : 'answered', 'answer' => $c->answer, 'answeredAt' => $this->format->iso($c->answered_at), 'answeredByName' => $this->format->name($c->answered_by),
                // IRR Sec. 51.5.1: requests come at least 10 calendar days before the bid deadline.
                'lateUnderIrr' => ($deadline = app(ProcurementActivityService::class)->eventAt($a, 'deadline')) !== null && $c->asked_at !== null && \Carbon\CarbonImmutable::parse($c->asked_at)->greaterThan($deadline->subDays(10))])->all(),
            'documents' => $this->format->documents('procurement_activity', $a->id),
            'bidDeadline' => $this->activities->eventAt($a, 'deadline')?->toIso8601String(),
            'openingAt' => $this->activities->eventAt($a, 'opening')?->toIso8601String(),
            'postedAt' => $this->format->iso($a->postings()->min('recorded_at')),
            'philgepsRef' => $a->postings()->where('channel', 'philgeps')->value('reference'),
            'suspendedAt' => $this->format->iso($a->suspended_at),
            'suspendReason' => $a->suspend_reason,
            'history' => $this->format->history('procurement_activity', $a->id),
            'createdAt' => $this->format->iso($a->created_at),
            'updatedAt' => $this->format->iso($a->updated_at),
        ];
    }

    /** @param  list<string>  $activityIds @return list<array<string, mixed>> */
    private function submissions(array $activityIds): array
    {
        return BidSubmission::query()->whereIn('procurement_activity_id', $activityIds)->orderBy('submitted_at')->get()->map(fn (BidSubmission $s): array => [
            'id' => $s->id,
            'status' => $s->status,
            'activityId' => $s->procurement_activity_id,
            'supplierId' => (string) $s->supplier_id,
            'submittedAt' => $this->format->iso($s->submitted_at),
            'receiptNo' => $s->receipt_number,
            'receiptHash' => $s->package_hash,
            'sealed' => $s->opened_at === null,
            // Only once opened; before that the value does not exist in readable form.
            'bidAmount' => $s->opened_at === null ? null : (string) $s->amount_as_read,
            'bidSecurity' => $s->opened_at === null || $s->bid_security_form === null ? null : ['form' => $s->bid_security_form, 'amount' => (string) $s->bid_security_amount],
            'documentsCount' => (int) $s->documents_count,
            'officeId' => null,
            'withdrawnAt' => $this->format->iso($s->withdrawn_at),
            'history' => [],
            'createdAt' => $this->format->iso($s->created_at),
            'updatedAt' => $this->format->iso($s->updated_at),
        ])->all();
    }

    /** @return list<array<string, mixed>> */
    private function openings($activities): array
    {
        $rows = [];

        $openingService = app(\App\Application\Bidding\BidOpeningService::class);
        $quorumPolicy = app(\App\Application\Planning\PlanningPolicyReader::class)->activeVersion('bidding.opening_quorum');
        $quorumRules = $quorumPolicy === null ? null : app(\App\Application\Planning\PlanningPolicyReader::class)->rules($quorumPolicy);
        // null while BRHMC has not configured the quorum and observer rule (open item 7).
        $quorum = $quorumRules === null ? null : ['members' => $openingService->quorumRequired(), 'observers' => isset($quorumRules['min_observers']) ? (int) $quorumRules['min_observers'] : null];
        $roster = array_map(fn (array $m): array => ['memberId' => $this->format->email($m['user_id']), 'name' => $this->format->name($m['user_id']), 'role' => $m['member_role']], app(\App\Application\BAC\BacService::class)->activeBacMembers());

        foreach ($activities as $a) {
            $state = $a->workflowInstance->current_state;
            $opening = BidOpening::query()->where('procurement_activity_id', $a->id)->first();

            // The opening record is created on first use; while bids are being received the screens still list the scheduled opening.
            if ($opening === null && $state !== 'receiving') {
                continue;
            }

            $record = $opening === null ? null : BidOpeningRecord::query()->where('bid_opening_id', $opening->id)->orderByDesc('version')->first();
            $rows[] = [
                'id' => $opening?->id ?? 'opening-'.$a->id,
                'status' => $state === 'failed' && $opening?->opened_at === null ? 'failed' : ($opening?->opened_at !== null ? 'opened' : ($opening?->intake_closed_at !== null ? 'intake_closed' : 'scheduled')),
                'activityState' => $state,
                'roster' => $roster,
                'quorum' => $quorum,
                // IRR Sec. 43: written invitations, and what is still missing before the opening.
                'invitations' => \App\Models\ObserverInvitation::query()->where('procurement_activity_id', $a->id)->orderBy('invited_on')->get()
                    ->map(fn ($i): array => ['id' => (string) $i->id, 'kind' => $i->kind, 'name' => $i->name, 'organization' => $i->organization, 'invitedOn' => $i->invited_on?->format('Y-m-d'), 'reference' => $i->reference, 'recordedBy' => $this->format->name($i->recorded_by)])->all(),
                'invitationProblems' => $openingService->invitationProblems($a),
                'gateProblems' => in_array($state, ['posted', 'receiving'], true) ? [...$openingService->quorumProblems($a), ...$openingService->videoProblems($a)] : [],
                'supersessions' => $opening === null ? [] : BidOpeningRecord::query()->where('bid_opening_id', $opening->id)->where('version', '>', 1)->orderBy('version')->get()->map(fn ($r): array => ['id' => (string) $r->id, 'version' => (int) $r->version, 'at' => $this->format->iso($r->recorded_at), 'by' => $this->format->name($r->recorded_by), 'reason' => $r->reason])->all(),
                'activityId' => $a->id,
                'activityRef' => $a->business_number,
                'title' => $a->title,
                'officeId' => $this->format->officeCode($a->office_id),
                'abc' => (string) $a->abc,
                'modeLabel' => $a->mode_label,
                'bidDeadline' => $this->activities->eventAt($a, 'deadline')?->toIso8601String(),
                'openingAt' => $opening === null ? $this->activities->eventAt($a, 'opening')?->toIso8601String() : $this->format->iso($opening->scheduled_at),
                'venue' => $opening?->venue ?? ProcurementCalendarEvent::query()->where('procurement_activity_id', $a->id)->where('type', 'opening')->value('venue') ?? '',
                'attendance' => $opening === null ? [] : $opening->attendance()->get()->map(fn ($r): array => ['memberId' => $this->format->email($r->user_id), 'present' => (bool) $r->present, 'note' => $r->note])->all(),
                'observers' => $opening === null ? [] : $opening->observers()->get()->map(fn ($o): array => ['id' => (string) $o->id, 'name' => $o->name, 'organization' => $o->organization, 'kind' => $o->kind, 'signedInAt' => $this->format->iso($o->signed_in_at), 'recordedBy' => $this->format->email($o->recorded_by)])->all(),
                // required is null while BRHMC has not configured the video rule (open item 6).
                'video' => ['required' => $openingService->videoRequired($a), 'reference' => $opening?->video_reference],
                'receivedCount' => $opening?->received_count,
                'intakeClosedAt' => $this->format->iso($opening?->intake_closed_at),
                'openedAt' => $this->format->iso($opening?->opened_at),
                'openedBy' => $this->format->email($opening?->opened_by),
                'readings' => $record === null ? null : array_map(static fn (array $r): array => ['submissionId' => $r['submission_id'], 'supplierId' => (string) $r['supplier_id'], 'receiptNo' => $r['receipt_number'], 'submittedAt' => $r['submitted_at'], 'bidSecurity' => $r['bid_security'], 'amountAsRead' => $r['amount_as_read'], 'documentsCount' => $r['documents_count']], $record->readings),
                'recordVersion' => $record?->version,
                'recordHash' => $record?->content_hash,
                'documents' => [],
                'history' => [],
            ];
        }

        return $rows;
    }

    /** @return list<array<string, mixed>> */
    private function evaluationRows($activities): array
    {
        $rows = [];

        foreach ($activities as $a) {
            $opened = BidSubmission::query()->where('procurement_activity_id', $a->id)->whereNotNull('opened_at')->orderBy('submitted_at')->get();

            if ($opened->isEmpty()) {
                continue;
            }

            $ranking = $this->evaluations->latestRanking($a);
            $abstract = BidAbstract::query()->where('procurement_activity_id', $a->id)->latest('generated_at')->first();
            $lastEntryAt = \App\Models\BidEvaluationEntry::query()->where('procurement_activity_id', $a->id)->max('recorded_at');
            $opening = BidOpening::query()->where('procurement_activity_id', $a->id)->first();
            $rows[] = [
                'id' => $a->id,
                'activityId' => $a->id,
                'activityState' => $a->workflowInstance->current_state,
                'openedAt' => $this->format->iso($opening?->opened_at),
                // The TOR specifications are the Purchase Request lines; the bid checklist is reference data BRHMC loads (FR-BID-005).
                'specifications' => \App\Models\PurchaseRequestLine::query()->where('purchase_request_id', $a->purchase_request_id)->orderBy('line_number')->get()->map(fn ($line): array => ['id' => (string) $line->id, 'label' => $line->description, 'requirement' => $line->specification])->all(),
                'completenessItems' => array_map(static fn ($item): array => ['id' => $item->code, 'label' => $item->label], app(\App\Application\Policy\ReferenceListResolver::class)->effectiveItems('bidding.completeness_items', now())),
                // An abstract generated before the latest finding no longer reflects the evaluation and must be regenerated.
                'abstractStale' => $abstract !== null && $lastEntryAt !== null && \Carbon\CarbonImmutable::parse($lastEntryAt)->greaterThan($abstract->generated_at),
                'activityRef' => $a->business_number,
                'title' => $a->title,
                'officeId' => $this->format->officeCode($a->office_id),
                'abc' => (string) $a->abc,
                'modeLabel' => $a->mode_label,
                'twgMemberIds' => ProcurementAssignment::query()->where('procurement_activity_id', $a->id)->whereNull('released_at')->whereIn('role', ['twg_lead', 'twg_member'])->pluck('user_id')->map(fn ($id) => $this->format->email($id))->all(),
                'bidders' => $opened->map(function (BidSubmission $s): array {
                    $latest = $this->evaluations->latest($s);
                    $entry = fn (string $kind): ?array => isset($latest[$kind]) ? ['result' => $latest[$kind]->result, 'data' => $latest[$kind]->data, 'version' => $latest[$kind]->version, 'reason' => $latest[$kind]->reason, 'recordedBy' => $this->format->name($latest[$kind]->recorded_by), 'recordedAt' => $this->format->iso($latest[$kind]->recorded_at)] : null;

                    return ['submissionId' => $s->id, 'supplierId' => (string) $s->supplier_id, 'receiptNo' => $s->receipt_number, 'amountAsRead' => (string) $s->amount_as_read,
                        'completeness' => $entry('completeness'), 'eligibility' => $entry('eligibility'), 'technical' => $entry('technical'), 'financial' => $entry('financial'),
                        'responsive' => $this->evaluations->isResponsive($s)];
                })->all(),
                'abstractNo' => $abstract?->business_number,
                'abstractGeneratedAt' => $this->format->iso($abstract?->generated_at),
                'ranking' => $ranking?->entries,
                'rankingVersion' => $ranking?->version,
                'rankedAt' => $this->format->iso($ranking?->recorded_at),
                'rankedBy' => $this->format->email($ranking?->recorded_by),
            ];
        }

        return $rows;
    }

    /** @param  list<string>  $activityIds @return list<array<string, mixed>> */
    private function postQualifications(array $activityIds): array
    {
        return PostQualification::query()->whereIn('procurement_activity_id', $activityIds)->orderBy('rank')->get()->map(fn (PostQualification $p): array => [
            'id' => $p->id, 'status' => $p->status, 'activityId' => $p->procurement_activity_id, 'submissionId' => $p->bid_submission_id,
            'supplierId' => (string) BidSubmission::query()->whereKey($p->bid_submission_id)->value('supplier_id'), 'rank' => $p->rank, 'calculatedAmount' => (string) $p->calculated_amount,
            'findings' => $p->findings, 'findingsBy' => $this->format->email($p->findings_by), 'decidedAt' => $this->format->iso($p->decided_at), 'decidedBy' => $this->format->email($p->decided_by),
            'decisionReason' => $p->decision_reason, 'recordVersion' => (int) $p->record_version, 'createdAt' => $this->format->iso($p->created_at),
            'twgLead' => $this->format->email(ProcurementAssignment::query()->where('procurement_activity_id', $p->procurement_activity_id)->where('role', 'twg_lead')->whereNull('released_at')->value('user_id')),
            // Legal reference data BRHMC loads (FR-BID-008): empty until configured.
            'checklistItems' => array_map(static fn ($item): array => ['id' => $item->code, 'label' => $item->label], app(\App\Application\Policy\ReferenceListResolver::class)->effectiveItems('bidding.postqual_items', now())),
        ])->all();
    }

    /** @param  list<string>  $activityIds @return list<array<string, mixed>> */
    private function protests(array $activityIds): array
    {
        return BidProtest::query()->whereIn('procurement_activity_id', $activityIds)->orderBy('filed_at')->get()->map(fn (BidProtest $p): array => [
            'id' => $p->id, 'referenceNo' => $p->business_number, 'kind' => $p->kind, 'status' => $p->status, 'activityId' => $p->procurement_activity_id,
            'supplierId' => $p->supplier_id === null ? null : (string) $p->supplier_id, 'contestedDecision' => $p->contested_decision, 'grounds' => $p->grounds,
            'notifiedOn' => $p->notified_on?->format('Y-m-d'), 'decisionDueOn' => app(\App\Application\Bidding\AwardService::class)->decisionDueOn($p),
            // IRR Sec. 83.2: paid with a protest to the HoPE, not with a request for reconsideration.
            'protestFee' => $p->kind === 'protest' ? $this->protestFee((string) ProcurementActivity::query()->whereKey($p->procurement_activity_id)->value('abc')) : null,
            'filedAt' => $this->format->iso($p->filed_at), 'receivedBy' => $this->format->email($p->received_by), 'decision' => $p->decision, 'decisionReason' => $p->decision_reason,
            'resolvedAt' => $this->format->iso($p->resolved_at), 'resolvedBy' => $this->format->email($p->resolved_by),
        ])->all();
    }

    /** @param  list<string>  $activityIds @return list<array<string, mixed>> */
    private function awards(array $activityIds): array
    {
        return Award::query()->whereIn('procurement_activity_id', $activityIds)->orderBy('created_at')->get()->map(fn (Award $a): array => [
            'id' => $a->id, 'status' => $a->status, 'activityId' => $a->procurement_activity_id, 'submissionId' => $a->bid_submission_id, 'supplierId' => (string) $a->supplier_id,
            'amount' => (string) $a->amount, 'resolutionNo' => $a->resolution_number, 'resolutionDate' => $a->resolution_date, 'resolutionSummary' => $a->resolution_summary,
            'recordedBy' => $this->format->email($a->recorded_by), 'conflictCheck' => $a->conflict_check, 'conflictCheckedBy' => $this->format->email($a->conflict_checked_by),
            'decidedBy' => $this->format->email($a->decided_by), 'decidedAt' => $this->format->iso($a->decided_at), 'declineReason' => $a->decline_reason,
            'noaNo' => $a->noa_number, 'noaIssuedAt' => $this->format->iso($a->noa_issued_at), 'noaIssuedBy' => $this->format->email($a->noa_issued_by), 'noaReceivedAt' => $a->noa_received_on?->format('Y-m-d'), 'noaReceivedBy' => $a->noa_received_by,
            'philgepsNotice' => $a->philgeps_notice_reference === null ? null : ['reference' => $a->philgeps_notice_reference, 'recordedAt' => $this->format->iso($a->philgeps_notice_recorded_at), 'recordedByName' => $this->format->name($a->philgeps_notice_recorded_by)], 'recordVersion' => (int) $a->record_version,
            'conflictCheckedAt' => $this->format->iso($a->conflict_checked_at), 'bacResolutionId' => $a->bac_resolution_id, 'createdAt' => $this->format->iso($a->created_at),
            // The check content is reference data BRHMC validates (FR-BID-011); empty until configured.
            'conflictItems' => array_map(static fn ($item): array => ['code' => $item->code, 'label' => $item->label], app(\App\Application\Policy\ReferenceListResolver::class)->effectiveItems('award.conflict_check_items', now())),
        ])->all();
    }

    /** @param  list<string>  $activityIds @return list<array<string, mixed>> */
    private function contracts(array $activityIds): array
    {
        return Contract::query()->whereIn('procurement_activity_id', $activityIds)->orderBy('business_number')->get()->map(fn (Contract $c): array => [
            'id' => $c->id, 'number' => $c->business_number, 'status' => $c->status, 'activityId' => $c->procurement_activity_id, 'awardId' => $c->award_id,
            'supplierId' => (string) $c->supplier_id, 'title' => $c->title, 'amount' => (string) $c->amount, 'terms' => $c->terms, 'deliveryPeriod' => $c->delivery_period,
            // Accounting and inspection see the contract without the bidding records behind it, so it carries its own context.
            'supplierName' => Supplier::query()->whereKey($c->supplier_id)->value('legal_name'),
            'officeId' => $this->format->officeCode(ProcurementActivity::query()->whereKey($c->procurement_activity_id)->value('office_id')),
            'activityRef' => ProcurementActivity::query()->whereKey($c->procurement_activity_id)->value('business_number'),
            'abc' => (string) ProcurementActivity::query()->whereKey($c->procurement_activity_id)->value('abc'),
            'noaNumber' => Award::query()->whereKey($c->award_id)->value('noa_number'),
            'signatureLadder' => $c->signature_ladder,
            'signatures' => ContractSignature::query()->where('contract_id', $c->id)->orderBy('step')->get()->map(fn ($s): array => ['step' => $s->step, 'role' => $s->signatory_role, 'name' => $s->signatory_name, 'signedAt' => $this->format->iso($s->signed_at), 'recordedBy' => $this->format->email($s->recorded_by), 'evidence' => $s->evidence_reference])->all(),
            'legalReview' => $c->legal_reviewed_at === null ? null : ['remarks' => $c->legal_review_remarks, 'by' => $this->format->email($c->legal_reviewed_by), 'at' => $this->format->iso($c->legal_reviewed_at)],
            'performanceSecurity' => $c->security_received_at === null ? null : ['form' => $c->security_form, 'amount' => (string) $c->security_amount, 'reference' => $c->security_reference, 'receivedAt' => $this->format->iso($c->security_received_at), 'validatedBy' => $this->format->email($c->security_validated_by), 'validatedAt' => $this->format->iso($c->security_validated_at)],
            'contentHash' => $c->content_hash,
            // IRR Sec. 68.4 minimum for each form, by the kind of procurement; null while the rule is not loaded.
            'securityMinimums' => $this->securityMinimums($c),
            'ntp' => $c->ntp_number === null ? null : ['number' => $c->ntp_number, 'issuedAt' => $this->format->iso($c->ntp_issued_at), 'issuedBy' => $this->format->email($c->ntp_issued_by), 'effectiveOn' => $c->ntp_effective_on, 'receivedAt' => $c->ntp_received_on?->format('Y-m-d'), 'receivedBy' => $c->ntp_received_by, 'receiptRecordedByName' => $this->format->name($c->ntp_receipt_recorded_by)],
            'philgepsNotice' => $c->philgeps_notice_reference === null ? null : ['reference' => $c->philgeps_notice_reference, 'recordedAt' => $this->format->iso($c->philgeps_notice_recorded_at), 'recordedByName' => $this->format->name($c->philgeps_notice_recorded_by)],
            ...$this->implementation($c),
            'recordVersion' => (int) $c->record_version,
            'history' => $this->format->history('contract', $c->id),
        ])->all();
    }

    /** IRR Sec. 56.2 minimum bid security per form, from the ABC; null while the rule is not loaded. @return array<string, array{rate: string, required: string}>|null */
    private function bidSecurityMinimums(string $abc): ?array
    {
        $reader = app(\App\Application\Planning\PlanningPolicyReader::class);
        $policy = $reader->activeVersion('bidding.bid_security');

        if ($policy === null) {
            return null;
        }

        $minimums = [];

        foreach ((array) ($reader->rules($policy)['rates'] ?? []) as $form => $rate) {
            $exact = bcdiv(bcmul(ProcurementRecords::money($abc), (string) $rate, 4), '100', 4);
            $required = bcadd($exact, '0', 2);
            $minimums[$form] = ['rate' => (string) $rate, 'required' => bccomp($required, $exact, 4) < 0 ? bcadd($required, '0.01', 2) : $required];
        }

        return $minimums;
    }

    /** IRR Sec. 83.2: the protest fee for an ABC; null while the schedule is not loaded. */
    private function protestFee(string $abc): ?string
    {
        $reader = app(\App\Application\Planning\PlanningPolicyReader::class);
        $policy = $reader->activeVersion('bidding.protest_fee');

        if ($policy === null) {
            return null;
        }

        $abc = ProcurementRecords::money($abc);

        foreach ((array) ($reader->rules($policy)['schedule'] ?? []) as $band) {
            if ($band['up_to'] === null || bccomp($abc, (string) $band['up_to'], 2) <= 0) {
                return isset($band['amount']) ? ProcurementRecords::money($band['amount']) : bcdiv(bcmul($abc, (string) $band['percent'], 4), '100', 2);
            }
        }

        return null;
    }

    /** @return array<string, array{rate: string, required: string}>|null */
    private function securityMinimums(Contract $c): ?array
    {
        $contracts = app(\App\Application\Contract\ContractService::class);
        $minimums = [];

        foreach (['cash' => 'Cash', 'bank' => 'Bank guarantee', 'surety' => 'Surety bond'] as $form => $sample) {
            try {
                $requirement = $contracts->securityRequirement($c, $sample);
            } catch (\App\Support\Api\Exceptions\BusinessValidationException) {
                continue; // a form BRHMC does not accept is not listed
            }

            if ($requirement === null) {
                return null;
            }

            $minimums[$form] = ['rate' => $requirement['rate'], 'required' => $requirement['required']];
        }

        return $minimums;
    }

    /** @return array<string, mixed> Phase 6 records of one contract */
    private function implementation(Contract $c): array
    {
        $terms = app(\App\Application\Contract\ContractImplementationService::class)->currentTerms($c);

        return [
            'currentTerms' => ['version' => $terms['version'], 'amount' => $terms['amount'], 'completionDueOn' => $terms['completion_due_on']],
            'milestones' => \App\Models\ContractMilestone::query()->where('contract_id', $c->id)->orderBy('sequence')->get()->map(fn ($m): array => ['id' => $m->id, 'sequence' => $m->sequence, 'title' => $m->title, 'deliverable' => $m->deliverable, 'dueOn' => $m->due_on?->format('Y-m-d'), 'responsible' => $m->responsible, 'status' => $m->status])->all(),
            'deliveries' => \App\Models\ContractDelivery::query()->with(['inspections', 'acceptances'])->where('contract_id', $c->id)->orderBy('delivered_on')->get()->map(fn ($d): array => [
                'id' => $d->id, 'milestoneId' => $d->contract_milestone_id, 'reference' => $d->reference, 'deliveredOn' => $d->delivered_on?->format('Y-m-d'), 'description' => $d->description, 'status' => $d->status, 'recordedBy' => $this->format->email($d->recorded_by),
                'inspections' => $d->inspections->map(fn ($i): array => ['result' => $i->result, 'findings' => $i->findings, 'inspectedOn' => $i->inspected_on?->format('Y-m-d'), 'by' => $this->format->email($i->inspected_by)])->all(),
                'acceptances' => $d->acceptances->map(fn ($a): array => ['decision' => $a->decision, 'reason' => $a->reason, 'at' => $this->format->iso($a->decided_at), 'by' => $this->format->email($a->decided_by)])->all(),
            ])->all(),
            'variations' => \App\Models\ContractVariation::query()->where('contract_id', $c->id)->orderBy('recorded_at')->get()->map(fn ($v): array => ['id' => $v->id, 'type' => $v->variation_type, 'description' => $v->description, 'amountChange' => (string) $v->amount_change, 'daysChange' => $v->days_change, 'authorityReference' => $v->authority_reference, 'reason' => $v->reason, 'at' => $this->format->iso($v->recorded_at), 'by' => $this->format->email($v->recorded_by), 'version' => \App\Models\ContractVersion::query()->where('contract_variation_id', $v->id)->value('version')])->all(),
            // Version 1 is the signed contract; each variation adds a version and never changes it.
            // The configured rating method (policy contract.performance_rating); null until BRHMC sets it.
            'ratingMethod' => ($ratingPolicy = app(\App\Application\Planning\PlanningPolicyReader::class)->activeVersion('contract.performance_rating')) === null ? null : (static fn (array $rules): array => ['criteria' => array_values((array) ($rules['criteria'] ?? [])), 'scaleMax' => isset($rules['scale_max']) ? (float) $rules['scale_max'] : null])(app(\App\Application\Planning\PlanningPolicyReader::class)->rules($ratingPolicy)),
            'versions' => \App\Models\ContractVersion::query()->where('contract_id', $c->id)->orderBy('version')->get()->map(fn ($v): array => ['version' => (int) $v->version, 'amount' => (string) $v->amount, 'completionDueOn' => $v->completion_due_on === null ? null : \Carbon\CarbonImmutable::parse($v->completion_due_on)->toDateString(), 'reason' => $v->reason, 'at' => $this->format->iso($v->recorded_at), 'by' => $this->format->email($v->recorded_by)])->all(),
            // Payments are recorded from accounting evidence; BPMS never disburses.
            'payments' => \App\Models\ContractPayment::query()->with('events')->where('contract_id', $c->id)->orderBy('created_at')->get()->map(fn ($p): array => ['id' => $p->id, 'deliveryId' => $p->contract_delivery_id, 'reference' => $p->reference, 'amount' => (string) $p->amount, 'status' => $p->status, 'createdAt' => $this->format->iso($p->created_at), 'by' => $this->format->email($p->created_by), 'events' => $p->events->map(fn ($e): array => ['status' => $e->status, 'evidence' => $e->evidence_reference, 'note' => $e->note, 'at' => $this->format->iso($e->recorded_at), 'by' => $this->format->email($e->recorded_by)])->all()])->all(),
            'closeout' => ($co = \App\Models\ContractCloseout::query()->where('contract_id', $c->id)->first()) === null ? null : ['evidence' => $co->evidence_reference, 'remarks' => $co->remarks, 'at' => $this->format->iso($co->recorded_at), 'by' => $this->format->email($co->recorded_by),
                // IRR Sec. 90.1 warranty recorded at close-out.
                'warrantyKind' => $co->warranty_kind, 'warrantyUntil' => $co->warranty_until?->format('Y-m-d'), 'retentionPercent' => $co->retention_percent === null ? null : (string) $co->retention_percent, 'checklist' => $co->checklist],
            'ratings' => \App\Models\ContractRating::query()->where('contract_id', $c->id)->get()->map(fn ($r): array => ['scores' => $r->scores, 'overall' => (string) $r->overall, 'remarks' => $r->remarks, 'at' => $this->format->iso($r->rated_at), 'by' => $this->format->email($r->rated_by)])->all(),
        ];
    }

    /** @return list<array<string, mixed>> */
    private function meetings(array $activityIds, bool $seesCommittee): array
    {
        return \App\Models\BacMeeting::query()->with(['attendance', 'minutes'])->orderBy('scheduled_at')->get()
            ->filter(fn ($m): bool => $m->procurement_activity_id === null ? $seesCommittee : in_array($m->procurement_activity_id, $activityIds, true))
            ->values()->map(fn ($m): array => [
            'id' => $m->id, 'number' => $m->business_number, 'committeeId' => $m->bac_committee_id, 'activityId' => $m->procurement_activity_id, 'type' => $m->meeting_type,
            'title' => $m->title, 'scheduledAt' => $this->format->iso($m->scheduled_at), 'venue' => $m->venue, 'status' => $m->status, 'heldAt' => $this->format->iso($m->held_at), 'cancelReason' => $m->cancel_reason,
            'attendance' => $m->attendance->map(fn ($a): array => ['name' => $a->attendee_name, 'kind' => $a->attendee_kind, 'present' => (bool) $a->present, 'userId' => $this->format->email($a->user_id)])->all(),
            'minutes' => $m->minutes->sortBy('version')->map(fn ($v): array => ['version' => $v->version, 'content' => $v->content, 'hash' => $v->content_hash, 'reason' => $v->reason, 'at' => $this->format->iso($v->recorded_at)])->values()->all(),
            'history' => $this->format->history('bac_meeting', $m->id),
        ])->all();
    }

    /** @return list<array<string, mixed>> */
    private function resolutions(array $activityIds, bool $seesCommittee): array
    {
        return \App\Models\BacResolution::query()->with('workflowInstance')->orderBy('business_number')->get()
            ->filter(fn ($r): bool => $r->procurement_activity_id === null ? $seesCommittee : in_array($r->procurement_activity_id, $activityIds, true))
            ->values()->map(fn ($r): array => [
            'id' => $r->id, 'number' => $r->business_number, 'type' => $r->resolution_type, 'activityId' => $r->procurement_activity_id, 'meetingId' => $r->bac_meeting_id,
            'title' => $r->title, 'body' => $r->body, 'status' => $r->workflowInstance->current_state, 'workflowRecordVersion' => (int) $r->workflowInstance->record_version,
            'recordVersion' => (int) $r->record_version, 'approvedAt' => $this->format->iso($r->approved_at), 'contentHash' => $r->content_hash, 'history' => $this->format->history('bac_resolution', $r->id),
        ])->all();
    }

    /** @return list<array<string, mixed>> */
    private function suppliers(bool $withDocuments, bool $withOwners = false): array
    {
        return Supplier::query()->orderBy('legal_name')->get()->map(function (Supplier $s) use ($withDocuments, $withOwners): array {
            $versions = [];
            $documents = $withDocuments ? $s->documents()->orderBy('created_at')->get()->map(function ($d) use (&$versions): array {
                $versions[$d->document_type] = ($versions[$d->document_type] ?? 0) + 1;
                $review = \App\Models\SupplierDocumentReview::query()->where('supplier_document_id', $d->id)->latest('reviewed_at')->latest('id')->first();

                return [
                    'id' => $d->id, 'type' => $d->document_type, 'version' => $versions[$d->document_type], 'referenceNo' => $d->reference_no,
                    'issuedOn' => $d->issued_on?->format('Y-m-d'), 'validUntil' => $d->valid_until?->format('Y-m-d'), 'validation' => $d->validation, 'scanResult' => $d->scan_result,
                    'supersedesId' => $d->supersedes_id, 'fileName' => $d->original_filename, 'sizeBytes' => (int) $d->size_bytes, 'sha256' => $d->sha256, 'uploadedAt' => $this->format->iso($d->created_at),
                    'reviewedAt' => $this->format->iso($review?->reviewed_at), 'reviewedBy' => $review === null ? null : $this->format->name($review->reviewed_by), 'reviewNote' => $review?->reason,
                ];
            })->all() : [];
            $events = $s->statusEvents()->orderBy('occurred_at')->orderBy('id')->get();
            $last = static fn (string $to) => $events->last(fn ($e): bool => $e->to_status === $to);

            return [
                'id' => (string) $s->id, 'number' => $s->business_number, 'legalName' => $s->legal_name, 'tradeName' => $s->trade_name, 'tin' => $s->tin,
                'organizationType' => $s->organization_type, 'category' => $s->category, 'lineOfBusiness' => $s->line_of_business, 'secDtiNo' => $s->sec_dti_no, 'yearEstablished' => $s->year_established,
                'address' => $s->address, 'city' => $s->city, 'province' => $s->province, 'website' => $s->website, 'philgepsRef' => $s->philgeps_reference,
                'contactName' => $s->contact_name, 'contactPosition' => $s->contact_position, 'contactEmail' => $s->contact_email, 'contactPhone' => $s->contact_phone,
                'status' => $s->status, 'eligibilityStatus' => $s->eligibility_status, 'reviewNote' => $s->review_note, 'submittedAt' => $this->format->iso($s->submitted_at),
                'reviewedBy' => $this->format->email($s->reviewed_by), 'reviewedAt' => $this->format->iso($s->reviewed_at), 'recordVersion' => (int) $s->record_version,
                'approvedAt' => $this->format->iso($last('approved')?->occurred_at), 'returnedAt' => $this->format->iso($last('returned')?->occurred_at), 'rejectedAt' => $this->format->iso($last('rejected')?->occurred_at),
                'suspendedAt' => $this->format->iso($last('suspended')?->occurred_at), 'blacklistedAt' => $this->format->iso($last('blacklisted')?->occurred_at),
                'eligibilityReason' => $s->eligibility_status === 'eligible' ? null : $last($s->eligibility_status)?->reason,
                'eligibilityReference' => $s->eligibility_status === 'eligible' ? null : $last($s->eligibility_status)?->reference,
                'eligibilityUntil' => $s->eligibility_status === 'eligible' ? null : $last($s->eligibility_status)?->effective_until,
                'createdAt' => $this->format->iso($s->created_at), 'updatedAt' => $this->format->iso($s->updated_at),
                'history' => $this->format->history('supplier', (string) $s->id),
                'documents' => $documents,
                // IRR Sec. 82, restricted to supplier.beneficial_ownership.view.
                'beneficialOwners' => $withOwners ? (\App\Models\BeneficialOwnershipDeclaration::latestFor((int) $s->id)?->owners ?? []) : [],
                'beneficialOwnershipDeclaredAt' => $withOwners ? $this->format->iso(\App\Models\BeneficialOwnershipDeclaration::latestFor((int) $s->id)?->declared_at) : null,
                'statusEvents' => $events->map(fn ($e): array => ['kind' => $e->kind, 'from' => $e->from_status, 'to' => $e->to_status, 'reason' => $e->reason, 'reference' => $e->reference, 'at' => $this->format->iso($e->occurred_at)])->all(),
                'ratings' => \App\Models\ContractRating::query()->where('supplier_id', $s->id)->orderBy('rated_at')->get()->map(function ($r): array {
                    $contract = Contract::query()->find($r->contract_id);
                    $version = \App\Models\LegalPolicyVersion::query()->find($r->legal_policy_version_id);
                    $scale = $version === null ? null : (app(\App\Application\Planning\PlanningPolicyReader::class)->rules($version)['scale_max'] ?? null);

                    return ['id' => (string) $r->id, 'scaleMax' => $scale === null ? null : (float) $scale, 'contractId' => $r->contract_id, 'contractNo' => $contract?->business_number, 'projectTitle' => $contract === null ? null : ProcurementActivity::query()->whereKey($contract->procurement_activity_id)->value('title'),
                        'scores' => $r->scores, 'overall' => (string) $r->overall, 'remarks' => $r->remarks, 'ratedAt' => $this->format->iso($r->rated_at), 'ratedBy' => $this->format->name($r->rated_by)];
                })->all(),
            ];
        })->all();
    }

    /**
     * Supplier participation per procurement, with its stage derived from the
     * bid and the award records (there is no separate participation status).
     *
     * @param  list<string>  $activityIds
     * @return list<array<string, mixed>>
     */
    private function participations(array $activityIds): array
    {
        return \App\Models\SupplierParticipation::query()->whereIn('procurement_activity_id', $activityIds)->orderBy('joined_at')->get()->map(function ($p): array {
            $bid = BidSubmission::query()->where('procurement_activity_id', $p->procurement_activity_id)->where('supplier_id', $p->supplier_id)->latest('submitted_at')->first();
            $award = Award::query()->where('procurement_activity_id', $p->procurement_activity_id)->whereNotNull('noa_number')->latest('created_at')->first();
            $status = match (true) {
                $award !== null => (int) $award->supplier_id === (int) $p->supplier_id ? 'awarded' : 'not_awarded',
                $bid === null => 'joined',
                $bid->withdrawn_at !== null => 'withdrawn',
                $bid->opened_at !== null => 'opened',
                default => 'submitted',
            };

            return [
                'id' => (string) $p->id, 'status' => $status, 'officeId' => null, 'history' => [], 'supplierId' => (string) $p->supplier_id, 'activityId' => $p->procurement_activity_id,
                'activityRef' => ProcurementActivity::query()->whereKey($p->procurement_activity_id)->value('business_number'), 'activityTitle' => ProcurementActivity::query()->whereKey($p->procurement_activity_id)->value('title'), 'joinedAt' => $this->format->iso($p->joined_at),
                'submittedAt' => $this->format->iso($bid?->submitted_at), 'receiptNo' => $bid?->receipt_number, 'receiptHash' => $bid?->package_hash, 'submissionId' => $bid?->id,
                'createdAt' => $this->format->iso($p->joined_at), 'updatedAt' => $this->format->iso($p->joined_at),
            ];
        })->all();
    }

    /** @return list<array<string, mixed>> */
    private function committees(): array
    {
        return BacCommittee::query()->with('members')->orderBy('effective_from')->get()->map(fn (BacCommittee $c): array => [
            'id' => $c->id, 'kind' => $c->kind, 'name' => $c->name, 'basis' => $c->basis, 'effectiveFrom' => $c->effective_from?->format('Y-m-d'), 'effectiveTo' => $c->effective_to?->format('Y-m-d'),
            'members' => $c->members->map(fn ($m): array => ['id' => (string) $m->id, 'userId' => $this->format->email($m->user_id), 'name' => $this->format->name($m->user_id), 'role' => $m->member_role, 'effectiveFrom' => $m->effective_from?->format('Y-m-d'), 'effectiveTo' => $m->effective_to?->format('Y-m-d'), 'endReason' => $m->end_reason, 'basis' => $m->basis])->all(),
        ])->all();
    }

    /** @param  list<string>  $activityIds @return list<array<string, mixed>> */
    private function assignments(array $activityIds): array
    {
        return ProcurementAssignment::query()->whereIn('procurement_activity_id', $activityIds)->orderBy('assigned_at')->get()->map(fn (ProcurementAssignment $a): array => [
            'id' => (string) $a->id, 'activityId' => $a->procurement_activity_id, 'userId' => $this->format->email($a->user_id), 'name' => $this->format->name($a->user_id), 'role' => $a->role,
            'assignedAt' => $this->format->iso($a->assigned_at), 'assignedBy' => $this->format->email($a->assigned_by), 'releasedAt' => $this->format->iso($a->released_at), 'releaseReason' => $a->release_reason,
            'declaration' => ($d = \App\Models\ProcurementAssignmentDeclaration::query()->where('procurement_assignment_id', $a->id)->latest('id')->first()) === null ? null : ['declaration' => $d->declaration, 'statement' => $d->statement, 'at' => $this->format->iso($d->declared_at)],
            // Declarations are required only once BRHMC activates the policy.
            'declarationRequired' => app(\App\Application\Planning\PlanningPolicyReader::class)->activeVersion(\App\Application\BAC\BacService::COI_POLICY) !== null,
        ])->all();
    }

    /** @return list<array<string, mixed>> */
    private function myca(callable $inScope): array
    {
        return MycaRequest::query()->with('workflowInstance')->orderBy('business_number')->get()
            ->filter(fn (MycaRequest $m): bool => $inScope((int) $m->office_id))
            ->map(fn (MycaRequest $m): array => [
                'id' => $m->id, 'number' => $m->business_number, 'status' => $m->workflowInstance->current_state, 'workflowRecordVersion' => (int) $m->workflowInstance->record_version,
                'officeId' => $this->format->officeCode($m->office_id), 'proposalId' => $m->project_proposal_id, 'title' => $m->title, 'totalAmount' => (string) $m->total_amount,
                'yearAmounts' => collect($m->year_amounts)->map(static fn ($amount, $year): array => ['fiscalYear' => (int) $year, 'amount' => (string) $amount])->values()->all(),
                'justification' => $m->justification,
                'issuance' => $m->issuance_recorded_at === null && $m->issuance_reference === null ? null : ['reference' => $m->issuance_reference, 'authority' => $m->issuing_authority, 'issuedOn' => $m->issued_on, 'validFrom' => $m->valid_from, 'validTo' => $m->valid_to, 'recordedAt' => $this->format->iso($m->issuance_recorded_at), 'recordedBy' => $this->format->email($m->issuance_recorded_by)],
                'documents' => $this->format->documents('myca_request', $m->id),
                'history' => $this->format->history('myca_request', $m->id),
            ])->values()->all();
    }

    /** "FPPMP-2027-MS-01 · line 1": the Final PPMP line a PR is raised from, as people read it. */
    private function planLineRef(?string $itemId): string
    {
        $item = $itemId === null ? null : \App\Models\FinalPpmpItem::query()->find($itemId);

        if ($item === null) {
            return '';
        }

        $number = \App\Models\FinalPpmp::query()->whereKey($item->final_ppmp_id)->value('business_number');

        return ($number ?? 'Final PPMP').' · line '.$item->line_number;
    }

    /** "FAPP-2027-V1 · line 1": the Final APP line that carries the same plan line. */
    private function appLineRef(?string $itemId): string
    {
        $appItem = $itemId === null ? null : \App\Models\FinalAppItem::query()->where('final_ppmp_item_id', $itemId)->latest('created_at')->first();

        if ($appItem === null) {
            return '';
        }

        $app = \App\Models\FinalApp::query()->find($appItem->final_app_id);

        return ($app?->business_number ?? 'Final APP').' · line '.$appItem->line_number;
    }
}
