import { compareAmounts, multiplyAmount, subtractAmounts, sumAmounts, toCentavos, fromCentavos } from "@/lib/decimal";
import { DIVISION_IDS } from "./constants";
import type { Allocation, AllocationLine, Caf, Fund, LedgerEntry, PpmpItem } from "./types";

/**
 * Pure balance calculations over the reservation ledger (docs/diagrams/02).
 * Available = allocated (confirmed, in force) − committed − reserved.
 * All arithmetic goes through integer centavos.
 */

export type Balance = {
  allocated: string;
  reserved: string;
  committed: string;
  available: string;
};

const ZERO_BALANCE: Balance = { allocated: "0.00", reserved: "0.00", committed: "0.00", available: "0.00" };

export function sumLines(lines: AllocationLine[] | null | undefined, fundId?: string): string {
  return sumAmounts((lines ?? []).filter((line) => !fundId || line.fundId === fundId).map((line) => line.amount));
}

/** Amount in force for a division (and optionally one fund), from confirmed allocation lines. */
export function allocatedInForce(allocations: Allocation[], fiscalYear: number, divisionId?: string, fundId?: string, excludeId?: string): string {
  return sumAmounts(
    allocations
      .filter((allocation) => allocation.fiscalYear === fiscalYear && allocation.id !== excludeId && (!divisionId || allocation.officeId === divisionId))
      .map((allocation) => sumLines(allocation.confirmedLines, fundId)),
  );
}

/** Reserved and committed totals from the ledger. */
export function ledgerBuckets(entries: LedgerEntry[], filter: { fiscalYear?: number; divisionId?: string; fundId?: string; prId?: string }): { reserved: string; committed: string } {
  let reserved = BigInt(0);
  let committed = BigInt(0);

  for (const entry of entries) {
    if (filter.fiscalYear !== undefined && entry.fiscalYear !== filter.fiscalYear) continue;
    if (filter.divisionId && entry.divisionId !== filter.divisionId) continue;
    if (filter.fundId && entry.fundId !== filter.fundId) continue;
    if (filter.prId && entry.prId !== filter.prId) continue;

    const amount = toCentavos(entry.amount);

    switch (entry.type) {
      case "reservation":
        reserved += amount;
        break;
      case "commitment":
        reserved -= amount;
        committed += amount;
        break;
      case "reversal":
        committed -= amount;
        reserved += amount;
        break;
      case "release":
        committed -= amount;
        break;
    }
  }

  return { reserved: fromCentavos(reserved), committed: fromCentavos(committed) };
}

export function balanceFor(allocations: Allocation[], entries: LedgerEntry[], fiscalYear: number, divisionId?: string, fundId?: string): Balance {
  const allocated = allocatedInForce(allocations, fiscalYear, divisionId, fundId);
  const { reserved, committed } = ledgerBuckets(entries, { fiscalYear, divisionId, fundId });

  return { allocated, reserved, committed, available: subtractAmounts(subtractAmounts(allocated, committed), reserved) };
}

export type DivisionBalance = Balance & { divisionId: string; byFund: Array<Balance & { fundId: string }> };

export function divisionBalances(allocations: Allocation[], entries: LedgerEntry[], funds: Fund[], fiscalYear: number): DivisionBalance[] {
  const yearFunds = funds.filter((fund) => fund.fiscalYear === fiscalYear);

  return DIVISION_IDS.map((divisionId) => ({
    divisionId,
    ...balanceFor(allocations, entries, fiscalYear, divisionId),
    byFund: yearFunds.map((fund) => ({ fundId: fund.id, ...balanceFor(allocations, entries, fiscalYear, divisionId, fund.id) })),
  }));
}

export function totalBalance(rows: Balance[]): Balance {
  if (rows.length === 0) {
    return ZERO_BALANCE;
  }

  return {
    allocated: sumAmounts(rows.map((row) => row.allocated)),
    reserved: sumAmounts(rows.map((row) => row.reserved)),
    committed: sumAmounts(rows.map((row) => row.committed)),
    available: sumAmounts(rows.map((row) => row.available)),
  };
}

/** Appropriation not yet distributed to divisions. */
export function fundUnallocated(fund: Fund, allocations: Allocation[], excludeAllocationId?: string): string {
  const drawn = sumAmounts(
    allocations.filter((allocation) => allocation.id !== excludeAllocationId).map((allocation) => sumLines(allocation.confirmedLines, fund.id)),
  );

  return subtractAmounts(fund.amount, drawn);
}

export function fundDrawn(fund: Fund, allocations: Allocation[]): string {
  return sumAmounts(allocations.map((allocation) => sumLines(allocation.confirmedLines, fund.id)));
}

/** Net amount still held as a reservation for one PR (not yet committed). */
export function reservedForPr(entries: LedgerEntry[], prId: string, fundId?: string): string {
  return ledgerBuckets(entries, { prId, fundId }).reserved;
}

export function maxAmount(a: string, b: string): string {
  return compareAmounts(a, b) >= 0 ? a : b;
}

export function itemAmount(quantity: number, unitCost: string): string {
  return multiplyAmount(unitCost, quantity);
}

export function itemsTotal(items: PpmpItem[], fundId?: string): string {
  return sumAmounts(items.filter((item) => !fundId || item.fundId === fundId).map((item) => item.amount));
}

/** Net amount still committed on one CAF (commitments less reversals and releases). */
export function committedForCaf(entries: LedgerEntry[], cafId: string): string {
  let committed = BigInt(0);

  for (const entry of entries) {
    if (entry.cafId !== cafId) continue;

    if (entry.type === "commitment") committed += toCentavos(entry.amount);
    if (entry.type === "reversal" || entry.type === "release") committed -= toCentavos(entry.amount);
  }

  return fromCentavos(committed);
}

/** Next allocation number for a division (ALLOC-2026-MS-03). */
export function nextAllocationNumber(allocations: Allocation[], fiscalYear: number, code: string): string {
  const prefix = `ALLOC-${fiscalYear}-${code}-`;
  const highest = allocations.reduce((max, allocation) => {
    const value = allocation.number.startsWith(prefix) ? Number(allocation.number.slice(prefix.length)) : 0;

    return Number.isFinite(value) && value > max ? value : max;
  }, 0);

  return `${prefix}${String(highest + 1).padStart(2, "0")}`;
}

/** Next CAF number for the fiscal year. The format is pending BRHMC confirmation (question B1). */
export function nextCafNumber(cafs: Caf[], fiscalYear: number): string {
  const prefix = `CAF-${fiscalYear}-`;
  const highest = cafs.reduce((max, caf) => {
    if (!caf.number?.startsWith(prefix)) {
      return max;
    }

    const value = Number(caf.number.slice(prefix.length));

    return Number.isFinite(value) && value > max ? value : max;
  }, 0);

  return `${prefix}${String(highest + 1).padStart(4, "0")}`;
}

export function nextLedgerNumber(entries: LedgerEntry[], fiscalYear: number, offset = 0): string {
  const prefix = `LED-${fiscalYear}-`;
  const highest = entries.reduce((max, entry) => {
    const value = entry.entryNo.startsWith(prefix) ? Number(entry.entryNo.slice(prefix.length)) : 0;

    return Number.isFinite(value) && value > max ? value : max;
  }, 0);

  return `${prefix}${String(highest + 1 + offset).padStart(4, "0")}`;
}
