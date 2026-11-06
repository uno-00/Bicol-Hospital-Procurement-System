<?php

declare(strict_types=1);

namespace App\Application\Reporting;

use App\Application\Budget\BudgetBalances;
use App\Application\Budget\ProcurementLedger;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Identity\OfficeScopeChecker;
use App\Application\Identity\PermissionResolver;
use App\Application\Planning\PlanningPolicyReader;
use App\Application\Policy\ReferenceListResolver;
use App\Application\Procurement\ProcurementActivityService;
use App\Application\Procurement\ProcurementRecords;
use App\Application\Supplier\SupplierService;
use App\Models\AppItem;
use App\Models\AppVersion;
use App\Models\AuditEvent;
use App\Models\Award;
use App\Models\BidProtest;
use App\Models\Caf;
use App\Models\Contract;
use App\Models\ContractMilestone;
use App\Models\ContractPayment;
use App\Models\FinalAppItem;
use App\Models\Fund;
use App\Models\FundLedgerEntry;
use App\Models\Office;
use App\Models\ProcurementActivity;
use App\Models\ProcurementAssignmentDeclaration;
use App\Models\ProcurementCalendarEvent;
use App\Models\ReportRun;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Api\Exceptions\ForbiddenApiException;
use App\Support\Clock;
use App\Support\Ulid;
use Carbon\CarbonImmutable;

/**
 * Phase 5 (FR-RPT-001 to FR-RPT-011). Each report names the permission that
 * runs it, reads authoritative records only, and applies the requesting
 * user's office scope in its query. Every run is recorded (who, when, which
 * filters, how many rows) and audited. Payments are shown as recorded from
 * accounting evidence, never as bank disbursements.
 */
final class ReportService
{
    public const FORMATS = ['json', 'csv', 'xlsx', 'pdf'];

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly PermissionResolver $permissions,
        private readonly OfficeScopeChecker $scope,
        private readonly BudgetBalances $balances,
        private readonly ProcurementLedger $ledger,
        private readonly ProcurementActivityService $activities,
        private readonly SupplierService $suppliers,
        private readonly ReferenceListResolver $referenceLists,
        private readonly PlanningPolicyReader $policies,
        private readonly ProcurementRecords $records,
        private readonly Clock $clock,
    ) {}

    /** @return array<string, array{title: string, permission: string, description: string, filters: list<string>, columns: list<array{key: string, label: string}>}> */
    public static function definitions(): array
    {
        $c = static fn (array $pairs): array => array_map(static fn (string $key, string $label): array => ['key' => $key, 'label' => $label], array_keys($pairs), $pairs);

        return [
            'procurement_pipeline' => [
                'title' => 'Procurement pipeline', 'permission' => 'report.operational.run',
                'description' => 'Every procurement activity in scope, its current stage, and its next scheduled date (FR-RPT-006).',
                'filters' => ['fiscal_year', 'office_code', 'category', 'mode', 'status'],
                'columns' => $c(['reference' => 'Reference', 'title' => 'Title', 'office' => 'Office', 'stage' => 'Stage', 'mode' => 'Mode', 'abc' => 'ABC', 'bid_deadline' => 'Bid deadline', 'next_event' => 'Next scheduled', 'next_event_at' => 'Next date', 'suspended' => 'Suspended']),
            ],
            'procurement_monitoring' => [
                'title' => 'Procurement Monitoring Report (PMR)', 'permission' => 'report.operational.run',
                'description' => 'The semestral report the HoPE approves and submits to the GPPB (IRR Sec. 42.1(k)), in the columns of the GPPB PMR form: each procurement with the actual dates of its activities, its fund, ABC and contract cost. Dates come from the recorded events; a blank means not yet done. Submission to the GPPB is done by staff.',
                'filters' => ['fiscal_year', 'semester', 'office_code'],
                'columns' => $c([
                    'reference' => 'Code (PAP)', 'project' => 'Procurement Project', 'end_user' => 'PMO/End-User', 'early_procurement' => 'Early Procurement Activity?', 'mode' => 'Mode of Procurement',
                    'pre_procurement' => 'Pre-Proc Conference', 'posting' => 'Ads/Post of IB', 'prebid' => 'Pre-bid Conf', 'eligibility' => 'Eligibility Check', 'opening' => 'Sub/Open of Bids',
                    'evaluation' => 'Bid Evaluation', 'post_qualification' => 'Post Qual', 'noa' => 'Notice of Award', 'contract_signing' => 'Contract Signing', 'ntp' => 'Notice to Proceed',
                    'delivery' => 'Delivery/Completion/Acceptance', 'fund' => 'Source of Funds', 'abc' => 'ABC', 'contract_cost' => 'Contract Cost', 'remarks' => 'Remarks',
                ]),
            ],
            'ppmp_app_variance' => [
                'title' => 'Indicative APP vs Final APP variance', 'permission' => 'report.operational.run',
                'description' => 'Per project: the Indicative APP amount against the Final APP amount, added, dropped or changed (FR-RPT-007).',
                'filters' => ['fiscal_year', 'office_code'],
                'columns' => $c(['project' => 'Project', 'office' => 'Office', 'indicative_amount' => 'Indicative APP', 'final_amount' => 'Final APP', 'change' => 'Change', 'variance' => 'Variance']),
            ],
            'budget_utilization' => [
                'title' => 'Budget utilization', 'permission' => 'report.budget.run',
                'description' => 'Per division and fund: allocated, reserved, committed, available, and payments recorded from accounting evidence (FR-RPT-008). BPMS does not record bank disbursements.',
                'filters' => ['fiscal_year', 'office_code'],
                'columns' => $c(['division' => 'Division', 'fund' => 'Fund', 'allocated' => 'Allocated', 'reserved' => 'Reserved (PR approved)', 'committed' => 'Committed (CAF issued)', 'available' => 'Available', 'payments_recorded' => 'Payments recorded (from evidence)']),
            ],
            'supplier_compliance' => [
                'title' => 'Supplier compliance', 'permission' => 'report.compliance.run',
                'description' => 'Registration, eligibility and document status of every supplier, with documents expired or expiring within the chosen number of days (FR-RPT-009).',
                'filters' => ['within_days', 'status'],
                'columns' => $c(['supplier' => 'Supplier', 'number' => 'Registration no.', 'status' => 'Registration', 'eligibility' => 'Eligibility', 'problems' => 'Document problems', 'expiring' => 'Expiring soon']),
            ],
            'audit_trail' => [
                'title' => 'Audit trail', 'permission' => 'report.audit.run',
                'description' => 'Audit events for a period, record or actor, with the hash chain values (FR-RPT-010). Running it is itself audited.',
                'filters' => ['date_from', 'date_to', 'entity_type', 'entity_id', 'action'],
                'columns' => $c(['sequence' => 'Sequence', 'at' => 'When', 'actor_type' => 'Actor type', 'actor_id' => 'Actor', 'actor_name' => 'Actor name', 'action' => 'Action', 'entity_type' => 'Record type', 'entity_id' => 'Record', 'reason' => 'Reason', 'hash' => 'Event hash']),
            ],
            'red_flags' => [
                'title' => 'Red flags', 'permission' => 'report.compliance.run',
                'description' => 'Exceptions found in the records: overdue scheduled dates, unresolved protests, suspended activities, flagged conflict checks and declarations, overdue contract milestones, CAFs prepared but not issued, expired supplier documents (FR-RPT-011). Thresholds come from policy reports.red_flags when BRHMC configures it.',
                'filters' => ['fiscal_year', 'office_code'],
                'columns' => $c(['flag' => 'Flag', 'record' => 'Record', 'detail' => 'Detail', 'since' => 'Since', 'office' => 'Office']),
            ],
        ];
    }

    /** @return list<array<string, mixed>> the reports this user may run */
    public function catalog(User $actor): array
    {
        $this->authorization->authorize($actor, 'report.catalog.view', null, 'reporting');
        $out = [];
        $exports = array_keys(array_filter(['csv' => 'report.export.data', 'xlsx' => 'report.export.data', 'pdf' => 'report.export.pdf'], fn (string $permission): bool => $this->permissions->hasPermission($actor, $permission)));

        foreach (self::definitions() as $code => $definition) {
            if ($this->permissions->hasPermission($actor, $definition['permission'])) {
                $out[] = ['code' => $code, 'title' => $definition['title'], 'description' => $definition['description'], 'filters' => $definition['filters'], 'columns' => $definition['columns'], 'exports' => $exports];
            }
        }

        return $out;
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array{run_id: string, code: string, title: string, columns: list<array{key: string, label: string}>, rows: list<array<string, mixed>>, filters: array<string, mixed>}
     */
    public function run(string $code, array $filters, string $format, User $actor, ?string $requestId): array
    {
        $definition = self::definitions()[$code] ?? throw new BusinessValidationException('REPORT_UNKNOWN', 'Unknown report.', ['code' => array_keys(self::definitions())]);
        $this->authorization->authorize($actor, $definition['permission'], null, 'reporting');

        if (! in_array($format, self::FORMATS, true)) {
            throw new BusinessValidationException('REPORT_FORMAT_UNKNOWN', 'Unknown export format.', ['format' => self::FORMATS]);
        }

        if ($format === 'pdf') {
            $this->authorization->authorize($actor, 'report.export.pdf', null, 'reporting');
        } elseif ($format !== 'json') {
            $this->authorization->authorize($actor, 'report.export.data', null, 'reporting');
        }

        $filters = array_intersect_key($filters, array_flip($definition['filters']));
        $inScope = fn (?int $officeId): bool => $this->scope->allows($actor, $officeId);
        $officeFilter = isset($filters['office_code']) ? Office::query()->where('code', $filters['office_code'])->value('id') : null;

        if (isset($filters['office_code']) && $officeFilter === null) {
            throw new BusinessValidationException('OFFICE_UNKNOWN', 'Unknown office code.', ['office_code' => ['Not an office.']]);
        }

        $rows = match ($code) {
            'procurement_pipeline' => $this->pipeline($filters, $inScope, $officeFilter),
            'procurement_monitoring' => $this->monitoring($filters, $inScope, $officeFilter),
            'ppmp_app_variance' => $this->variance($filters, $inScope, $officeFilter),
            'budget_utilization' => $this->utilization($filters, $inScope, $officeFilter),
            'supplier_compliance' => $this->supplierCompliance($filters),
            'audit_trail' => $this->auditTrail($filters, $actor),
            'red_flags' => $this->redFlags($filters, $inScope, $officeFilter),
        };

        $run = ReportRun::query()->create(['id' => Ulid::generate()->toString(), 'report_code' => $code, 'filters' => $filters, 'format' => $format, 'row_count' => count($rows), 'run_by' => $actor->id, 'run_at' => $this->clock->now()]);
        $this->records->audit($actor, 'report.run', 'report_run', $run->id, null, null, ['report' => $code, 'format' => $format, 'filters' => $filters, 'row_count' => count($rows)], null, $requestId);

        return ['run_id' => $run->id, 'code' => $code, 'title' => $definition['title'], 'columns' => $definition['columns'], 'rows' => $rows, 'filters' => $filters];
    }

    /** @return list<array<string, mixed>> */
    public function history(User $actor, int $limit = 200): array
    {
        $this->authorization->authorize($actor, 'report.run_history.view', null, 'reporting');

        return ReportRun::query()->orderByDesc('run_at')->limit($limit)->get()->map(static fn (ReportRun $r): array => [
            'id' => $r->id, 'report' => $r->report_code, 'format' => $r->format, 'filters' => $r->filters, 'rows' => $r->row_count,
            'run_by' => User::query()->whereKey($r->run_by)->value('email'), 'run_at' => $r->run_at?->toIso8601String(),
        ])->all();
    }

    /* ------------------------------------------------------ Dashboards */

    /** @return array<string, mixed> */
    public function dashboard(User $actor, bool $management): array
    {
        $this->authorization->authorize($actor, $management ? 'dashboard.management.view' : 'dashboard.own.view', null, 'reporting');
        $inScope = fn (?int $officeId): bool => $this->scope->allows($actor, $officeId);
        $activities = ProcurementActivity::query()->with('workflowInstance')->get()->filter(fn ($a): bool => $inScope((int) $a->office_id));
        $byStage = $activities->groupBy(fn ($a): string => $a->workflowInstance->current_state)->map(fn ($group): array => ['count' => $group->count(), 'abc' => $group->reduce(fn (string $c, $a): string => bcadd($c, (string) $a->abc, 2), '0.00')])->all();
        // Awaiting your action: a record in your scope whose current state has a step your permissions allow.
        // Gates are not evaluated here; a blocked step still needs someone's attention.
        $queue = [];

        foreach (\App\Models\WorkflowInstance::query()->with('definition')->whereNotIn('current_state', ['approved', 'locked', 'closed', 'cancelled', 'failed', 'rejected', 'issued_recorded'])->limit(2000)->get() as $instance) {
            if (! $inScope((int) $instance->office_id)) {
                continue;
            }

            foreach ($instance->definition->schema()->transitionsFrom($instance->current_state) as $transition) {
                if (! in_array($transition->code, ['cancel', 'declare_failed', 'return', 'reject'], true) && $this->permissions->hasPermission($actor, $transition->permission)) {
                    $queue[$instance->entity_type] = ($queue[$instance->entity_type] ?? 0) + 1;
                    break;
                }
            }
        }

        $own = ['my_queue' => $queue, 'my_queue_total' => array_sum($queue)];

        if (! $management) {
            return $own;
        }

        return [
            ...$own,
            'activities_by_stage' => $byStage,
            'open_protests' => BidProtest::query()->where('status', '!=', 'resolved')->get()->filter(fn ($p): bool => $inScope((int) ProcurementActivity::query()->whereKey($p->procurement_activity_id)->value('office_id')))->count(),
            'suspended_activities' => $activities->whereNotNull('suspended_at')->count(),
            'overdue_dates' => count(array_filter($this->redFlags([], $inScope, null), static fn (array $f): bool => $f['flag'] === 'Overdue scheduled date')),
            'awards_this_year' => Award::query()->where('status', 'noa_issued')->whereYear('noa_issued_at', (int) $this->clock->now()->format('Y'))->count(),
            'contracts_by_status' => Contract::query()->get()->groupBy('status')->map->count()->all(),
        ];
    }

    /* --------------------------------------------------------- Reports */

    /** @return list<array<string, mixed>> */
    private function pipeline(array $filters, callable $inScope, ?int $officeFilter): array
    {
        $now = CarbonImmutable::instance($this->clock->now());

        return ProcurementActivity::query()->with('workflowInstance')->orderBy('business_number')->get()
            ->filter(fn ($a): bool => $inScope((int) $a->office_id) && ($officeFilter === null || (int) $a->office_id === $officeFilter)
                && (! isset($filters['fiscal_year']) || (int) $a->fiscal_year === (int) $filters['fiscal_year'])
                && (! isset($filters['category']) || $a->category === $filters['category'])
                && (! isset($filters['mode']) || $a->mode_code === $filters['mode'])
                && (! isset($filters['status']) || $a->workflowInstance->current_state === $filters['status']))
            ->map(function (ProcurementActivity $a) use ($now): array {
                $next = ProcurementCalendarEvent::query()->where('procurement_activity_id', $a->id)->where('status', 'scheduled')->where('planned_at', '>=', $now)->orderBy('planned_at')->first();

                return [
                    'reference' => $a->business_number, 'title' => $a->title, 'office' => Office::query()->whereKey($a->office_id)->value('code'), 'stage' => $a->workflowInstance->current_state,
                    'mode' => $a->mode_label, 'abc' => (string) $a->abc, 'bid_deadline' => $this->activities->eventAt($a, 'deadline')?->toIso8601String(),
                    'next_event' => $next?->label, 'next_event_at' => $next?->planned_at?->toIso8601String(), 'suspended' => $a->suspended_at !== null,
                ];
            })->values()->all();
    }

    /**
     * The GPPB PMR: one row per procurement activity of the fiscal year (and semester, by the month the
     * activity was opened), with the date of each activity from the records: calendar events held, the
     * bid opening, the evaluation and post-qualification transitions, the NOA, the last contract
     * signature, the NTP and the last accepted delivery.
     *
     * @return list<array<string, mixed>>
     */
    private function monitoring(array $filters, callable $inScope, ?int $officeFilter): array
    {
        $year = (int) ($filters['fiscal_year'] ?? $this->clock->now()->format('Y'));
        $semester = isset($filters['semester']) ? (int) $filters['semester'] : null;
        $day = static fn ($at): ?string => $at === null ? null : CarbonImmutable::parse($at)->setTimezone('Asia/Manila')->format('Y-m-d');

        return ProcurementActivity::query()->with('workflowInstance')->where('fiscal_year', $year)->orderBy('business_number')->get()
            ->filter(function ($a) use ($inScope, $officeFilter, $semester): bool {
                $month = (int) CarbonImmutable::parse($a->created_at)->setTimezone('Asia/Manila')->format('n');

                return $inScope((int) $a->office_id) && ($officeFilter === null || (int) $a->office_id === $officeFilter)
                    && ($semester === null || ($semester === 1 ? $month <= 6 : $month > 6));
            })
            ->map(function (ProcurementActivity $a) use ($day): array {
                $event = function (string $type) use ($a, $day): ?string {
                    $row = ProcurementCalendarEvent::query()->where('procurement_activity_id', $a->id)->where('type', $type)->where('status', '!=', 'cancelled')->orderBy('planned_at')->first();

                    return $day($row?->actual_at ?? ($row?->status === 'held' ? $row?->planned_at : null));
                };
                $transition = fn (string $code): ?string => $day(\App\Models\WorkflowTransitionHistory::query()->where('workflow_instance_id', $a->workflow_instance_id)->where('transition_code', $code)->orderByDesc('occurred_at')->value('occurred_at'));
                $opened = $day(\App\Models\BidOpening::query()->where('procurement_activity_id', $a->id)->value('opened_at'));
                $award = \App\Models\Award::query()->where('procurement_activity_id', $a->id)->orderByDesc('created_at')->first();
                $contract = \App\Models\Contract::query()->where('procurement_activity_id', $a->id)->first();
                $accepted = $contract === null ? null : \App\Models\ContractAcceptance::query()->whereIn('contract_delivery_id', \App\Models\ContractDelivery::query()->where('contract_id', $contract->id)->pluck('id'))->where('decision', 'accepted')->max('decided_at');
                $posted = \App\Models\ProcurementPosting::query()->where('procurement_activity_id', $a->id)->orderBy('posted_on')->value('posted_on');
                $fund = \App\Models\Caf::query()->whereKey($a->caf_id)->value('fund_id');

                return [
                    'reference' => $a->business_number, 'project' => $a->title, 'end_user' => Office::query()->whereKey($a->office_id)->value('name'),
                    // BPMS procures from the locked Final APP (Sec. 12.4), so no activity here is early procurement.
                    'early_procurement' => 'No', 'mode' => $a->mode_label,
                    'pre_procurement' => $event('pre_procurement'), 'posting' => $day($posted), 'prebid' => $event('prebid'),
                    'eligibility' => $opened, 'opening' => $opened, 'evaluation' => $transition('rank'), 'post_qualification' => $transition('recommend'),
                    'noa' => $day($award?->noa_issued_at), 'contract_signing' => $contract === null ? null : $day(\App\Models\ContractSignature::query()->where('contract_id', $contract->id)->max('signed_at')),
                    'ntp' => $day($contract?->ntp_issued_at), 'delivery' => $day($accepted),
                    'fund' => $fund === null ? null : \App\Models\Fund::query()->whereKey($fund)->value('title'),
                    'abc' => (string) $a->abc, 'contract_cost' => $contract === null ? null : (string) $contract->amount,
                    'remarks' => $a->workflowInstance->current_state,
                ];
            })->values()->all();
    }

    /** @return list<array<string, mixed>> */
    private function variance(array $filters, callable $inScope, ?int $officeFilter): array
    {
        $year = (int) ($filters['fiscal_year'] ?? $this->clock->now()->format('Y'));
        $indicative = AppVersion::query()->where('fiscal_year', $year)->whereNotNull('locked_at')->orderByDesc('version_number')->first();
        $final = \App\Application\Budget\FinalAppService::currentLocked($year);
        $amounts = [];

        foreach ($indicative === null ? [] : AppItem::query()->where('app_version_id', $indicative->id)->get() as $item) {
            $key = (string) ($item->project_proposal_id ?? $item->id);
            $amounts[$key]['indicative'] = bcadd($amounts[$key]['indicative'] ?? '0.00', (string) ($item->abc ?? $item->amount), 2);
            $amounts[$key]['office'] = (int) $item->office_id;
            $amounts[$key]['project'] = $item->description;
        }

        foreach ($final === null ? [] : FinalAppItem::query()->where('final_app_id', $final->id)->get() as $item) {
            $key = (string) ($item->project_proposal_id ?? $item->id);
            $amounts[$key]['final'] = bcadd($amounts[$key]['final'] ?? '0.00', (string) $item->abc, 2);
            $amounts[$key]['office'] ??= (int) $item->office_id;
            $amounts[$key]['project'] ??= $item->description;
        }

        $rows = [];

        foreach ($amounts as $row) {
            if (! $inScope($row['office']) || ($officeFilter !== null && $row['office'] !== $officeFilter)) {
                continue;
            }

            $ind = $row['indicative'] ?? null;
            $fin = $row['final'] ?? null;
            $rows[] = [
                'project' => $row['project'], 'office' => Office::query()->whereKey($row['office'])->value('code'), 'indicative_amount' => $ind, 'final_amount' => $fin,
                'change' => $ind !== null && $fin !== null ? bcsub($fin, $ind, 2) : null,
                'variance' => match (true) { $ind === null => 'added', $fin === null => 'dropped', bccomp($ind, $fin, 2) === 0 => 'unchanged', default => 'changed' },
            ];
        }

        return $rows;
    }

    /** @return list<array<string, mixed>> */
    private function utilization(array $filters, callable $inScope, ?int $officeFilter): array
    {
        $year = (int) ($filters['fiscal_year'] ?? $this->clock->now()->format('Y'));
        $pairs = FundLedgerEntry::query()->where('fiscal_year', $year)->get(['office_id', 'fund_id'])->map(static fn ($e): string => $e->office_id.'|'.$e->fund_id)->unique();
        $rows = [];

        foreach ($pairs as $pair) {
            [$officeId, $fundId] = explode('|', $pair);
            $officeId = (int) $officeId;

            if (! $inScope($officeId) || ($officeFilter !== null && $officeId !== $officeFilter)) {
                continue;
            }

            $sum = fn (array $types): string => $this->balances->sum(FundLedgerEntry::query()->where('fiscal_year', $year)->where('office_id', $officeId)->where('fund_id', $fundId)->whereIn('entry_type', $types)->pluck('amount')->all());
            $cafIds = Caf::query()->where('division_id', $officeId)->where('fund_id', $fundId)->where('fiscal_year', $year)->pluck('purchase_request_id');
            $contracts = Contract::query()->whereIn('procurement_activity_id', ProcurementActivity::query()->whereIn('purchase_request_id', $cafIds)->pluck('id'))->pluck('id');
            $paid = ContractPayment::query()->whereIn('contract_id', $contracts)->where('status', 'paid_recorded')->pluck('amount')->reduce(static fn (string $c, $a): string => bcadd($c, (string) $a, 2), '0.00');

            $rows[] = [
                'division' => Office::query()->whereKey($officeId)->value('code'), 'fund' => Fund::query()->whereKey($fundId)->value('title'),
                'allocated' => $this->balances->allocatedToDivision($year, $officeId, $fundId),
                'reserved' => $sum([ProcurementLedger::RESERVATION, ProcurementLedger::RESERVATION_RELEASE]),
                'committed' => $sum([ProcurementLedger::COMMITMENT, ProcurementLedger::COMMITMENT_RELEASE]),
                'available' => $this->ledger->available($year, $officeId, $fundId),
                'payments_recorded' => $paid,
            ];
        }

        return $rows;
    }

    /** @return list<array<string, mixed>> */
    private function supplierCompliance(array $filters): array
    {
        $within = max(0, min(365, (int) ($filters['within_days'] ?? 30)));
        $limit = CarbonImmutable::instance($this->clock->now())->setTimezone('Asia/Manila')->addDays($within)->toDateString();

        return Supplier::query()->orderBy('legal_name')->get()
            ->filter(static fn (Supplier $s): bool => ! isset($filters['status']) || $s->status === $filters['status'])
            ->map(function (Supplier $s) use ($limit): array {
                $expiring = $s->documents()->whereNotNull('valid_until')->where('valid_until', '<=', $limit)->where('valid_until', '>=', $this->clock->now()->format('Y-m-d'))
                    ->whereNotIn('id', \App\Models\SupplierDocument::query()->whereNotNull('supersedes_id')->select('supersedes_id'))->get()
                    ->map(static fn ($d): string => $d->document_type.' ('.$d->valid_until?->format('Y-m-d').')')->all();

                return ['supplier' => $s->legal_name, 'number' => $s->business_number, 'status' => $s->status, 'eligibility' => $s->eligibility_status, 'problems' => $this->suppliers->documentProblems($s, true), 'expiring' => $expiring];
            })->values()->all();
    }

    /** @return list<array<string, mixed>> */
    private function auditTrail(array $filters, User $actor): array
    {
        $query = AuditEvent::query()->orderBy('sequence');

        if (isset($filters['date_from'])) {
            // Dates are Manila days; occurred_at is the application time (created_at is the database clock).
            $query->where('occurred_at', '>=', CarbonImmutable::parse($filters['date_from'], 'Asia/Manila')->startOfDay()->utc());
        }

        if (isset($filters['date_to'])) {
            $query->where('occurred_at', '<=', CarbonImmutable::parse($filters['date_to'], 'Asia/Manila')->endOfDay()->utc());
        }

        foreach (['entity_type', 'entity_id', 'action'] as $field) {
            if (isset($filters[$field])) {
                $query->where($field, $filters[$field]);
            }
        }

        if ($query->clone()->count() > 20000) {
            throw new BusinessValidationException('REPORT_TOO_LARGE', 'More than 20,000 events match. Narrow the period or the record.', ['date_from' => ['Narrow the filters.']]);
        }

        $names = [];
        $nameOf = static function (AuditEvent $e) use (&$names): ?string {
            if ($e->actor_type !== 'internal_user' || $e->actor_id === null) {
                return null;
            }

            return $names[$e->actor_id] ??= \App\Models\User::query()->whereKey($e->actor_id)->value('name');
        };

        return $query->get()->filter(fn (AuditEvent $e): bool => $e->office_id === null || $this->scope->allows($actor, (int) $e->office_id))
            ->map(static fn (AuditEvent $e): array => [
                'sequence' => $e->sequence, 'at' => $e->occurred_at?->toIso8601String(), 'actor_type' => $e->actor_type, 'actor_id' => $e->actor_id, 'actor_name' => $nameOf($e),
                'action' => $e->action, 'entity_type' => $e->entity_type, 'entity_id' => $e->entity_id, 'reason' => $e->reason, 'hash' => $e->event_hash,
            ])->values()->all();
    }

    /** @return list<array<string, mixed>> */
    private function redFlags(array $filters, callable $inScope, ?int $officeFilter): array
    {
        $now = CarbonImmutable::instance($this->clock->now());
        $policy = $this->policies->activeVersion('reports.red_flags');
        $rules = $policy === null ? [] : $this->policies->rules($policy);
        $cafDays = isset($rules['caf_pending_days']) ? (int) $rules['caf_pending_days'] : null;
        $flags = [];
        $activityOk = function (ProcurementActivity $a) use ($inScope, $officeFilter, $filters): bool {
            return $inScope((int) $a->office_id) && ($officeFilter === null || (int) $a->office_id === $officeFilter) && (! isset($filters['fiscal_year']) || (int) $a->fiscal_year === (int) $filters['fiscal_year']);
        };
        $office = static fn (?int $id): ?string => $id === null ? null : Office::query()->whereKey($id)->value('code');

        foreach (ProcurementActivity::query()->with('workflowInstance')->get() as $a) {
            if (! $activityOk($a)) {
                continue;
            }

            foreach (ProcurementCalendarEvent::query()->where('procurement_activity_id', $a->id)->where('status', 'scheduled')->where('planned_at', '<', $now)->get() as $event) {
                if (in_array($a->workflowInstance->current_state, ['closed', 'cancelled', 'failed'], true)) {
                    break;
                }

                $flags[] = ['flag' => 'Overdue scheduled date', 'record' => $a->business_number, 'detail' => $event->label.' was planned and is not marked done', 'since' => $event->planned_at?->toIso8601String(), 'office' => $office((int) $a->office_id)];
            }

            if ($a->suspended_at !== null) {
                $flags[] = ['flag' => 'Suspended activity', 'record' => $a->business_number, 'detail' => (string) $a->suspend_reason, 'since' => $a->suspended_at->toIso8601String(), 'office' => $office((int) $a->office_id)];
            }

            foreach (BidProtest::query()->where('procurement_activity_id', $a->id)->where('status', '!=', 'resolved')->get() as $protest) {
                $flags[] = ['flag' => 'Unresolved protest', 'record' => $a->business_number, 'detail' => $protest->business_number.': '.$protest->contested_decision, 'since' => $protest->filed_at?->toIso8601String(), 'office' => $office((int) $a->office_id)];
            }

            foreach (Award::query()->where('procurement_activity_id', $a->id)->whereNotNull('conflict_check')->get() as $award) {
                foreach (array_filter($award->conflict_check, static fn (array $i): bool => $i['answer'] === 'flagged') as $item) {
                    $flags[] = ['flag' => 'Conflict check flagged', 'record' => $a->business_number, 'detail' => $item['item'], 'since' => $award->conflict_checked_at?->toIso8601String(), 'office' => $office((int) $a->office_id)];
                }
            }

            foreach (ProcurementAssignmentDeclaration::query()->whereIn('procurement_assignment_id', $a->assignments()->pluck('id'))->where('declaration', 'conflict')->get() as $declaration) {
                $flags[] = ['flag' => 'Conflict of interest declared', 'record' => $a->business_number, 'detail' => $declaration->statement, 'since' => $declaration->declared_at?->toIso8601String(), 'office' => $office((int) $a->office_id)];
            }
        }

        foreach (Caf::query()->where('status', 'prepared')->get() as $caf) {
            if (! $inScope((int) $caf->office_id) || ($officeFilter !== null && (int) $caf->division_id !== $officeFilter && (int) $caf->office_id !== $officeFilter)) {
                continue;
            }

            $age = (int) CarbonImmutable::parse($caf->prepared_at)->diffInDays($now);

            if ($cafDays === null || $age >= $cafDays) {
                $flags[] = ['flag' => 'CAF prepared, not issued', 'record' => (string) $caf->id, 'detail' => $age.' day(s) since preparation', 'since' => $caf->prepared_at?->toIso8601String(), 'office' => $office((int) $caf->office_id)];
            }
        }

        foreach (ContractMilestone::query()->where('due_on', '<', $now->setTimezone('Asia/Manila')->toDateString())->where('status', '!=', 'accepted')->get() as $milestone) {
            $contract = Contract::query()->find($milestone->contract_id);
            $activity = $contract === null ? null : ProcurementActivity::query()->find($contract->procurement_activity_id);

            if ($activity !== null && $activityOk($activity)) {
                $flags[] = ['flag' => 'Contract milestone overdue', 'record' => $contract->business_number, 'detail' => $milestone->title, 'since' => $milestone->due_on?->format('Y-m-d'), 'office' => $office((int) $activity->office_id)];
            }
        }

        foreach (\App\Models\SupplierDocument::query()->whereNotNull('valid_until')->where('valid_until', '<', $now->setTimezone('Asia/Manila')->toDateString())
            ->whereNotIn('id', \App\Models\SupplierDocument::query()->whereNotNull('supersedes_id')->select('supersedes_id'))->get() as $document) {
            $supplier = Supplier::query()->find($document->supplier_id);

            if ($supplier !== null && $supplier->status === 'approved') {
                $flags[] = ['flag' => 'Expired supplier document', 'record' => (string) $supplier->business_number, 'detail' => $supplier->legal_name.': '.$document->document_type, 'since' => $document->valid_until?->format('Y-m-d'), 'office' => null];
            }
        }

        return $flags;
    }
}
