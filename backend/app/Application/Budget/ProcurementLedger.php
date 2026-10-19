<?php

declare(strict_types=1);

namespace App\Application\Budget;

use App\Application\Policy\NumberGenerator;
use App\Models\Fund;
use App\Models\FundLedgerEntry;
use App\Models\User;
use App\Support\Api\Exceptions\BusinessValidationException;
use App\Support\Clock;
use App\Support\Ulid;

/**
 * Purchase Request reservations and CAF commitments against a division's
 * allocation on one fund (FR-BUD-006). Entries are append-only: a release is
 * a negative entry, never an edit. Callers run inside their transaction; the
 * fund row is locked so two approvals cannot both spend the last peso.
 */
final class ProcurementLedger
{
    public const RESERVATION = 'pr_reservation';

    public const RESERVATION_RELEASE = 'pr_reservation_release';

    public const COMMITMENT = 'caf_commitment';

    public const COMMITMENT_RELEASE = 'caf_commitment_release';

    public const USE_TYPES = [self::RESERVATION, self::RESERVATION_RELEASE, self::COMMITMENT, self::COMMITMENT_RELEASE];

    public function __construct(
        private readonly BudgetBalances $balances,
        private readonly NumberGenerator $numbers,
        private readonly Clock $clock,
    ) {}

    /** Amount of the division's allocation on the fund not yet reserved or committed. */
    public function available(int $fiscalYear, int $divisionId, string $fundId): string
    {
        return bcsub($this->balances->allocatedToDivision($fiscalYear, $divisionId, $fundId), $this->used($fiscalYear, $divisionId, $fundId), 2);
    }

    public function used(int $fiscalYear, int $divisionId, string $fundId): string
    {
        return $this->balances->sum(FundLedgerEntry::query()
            ->where('fiscal_year', $fiscalYear)->where('office_id', $divisionId)->where('fund_id', $fundId)
            ->whereIn('entry_type', self::USE_TYPES)->pluck('amount')->all());
    }

    /** Net amount currently held by a PR (reservation) or a CAF (commitment). */
    public function heldBy(string $column, string $id, array $types): string
    {
        return $this->balances->sum(FundLedgerEntry::query()->where($column, $id)->whereIn('entry_type', $types)->pluck('amount')->all());
    }

    public function post(string $type, int $fiscalYear, string $fundId, int $divisionId, string $amount, string $description, User $actor, ?string $purchaseRequestId, ?string $cafId): FundLedgerEntry
    {
        $fund = Fund::query()->whereKey($fundId)->lockForUpdate()->firstOrFail();

        if (bccomp($amount, '0', 2) > 0 && in_array($type, [self::RESERVATION, self::COMMITMENT], true)) {
            $available = $this->available($fiscalYear, $divisionId, $fundId);

            // A commitment converts the PR's own reservation, released just before it.
            if (bccomp($amount, $available, 2) > 0) {
                throw new BusinessValidationException('ALLOCATION_INSUFFICIENT', sprintf('Only %s remains of the division\'s allocation on %s.', number_format((float) $available, 2), $fund->title), ['amount' => ['The amount exceeds the remaining allocation.']]);
            }
        }

        return FundLedgerEntry::query()->create([
            'id' => Ulid::generate()->toString(),
            'entry_number' => $this->numbers->next('budget.ledger', ['fiscal_year' => (string) $fiscalYear]),
            'fiscal_year' => $fiscalYear,
            'fund_id' => $fundId,
            'office_id' => $divisionId,
            'fund_allocation_id' => null,
            'entry_type' => $type,
            'amount' => $amount,
            'fund_unallocated_before' => $this->balances->fundUnallocated($fund),
            'description' => $description,
            'posted_by' => $actor->id,
            'posted_at' => $this->clock->now(),
            'purchase_request_id' => $purchaseRequestId,
            'caf_id' => $cafId,
        ]);
    }
}
