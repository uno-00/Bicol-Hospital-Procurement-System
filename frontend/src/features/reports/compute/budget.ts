import { CHART_COLORS } from "@/components/ui/tone";
import { percentOf, subtractAmounts, sumAmounts } from "@/lib/decimal";
import { FY2026_ALLOCATIONS, FY2026_FUNDS, FY2026_UNALLOCATED_RESERVE, PAYMENTS_TRACKED, PROJECT_FUND, type FundCode } from "@/mock/modules/reports/facts";
import { canSeeOffice, descendantOfficeIds, officeById, officeName } from "@/mock/people";
import { STAGES, type ActivityStage } from "@/mock/spine";
import { AGENCY_ID, divisionOf, matchesOffice } from "../scope";
import { chartValue, inDateFilter, scopedProjects, type ReportContext } from "./context";

const SIGNED_STAGES: ActivityStage[] = ["contracted", "ntp_issued", "closed"];
const BEFORE_CAF: ActivityStage[] = ["draft_pr", "submitted", "returned", "caf_pending"];

export type CommitmentBasis = "contract" | "caf" | "none";

export interface BudgetProjectRow {
  key: string;
  title: string;
  reference: string;
  officeId: string;
  officeLabel: string;
  divisionLabel: string;
  fundLabel: string;
  abc: string;
  cafNo: string | null;
  cafDate: string | null;
  basis: CommitmentBasis;
  committed: string;
  contracted: string;
  payments: string;
  paymentNote: string | null;
  stage: ActivityStage;
  stageLabel: string;
  href: string;
}

export interface DivisionRow {
  officeId: string;
  label: string;
  allocation: string;
  programmed: string;
  committed: string;
  contracted: string;
  payments: string;
  available: string;
  utilisation: number;
}

export interface FundRow {
  code: FundCode;
  name: string;
  appropriation: string;
  programmed: string;
  committed: string;
  contracted: string;
  payments: string;
}

export interface BudgetResult {
  available: boolean;
  unavailableReason?: string;
  rows: BudgetProjectRow[];
  divisions: DivisionRow[];
  funds: FundRow[];
  /** True when the view covers whole divisions, so allocations apply. */
  allocationView: boolean;
  agencyView: boolean;
  totals: {
    appropriation: string;
    allocated: string;
    reserve: string;
    programmed: string;
    committed: string;
    contracted: string;
    certifiedAwaiting: string;
    payments: string;
    available: string;
    committedShare: number;
  };
  donut: Array<{ name: string; value: number; color: string; amount: string }>;
}

const FUND_LABELS: Record<FundCode, string> = { mooe: "MOOE", co: "Capital Outlay", rhi: "Retained income" };

function emptyResult(reason: string): BudgetResult {
  const zero = "0.00";

  return {
    available: false,
    unavailableReason: reason,
    rows: [],
    divisions: [],
    funds: [],
    allocationView: false,
    agencyView: false,
    totals: { appropriation: zero, allocated: zero, reserve: zero, programmed: zero, committed: zero, contracted: zero, certifiedAwaiting: zero, payments: zero, available: zero, committedShare: 0 },
    donut: [],
  };
}

export function computeBudget(context: ReportContext): BudgetResult {
  if (context.filters.fiscalYear !== 2026) {
    return emptyResult(
      `No FY ${context.filters.fiscalYear} appropriation is recorded — GAA ${context.filters.fiscalYear} has not been enacted. Allocations, CAFs and utilisation start once the GAA is recorded.`,
    );
  }

  const rows: BudgetProjectRow[] = scopedProjects(context)
    .filter((project) => {
      const cafDate = project.spine?.keyDates.cafIssued;

      return BEFORE_CAF.includes(project.stage) || !cafDate || inDateFilter(context, cafDate);
    })
    .map((project) => {
      const spine = project.spine;
      const signed = SIGNED_STAGES.includes(project.stage);
      const certified = !BEFORE_CAF.includes(project.stage) && Boolean(spine?.cafNo);
      const contracted = signed ? (spine?.contractAmount ?? project.abc) : "0.00";
      const fund = PROJECT_FUND[project.key];
      const payment = PAYMENTS_TRACKED[project.key];

      return {
        key: project.key,
        title: project.title,
        reference: spine?.prNo ?? project.reference,
        officeId: project.officeId,
        officeLabel: officeName(project.officeId, true),
        divisionLabel: officeName(divisionOf(project.officeId), true),
        fundLabel: fund ? FUND_LABELS[fund] : "Not assigned",
        abc: project.abc,
        cafNo: certified ? (spine?.cafNo ?? null) : null,
        cafDate: certified ? (spine?.keyDates.cafIssued ?? null) : null,
        basis: signed ? "contract" : certified ? "caf" : "none",
        committed: signed ? contracted : certified ? project.abc : "0.00",
        contracted,
        payments: payment?.amount ?? "0.00",
        paymentNote: payment?.note ?? null,
        stage: project.stage,
        stageLabel: STAGES[project.stage].label,
        href: project.href,
      };
    });

  const filterOffice = context.filters.officeId ? officeById(context.filters.officeId) : undefined;
  // Allocations are held by divisions: they apply when the view covers whole divisions.
  const allocationView = !filterOffice || filterOffice.id === AGENCY_ID || filterOffice.parentId === AGENCY_ID;
  const agencyView = !filterOffice && (context.user.scope === "agency_wide" || context.user.scope === "assigned");

  const divisionAllocations = FY2026_ALLOCATIONS.filter(
    (allocation) => canSeeOffice(context.user, allocation.officeId) && (!filterOffice || matchesOffice(allocation.officeId, filterOffice.id)),
  );

  const divisions: DivisionRow[] = allocationView
    ? divisionAllocations.map((allocation) => {
        const inDivision = rows.filter((row) => descendantOfficeIds(allocation.officeId).includes(row.officeId));
        const committed = sumAmounts(inDivision.map((row) => row.committed));

        return {
          officeId: allocation.officeId,
          label: officeName(allocation.officeId),
          allocation: allocation.amount,
          programmed: sumAmounts(inDivision.map((row) => row.abc)),
          committed,
          contracted: sumAmounts(inDivision.map((row) => row.contracted)),
          payments: sumAmounts(inDivision.map((row) => row.payments)),
          available: subtractAmounts(allocation.amount, committed),
          utilisation: percentOf(committed, allocation.amount),
        };
      })
    : [];

  const funds: FundRow[] = agencyView
    ? FY2026_FUNDS.map((fund) => {
        const inFund = rows.filter((row) => PROJECT_FUND[row.key] === fund.code);

        return {
          code: fund.code,
          name: fund.name,
          appropriation: fund.amount,
          programmed: sumAmounts(inFund.map((row) => row.abc)),
          committed: sumAmounts(inFund.map((row) => row.committed)),
          contracted: sumAmounts(inFund.map((row) => row.contracted)),
          payments: sumAmounts(inFund.map((row) => row.payments)),
        };
      })
    : [];

  const committed = sumAmounts(rows.map((row) => row.committed));
  const contracted = sumAmounts(rows.map((row) => row.contracted));
  const certifiedAwaiting = subtractAmounts(committed, contracted);
  const allocated = sumAmounts(divisions.map((division) => division.allocation));
  const appropriation = agencyView ? sumAmounts(FY2026_FUNDS.map((fund) => fund.amount)) : allocated;
  const reserve = agencyView ? FY2026_UNALLOCATED_RESERVE : "0.00";
  const available = allocationView ? subtractAmounts(allocated, committed) : "0.00";
  const programmedWithoutCaf = sumAmounts(rows.filter((row) => row.basis === "none").map((row) => row.abc));

  const donut = [
    { name: "Contracted", amount: contracted, color: CHART_COLORS.brand },
    { name: "CAF-certified, awaiting contract", amount: certifiedAwaiting, color: CHART_COLORS.info },
    ...(allocationView
      ? [{ name: "Allocated, not yet committed", amount: available, color: CHART_COLORS.neutral }]
      : [{ name: "Programmed, no CAF yet", amount: programmedWithoutCaf, color: CHART_COLORS.neutral }]),
    ...(agencyView ? [{ name: "Unallocated reserve", amount: reserve, color: "#e2e8f0" }] : []),
  ].map((segment) => ({ ...segment, value: chartValue(segment.amount) }));

  return {
    available: true,
    rows,
    divisions,
    funds,
    allocationView,
    agencyView,
    totals: {
      appropriation,
      allocated,
      reserve,
      programmed: sumAmounts(rows.map((row) => row.abc)),
      committed,
      contracted,
      certifiedAwaiting,
      payments: sumAmounts(rows.map((row) => row.payments)),
      available,
      committedShare: allocationView ? percentOf(committed, allocated) : 0,
    },
    donut,
  };
}
