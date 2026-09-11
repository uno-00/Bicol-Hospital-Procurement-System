"use client";

import { useMemo } from "react";
import { useCollection } from "@/mock/hooks";
import { divisionBalances, totalBalance } from "@/mock/modules/budget/balances";
import type { Allocation, Caf, FinalApp, FinalPpmp, Fund, LedgerEntry } from "@/mock/modules/budget/types";

/** Every budget collection from the shared mock store. */
export function useBudgetData() {
  const funds = useCollection<Fund>("funds");
  const allocations = useCollection<Allocation>("allocations");
  const ledger = useCollection<LedgerEntry>("ledgerEntries");
  const finalPpmps = useCollection<FinalPpmp>("finalPpmps");
  const finalApps = useCollection<FinalApp>("finalApps");
  const cafs = useCollection<Caf>("cafs");

  return { funds, allocations, ledger, finalPpmps, finalApps, cafs };
}

/** Allocated / committed / reserved / available per division for a fiscal year. */
export function useDivisionBalances(fiscalYear: number) {
  const funds = useCollection<Fund>("funds");
  const allocations = useCollection<Allocation>("allocations");
  const ledger = useCollection<LedgerEntry>("ledgerEntries");

  return useMemo(() => {
    const rows = divisionBalances(allocations, ledger, funds, fiscalYear);

    return { rows, total: totalBalance(rows) };
  }, [allocations, ledger, funds, fiscalYear]);
}
