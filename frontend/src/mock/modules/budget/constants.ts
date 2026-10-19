import { BUDGET_FROM_API } from "@/config/env";
import { officeChain } from "@/mock/people";
import type { FundClassCode, LedgerEntryType, Quarter } from "./types";

/** The fiscal year being executed in the storyline. */
export const BUDGET_FY = BUDGET_FROM_API ? Number(process.env.NEXT_PUBLIC_BUDGET_FY ?? 2027) : 2026;

/** Divisions that receive allocations: the four services and the Office of the Medical Center Chief. */
export const DIVISION_IDS = ["off-medsvc", "off-nursing", "off-hopss", "off-finance", "off-omcc"] as const;

/** Short codes used in allocation and Final PPMP numbers (ALLOC-2026-MS-01, FPPMP-2026-MS-02). */
export const DIVISION_CODES: Record<string, string> = {
  "off-medsvc": "MS",
  "off-nursing": "NS",
  "off-hopss": "HOPSS",
  "off-finance": "FS",
  "off-omcc": "OMCC",
};

export const DIVISION_COLORS: Record<string, string> = {
  "off-medsvc": "#146a60",
  "off-nursing": "#22a28f",
  "off-hopss": "#7ad8c6",
  "off-finance": "#64748b",
  "off-omcc": "#cbd5e1",
};

export const FUND_IDS = {
  mooe: "fund-2026-mooe",
  co: "fund-2026-co",
  rhi: "fund-2026-rhi",
} as const;

export const FUND_CLASS_LABELS: Record<FundClassCode, string> = {
  MOOE: "Maintenance and Other Operating Expenses",
  CO: "Capital Outlay",
  RHI: "Retained Hospital Income",
};

export const QUARTERS: Quarter[] = ["Q1", "Q2", "Q3", "Q4"];

/** Ledger movement kinds are categories, not statuses, so they carry no colour. */
export const LEDGER_TYPE_META: Record<LedgerEntryType, { label: string; tone: "info" | "success" | "warning" | "neutral"; description: string; effect: string }> = {
  reservation: { label: "Reservation", tone: "neutral", description: "Amount held when the Purchase Request was approved.", effect: "Reserved +" },
  commitment: { label: "Commitment", tone: "neutral", description: "Reservation converted into a commitment when the CAF was issued.", effect: "Reserved −, committed +" },
  reversal: { label: "Reversal", tone: "neutral", description: "Commitment returned to reservation because the CAF was superseded.", effect: "Committed −, reserved +" },
  release: { label: "Release", tone: "neutral", description: "Commitment released back to the available balance.", effect: "Committed −, available +" },
};

/** Shown beside values BRHMC still has to confirm (legal references, numbering, chart of accounts). */
export const PENDING_VALIDATION_NOTE = "Pending validation — awaiting BRHMC confirmation";

/** Objects of expenditure offered when a CAF is prepared (pending the BRHMC chart of accounts, question B3). */
export const OBJECTS_OF_EXPENDITURE = [
  "Drugs and Medicines Expenses",
  "Medical, Dental and Laboratory Supplies Expenses",
  "Other Supplies and Materials Expenses",
  "Semi-Expendable Medical Equipment",
  "Semi-Expendable ICT Equipment",
  "Janitorial Services",
  "Security Services",
  "Repairs and Maintenance — Medical Equipment",
  "Repairs and Maintenance — Buildings and Other Structures",
  "Medical Equipment",
  "ICT Equipment",
  "Motor Vehicles",
  "Other Machinery and Equipment",
] as const;

/** People in the Budget Section who have no sign-in account in this environment. */
export const BUDGET_STAFF = {
  perena: { id: "staff-perena", name: "Anna Liza Pereña", role: "Administrative Officer II (Budget)" },
} as const;

/** The division a department, section or unit rolls up to (for allocations and balances). */
export function divisionOf(officeId: string | null | undefined): string {
  if (!officeId) {
    return "off-omcc";
  }

  const chain = officeChain(officeId);
  const match = chain.find((office) => (DIVISION_IDS as readonly string[]).includes(office.id));

  return match?.id ?? officeId;
}

export function isDivision(officeId: string): boolean {
  return (DIVISION_IDS as readonly string[]).includes(officeId);
}
