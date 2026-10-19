<?php

declare(strict_types=1);

namespace App\Application\Budget;

use App\Application\Audit\AuditEventRecorder;
use App\Application\Identity\AuthorizationPipeline;
use App\Application\Planning\ProposalPlanData;
use App\Application\Policy\NumberGenerator;
use App\Domain\Audit\AuditRecord;
use App\Models\FinalPpmp;
use App\Models\Fund;
use App\Models\FundAllocation;
use App\Models\FundAllocationLine;
use App\Models\FundLedgerEntry;
use App\Models\Office;
use App\Models\User;
use App\Models\WorkflowDefinition;
use App\Models\WorkflowInstance;
use App\Support\Api\Concurrency\OptimisticLock;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;
use Illuminate\Support\Facades\DB;

/**
 * FR-BUD-002/003. A division allocation draws amounts from one or more
 * recorded funds. Confirmation writes fund ledger entries under a lock on
 * the funds, so an allocation can never put more in force than a fund has
 * left. A confirmed allocation is changed only by a revision with a reason;
 * the confirmed amounts stay in force until the revision is confirmed.
 */
final class AllocationService
{
    public const WORKFLOW = 'budget.allocation';

    public function __construct(
        private readonly AuthorizationPipeline $authorization,
        private readonly AuditEventRecorder $auditRecorder,
        private readonly NumberGenerator $numbers,
        private readonly BudgetBalances $balances,
        private readonly ProposalPlanData $offices,
        private readonly Clock $clock,
    ) {}

    /**
     * @param  array{title: string, kind?: string, purpose?: ?string, requested_amount?: string|float|null}  $details
     * @param  list<array{fund_id: string, amount: string|float}>  $lines
     */
    public function create(int $fiscalYear, int $divisionId, array $details, array $lines, User $actor, ?string $requestId): FundAllocation
    {
        $this->authorization->authorize($actor, 'budget.allocation.create', $this->offices->rootId(), 'budget');

        if (! $this->offices->isDivision($divisionId)) {
            throw new BusinessValidationException('ALLOCATION_NOT_A_DIVISION', 'Allocations are made to divisions directly under the agency.', ['office' => ['Choose a division.']]);
        }

        return DB::transaction(function () use ($fiscalYear, $divisionId, $details, $lines, $actor, $requestId): FundAllocation {
            // No row lock on the office: audit entries refer to it from another connection.
            $division = Office::query()->findOrFail($divisionId);
            $definition = WorkflowDefinition::query()->where('code', self::WORKFLOW)->where('status', 'active')->orderByDesc('version')->firstOrFail();
            $id = Ulid::generate()->toString();

            $instance = WorkflowInstance::query()->create([
                'id' => Ulid::generate()->toString(),
                'workflow_definition_id' => $definition->id,
                'definition_version' => $definition->version,
                'entity_type' => 'fund_allocation',
                'entity_id' => $id,
                'current_state' => $definition->schema()->initialState,
                'office_id' => $divisionId,
                'record_version' => 1,
            ]);

            $allocation = FundAllocation::query()->create([
                'id' => $id,
                'fiscal_year' => $fiscalYear,
                'office_id' => $divisionId,
                // Counted per fiscal year and division by the concurrency-safe generator.
                'business_number' => $this->numbers->next('budget.allocation', ['fiscal_year' => $fiscalYear.'-'.$division->code]),
                'title' => $details['title'],
                'kind' => $details['kind'] ?? 'annual',
                'purpose' => $details['purpose'] ?? null,
                'requested_amount' => $details['requested_amount'] ?? $this->balances->sum(array_column($lines, 'amount')),
                'workflow_instance_id' => $instance->id,
                'created_by' => $actor->id,
                'record_version' => 1,
            ]);

            $this->replaceLines($allocation, $fiscalYear, $lines);
            $this->audit($actor, 'budget.allocation.drafted', $allocation, null, ['lines' => $lines], null, $requestId);

            return $this->find($allocation->id);
        });
    }

    /**
     * Changes the amounts of a draft allocation or one under revision.
     *
     * @param  array<string, mixed>  $details
     * @param  list<array{fund_id: string, amount: string|float}>  $lines
     */
    public function update(FundAllocation $allocation, array $details, array $lines, User $actor, ?string $requestId, ?string $ifMatch): FundAllocation
    {
        $this->authorization->authorize($actor, 'budget.allocation.create', $this->offices->rootId(), 'budget');

        return DB::transaction(function () use ($allocation, $details, $lines, $actor, $requestId, $ifMatch): FundAllocation {
            $locked = FundAllocation::query()->with('workflowInstance')->whereKey($allocation->id)->lockForUpdate()->firstOrFail();
            OptimisticLock::assertMatch((int) $locked->record_version, $ifMatch);

            if (! in_array($locked->workflowInstance->current_state, ['draft', 'revision'], true)) {
                throw new BusinessValidationException('ALLOCATION_NOT_EDITABLE', 'Only a draft allocation, or one under revision, can be changed.', ['allocation' => ['Open a revision first.']]);
            }

            $old = $locked->lines()->get(['fund_id', 'amount'])->toArray();
            $locked->fill(array_intersect_key($details, array_flip(['title', 'kind', 'purpose', 'requested_amount'])));
            $locked->record_version = (int) $locked->record_version + 1;
            $locked->save();

            $this->replaceLines($locked, (int) $locked->fiscal_year, $lines);
            $this->audit($actor, 'budget.allocation.updated', $locked, ['lines' => $old], ['lines' => $lines], null, $requestId);

            return $this->find($locked->id);
        });
    }

    /**
     * Problems that stop the allocation from being submitted or confirmed.
     * Checked by the workflow gate, and again under lock on confirmation.
     *
     * @return list<string>
     */
    public function problems(FundAllocation $allocation): array
    {
        $lines = $allocation->lines()->get();
        $problems = [];

        if (! $lines->contains(static fn (FundAllocationLine $line): bool => bccomp((string) $line->amount, '0', 2) > 0)) {
            return ['Add at least one fund line with an amount.'];
        }

        $plan = $this->approvedPlanByFund((int) $allocation->fiscal_year, (int) $allocation->office_id);

        foreach ($lines as $line) {
            $fund = Fund::query()->find($line->fund_id);

            if ($fund === null || $fund->status !== 'recorded' || (int) $fund->fiscal_year !== (int) $allocation->fiscal_year) {
                $problems[] = 'Every fund line must draw on a recorded fund of FY '.$allocation->fiscal_year.'.';

                continue;
            }

            $held = $this->balances->heldByAllocation($allocation->id, $fund->id);
            $room = bcadd($this->balances->fundUnallocated($fund), $held, 2);

            if (bccomp((string) $line->amount, $room, 2) > 0) {
                $problems[] = sprintf('The %s line (%s) exceeds what the fund has left (%s). Allocations never exceed authorised funds.', $fund->title, number_format((float) $line->amount, 2), number_format((float) $room, 2));
            }

            $planned = $plan[$fund->id] ?? '0.00';
            $divisionAfter = bcadd(bcsub($this->balances->allocatedToDivision((int) $allocation->fiscal_year, (int) $allocation->office_id, $fund->id), $held, 2), (string) $line->amount, 2);

            if (bccomp($divisionAfter, $planned, 2) < 0) {
                $problems[] = sprintf('The division\'s approved Final PPMP charges %s to %s. The allocation cannot go below the approved plan; revise the Final PPMP first.', number_format((float) $planned, 2), $fund->title);
            }
        }

        return $problems;
    }

    /**
     * Runs inside the confirm transition. Locks the funds, checks again and
     * writes the ledger entries that put the amounts in force.
     */
    public function postConfirmation(FundAllocation $allocation, User $actor, ?string $requestId): void
    {
        $lines = $allocation->lines()->get()->keyBy('fund_id');
        $heldFunds = FundLedgerEntry::query()->where('fund_allocation_id', $allocation->id)->distinct()->pluck('fund_id')->all();
        $fundIds = array_values(array_unique([...$lines->keys()->all(), ...$heldFunds]));
        sort($fundIds);

        $funds = Fund::query()->whereIn('id', $fundIds)->orderBy('id')->lockForUpdate()->get()->keyBy('id');

        $problems = $this->problems($allocation);

        if ($problems !== []) {
            throw new BusinessValidationException('ALLOCATION_EXCEEDS_FUNDS', 'The allocation cannot be confirmed.', ['allocation' => $problems]);
        }

        $now = $this->clock->now();
        $posted = [];

        foreach ($fundIds as $fundId) {
            $held = $this->balances->heldByAllocation($allocation->id, $fundId);
            $target = bcadd((string) ($lines->get($fundId)?->amount ?? '0'), '0', 2);
            $delta = bcsub($target, $held, 2);

            if (bccomp($delta, '0', 2) === 0) {
                continue;
            }

            $fund = $funds->get($fundId);
            $entry = FundLedgerEntry::query()->create([
                'id' => Ulid::generate()->toString(),
                'entry_number' => $this->numbers->next('budget.ledger', ['fiscal_year' => (string) $allocation->fiscal_year]),
                'fiscal_year' => $allocation->fiscal_year,
                'fund_id' => $fundId,
                'office_id' => $allocation->office_id,
                'fund_allocation_id' => $allocation->id,
                'entry_type' => bccomp($held, '0', 2) === 0 ? 'allocation' : 'allocation_adjustment',
                'amount' => $delta,
                'fund_unallocated_before' => $this->balances->fundUnallocated($fund),
                'description' => sprintf('%s — %s', $allocation->business_number, $fund->title),
                'posted_by' => $actor->id,
                'posted_at' => $now,
            ]);
            $posted[] = ['entry' => $entry->entry_number, 'fund_id' => $fundId, 'amount' => $delta];
        }

        $allocation->confirmed_lines = $lines->map(static fn (FundAllocationLine $line): array => ['fundId' => $line->fund_id, 'amount' => (string) $line->amount])->values()->all();
        $allocation->confirmed_amount = $this->balances->sum($lines->pluck('amount')->all());
        $allocation->confirmed_by = $actor->id;
        $allocation->confirmed_at = $now;
        $allocation->record_version = (int) $allocation->record_version + 1;
        $allocation->save();

        $this->audit($actor, 'budget.allocation.ledger_posted', $allocation, null, ['entries' => $posted, 'confirmed_amount' => $allocation->confirmed_amount], null, $requestId);
    }

    public function find(string $id): FundAllocation
    {
        return FundAllocation::query()->with(['lines', 'workflowInstance.definition'])->findOrFail($id);
    }

    /** @return array<string, string> fund id => amount charged by the division's current approved Final PPMP */
    public function approvedPlanByFund(int $fiscalYear, int $divisionId): array
    {
        $ppmp = FinalPpmpService::currentApproved($fiscalYear, $divisionId);

        if ($ppmp === null) {
            return [];
        }

        $totals = [];

        foreach ($ppmp->items as $item) {
            if ($item->fund_id !== null) {
                $totals[$item->fund_id] = bcadd($totals[$item->fund_id] ?? '0.00', (string) $item->amount, 2);
            }
        }

        return $totals;
    }

    /** @param  list<array{fund_id: string, amount: string|float}>  $lines */
    private function replaceLines(FundAllocation $allocation, int $fiscalYear, array $lines): void
    {
        $seen = [];

        foreach ($lines as $line) {
            if (isset($seen[$line['fund_id']])) {
                throw new BusinessValidationException('ALLOCATION_DUPLICATE_FUND', 'Each fund can appear only once in an allocation.', ['lines' => ['Combine the amounts of the same fund.']]);
            }

            $seen[$line['fund_id']] = true;

            if (! Fund::query()->whereKey($line['fund_id'])->where('fiscal_year', $fiscalYear)->exists()) {
                throw new BusinessValidationException('ALLOCATION_FUND_UNKNOWN', 'A fund line refers to a fund of another fiscal year, or to no fund.', ['lines' => ['Choose a fund of FY '.$fiscalYear.'.']]);
            }
        }

        $allocation->lines()->delete();

        foreach ($lines as $line) {
            $allocation->lines()->create(['fund_id' => $line['fund_id'], 'amount' => $line['amount']]);
        }
    }

    /**
     * @param  array<string, mixed>|null  $old
     * @param  array<string, mixed>  $new
     */
    private function audit(User $actor, string $action, FundAllocation $allocation, ?array $old, array $new, ?string $reason, ?string $requestId): void
    {
        $this->auditRecorder->record(new AuditRecord(
            actorType: 'internal_user',
            actorId: (string) $actor->id,
            action: $action,
            entityType: 'fund_allocation',
            entityId: $allocation->id,
            officeId: $allocation->office_id,
            oldData: $old,
            newData: $new,
            reason: $reason,
            requestId: $requestId,
        ));
    }
}
