<?php

declare(strict_types=1);

namespace App\Application\Budget;

use App\Models\Fund;
use App\Models\FundLedgerEntry;

/**
 * Balances read from the fund ledger, the record of every amount that left
 * a fund. Allocation entries carry the amount put in force for a division;
 * a revision posts the difference. Nothing is kept as a running total.
 */
final class BudgetBalances
{
    public const ALLOCATION_TYPES = ['allocation', 'allocation_adjustment'];

    /** Amount of a fund not yet put in force for any division. */
    public function fundUnallocated(Fund $fund): string
    {
        return bcsub(bcadd((string) $fund->amount, '0', 2), $this->allocatedFromFund($fund->id), 2);
    }

    public function allocatedFromFund(string $fundId): string
    {
        return $this->sum(FundLedgerEntry::query()->where('fund_id', $fundId)->whereIn('entry_type', self::ALLOCATION_TYPES)->pluck('amount')->all());
    }

    /** Amount in force for a division, for one fund or all funds of the year. */
    public function allocatedToDivision(int $fiscalYear, int $divisionId, ?string $fundId = null): string
    {
        $query = FundLedgerEntry::query()
            ->where('fiscal_year', $fiscalYear)
            ->where('office_id', $divisionId)
            ->whereIn('entry_type', self::ALLOCATION_TYPES);

        if ($fundId !== null) {
            $query->where('fund_id', $fundId);
        }

        return $this->sum($query->pluck('amount')->all());
    }

    /** Amount one allocation currently holds on a fund. */
    public function heldByAllocation(string $allocationId, string $fundId): string
    {
        return $this->sum(FundLedgerEntry::query()->where('fund_allocation_id', $allocationId)->where('fund_id', $fundId)->pluck('amount')->all());
    }

    /** @param  list<string|int|float>  $amounts */
    public function sum(array $amounts): string
    {
        return array_reduce($amounts, static fn (string $carry, $amount): string => bcadd($carry, (string) $amount, 2), '0.00');
    }
}
