import { signatoryFor } from "@/lib/api/signatory-sync";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { sumAmounts, toCentavos, fromCentavos } from "@/lib/decimal";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { RichText, richTextToPlain } from "@/components/ui/rich-text";
import { supplierName } from "@/mock/directory";
import {
  EXPENSE_CLASS_LABELS,
  fyAmount,
  fyClassAmounts,
  HGDG_CHECKLIST,
  HGDG_MAX_SCORE,
  HGDG_RESPONSES,
  HGDG_STAGE_LABELS,
  hgdgAttributedAmount,
  hgdgBand,
  hgdgElementScore,
  hgdgResponsesOf,
  hgdgScore,
  hgdgStageScore,
  MARKET_ACTIVITIES,
  MARKET_CONSIDERED_OPTIONS,
  MARKET_PARAMETERS,
  QUARTERS,
  WFP_PLAN_LEVELS,
  type HgdgStage,
} from "@/mock/modules/planning/logic";
import { OTHER_SUPPLIER, type HgdgSection, type MarketScopingSection, type Proposal, type WfpRow } from "@/mock/modules/planning/types";
import { officeName, USERS } from "@/mock/people";

/**
 * The official forms, rendered read-only for the record page and for print:
 * the Project Proposal, the HGDG Checklist, the Market Scoping Checklist, the
 * Work and Financial Plan (Annex C) and BP Form 202. Labels, section order and columns follow the documents on file;
 * the editors in proposal-editors.tsx use the same layout with inputs.
 */

export const AGENCY_NAME = "Bicol Regional Hospital and Medical Center";

/* ------------------------------------------------------------------ */
/* Shared cells                                                        */
/* ------------------------------------------------------------------ */

export const F_CELL = "border border-slate-500 px-2 py-1.5 align-top text-[11px] leading-snug text-slate-900";
export const F_HEAD = cn(F_CELL, "bg-slate-100 text-center font-semibold print:bg-transparent");
export const F_LABEL = cn(F_CELL, "font-medium");

export function FormSheet({ children, className, landscape = false }: { children: ReactNode; className?: string; landscape?: boolean }) {
  return (
    <article
      className={cn(
        "mx-auto rounded-lg bg-white px-6 py-8 text-slate-900 shadow-card ring-1 ring-slate-200 print:max-w-none print:rounded-none print:px-0 print:py-0 print:shadow-none print:ring-0",
        landscape ? "w-[1180px] max-w-none print:w-auto" : "max-w-3xl",
        className,
      )}
    >
      {children}
    </article>
  );
}

/** Month shown as mm/yyyy, as the checklist asks. */
export function formatMonth(value: string | undefined): string {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return "";

  const [year, month] = value.split("-");

  return `${month}/${year}`;
}

/** A person holding a role, for the signatory blocks. */
/** Roles whose printed name comes from Administration → Signatories when someone is designated. */
const DESIGNATED: Record<string, string> = { hope: "hope", bac_secretariat: "bac_secretariat_head", accountant: "chief_accountant" };

export function userWithRole(code: string): { name: string; title: string } | undefined {
  const designated = DESIGNATED[code] ? signatoryFor(DESIGNATED[code]) : undefined;

  if (designated) {
    return { name: designated.name, title: designated.title };
  }

  const user = USERS.find((candidate) => candidate.status === "active" && candidate.roleCodes.includes(code));

  return user ? { name: user.name, title: user.title } : undefined;
}

function Signatory({ caption, role, name, position, date }: { caption: string; role?: string; name?: string; position?: string; date?: string }) {
  return (
    <div className="text-[11px]">
      <p>
        {caption}
        {role ? <span className="block font-semibold">{role}</span> : null}
      </p>
      <div className="mt-9">
        <p className="border-t border-slate-900 pt-0.5 text-center font-semibold uppercase">{name || "[SIGNATURE OVER PRINTED NAME]"}</p>
        <p className="text-center">{position || "[Position/Designation]"}</p>
        <p className="text-center">{date ? formatDate(date) : "[Date Signed]"}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Market Scoping Checklist                                            */
/* ------------------------------------------------------------------ */

const CHECK = (on: boolean) => <span className="inline-block size-3.5 border border-slate-800 text-center text-[10px] leading-[13px]">{on ? "✓" : ""}</span>;

export function MarketScopingChecklist({
  section,
  projectName,
  officeId,
  representative,
  estimate,
  preparedBy,
  approvedBy,
}: {
  section: MarketScopingSection;
  projectName: string;
  officeId: string;
  representative: { name: string; title: string };
  estimate: string;
  preparedBy?: { name: string; title: string; date?: string };
  approvedBy?: { name: string; title: string; date?: string };
}) {
  const activities = section.activities ?? [];
  const results = section.results ?? {};

  return (
    <FormSheet>
      <p className="text-center text-[11px] font-semibold">Agency Letterhead with Logo</p>
      <p className="mt-1 text-center text-[11px] uppercase text-slate-600">{AGENCY_NAME}</p>
      <h1 className="mt-4 border-b-2 border-slate-400 pb-1 text-center text-base font-bold uppercase tracking-wide">Market Scoping Checklist</h1>

      <h2 className="mt-5 text-xs font-bold uppercase">1. Agency Information</h2>
      <table className="mt-2 w-full border-collapse">
        <tbody>
          <tr>
            <th scope="row" className={cn(F_LABEL, "w-1/2 text-left font-normal")}>
              Name of Procuring Entity
            </th>
            <td className={F_CELL}>{AGENCY_NAME}</td>
          </tr>
          <tr>
            <th scope="row" className={cn(F_LABEL, "text-left font-normal")}>
              End-User/Implementing Unit
            </th>
            <td className={F_CELL}>{officeName(officeId)}</td>
          </tr>
          <tr>
            <th scope="row" className={cn(F_LABEL, "text-left font-normal")}>
              Name &amp; Designation of Representative
            </th>
            <td className={F_CELL}>
              {representative.name} — {representative.title}
            </td>
          </tr>
        </tbody>
      </table>

      <h2 className="mt-5 text-xs font-bold uppercase">2. Project Overview</h2>
      <table className="mt-2 w-full border-collapse">
        <tbody>
          <tr>
            <th scope="row" className={cn(F_LABEL, "w-1/2 text-left font-normal")}>
              Project Name
            </th>
            <td className={F_CELL}>{projectName}</td>
          </tr>
          <tr>
            <th scope="row" className={cn(F_LABEL, "text-left font-normal")}>
              Estimated Budget
            </th>
            <td className={cn(F_CELL, "tabular-nums")}>{formatMoney(estimate)}</td>
          </tr>
          <tr>
            <th scope="row" className={cn(F_LABEL, "text-left font-normal")}>
              Period of Market Scoping
              <span className="block text-[10px]">[From (mm/yyyy) To (mm/yyyy)]</span>
            </th>
            <td className={F_CELL}>{section.scopingFrom || section.scopingTo ? `From ${formatMonth(section.scopingFrom) || "—"} To ${formatMonth(section.scopingTo) || "—"}` : ""}</td>
          </tr>
          <tr>
            <th scope="row" className={cn(F_LABEL, "text-left font-normal")}>
              Expected Date of Delivery <em className="text-[10px]">(mm/yyyy)</em>
            </th>
            <td className={F_CELL}>{formatMonth(section.expectedDelivery)}</td>
          </tr>
        </tbody>
      </table>

      <h2 className="mt-5 text-xs font-bold uppercase">
        3. Market Scoping Activity/ies Conducted <span className="font-normal normal-case italic">(Check all that apply)</span>
      </h2>
      <p className="mt-1 text-[11px]">
        This confirms that market scoping activities were conducted in accordance with Section 10 of Republic Act No. 12009 and its Implementing Rules and Regulations (IRR), and considered in the Project
        Procurement Management Plan, consistent with the Principle of Proportionality.
      </p>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr>
            <th className={cn(F_HEAD, "w-14")}>
              Check
              <br />
              (✓)
            </th>
            <th className={F_HEAD}>Activity/ies Conducted</th>
            <th className={F_HEAD}>
              Documentation
              <br />
              <span className="font-normal">(as may be applicable)</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {MARKET_ACTIVITIES.map((activity) => (
            <tr key={activity.code}>
              <td className={cn(F_CELL, "text-center")}>{CHECK(activities.includes(activity.code))}</td>
              <td className={F_CELL}>
                {activity.label}
                {activity.code === "other" ? <span className="mt-2 block border-b border-slate-800 pb-0.5">{section.otherActivity || " "}</span> : null}
              </td>
              <td className={cn(F_CELL, "pl-3 -indent-1.5")}>
                {activity.documentation}
                {activity.code === "price_sourcing" && section.quotations.length > 0 ? (
                  <ul className="mt-1.5 indent-0 space-y-0.5">
                    {section.quotations.map((quotation) => (
                      <li key={quotation.id}>
                        {quotation.supplierId === OTHER_SUPPLIER ? quotation.supplierName || "Other supplier" : supplierName(quotation.supplierId)} — {formatMoney(quotation.amount)}
                        {quotation.quotedOn ? `, ${formatDate(quotation.quotedOn)}` : ""}
                        {quotation.attachment ? ` (${quotation.attachment.name})` : ""}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[10px] italic">Notes:</p>
      <ol className="ml-4 list-[lower-roman] text-[10px] italic">
        <li>The market scoping activities shall be identified and undertaken at the option of the End-User or Implementing Unit based on its needs and objectives.</li>
        <li>The list of supporting documents in the Documentation column is not exclusive and may include other documents that may be gathered by the End-User or Implementing Unit pertinent to the activity/ies conducted.</li>
      </ol>

      <h2 className="mt-5 text-xs font-bold uppercase">4. Market Scoping Results</h2>
      <p className="mt-1 text-[11px]">
        Indicate recommendations in the column provided based on the results of the market scoping activities undertaken. These recommendations shall be considered in the development of a comprehensive and
        realistic PPMP, taking into account the parameters outlined under Section 10.4 of the IRR of RA 12009, as may be applicable.
      </p>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr>
            <th className={cn(F_HEAD, "w-2/5")}>Parameters</th>
            <th className={cn(F_HEAD, "w-24")}>
              Considered?
              <br />
              <span className="font-normal italic">(Yes/No/ Not Applicable)</span>
            </th>
            <th className={F_HEAD}>
              Recommendations
              <br />
              based on the Market Scoping
              <br />
              <span className="font-normal italic">(Attach additional documents if necessary)</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {MARKET_PARAMETERS.map((parameter) => {
            const result = results[parameter.code];

            return (
              <tr key={parameter.code}>
                <td className={F_CELL}>
                  <span className="font-semibold">
                    {parameter.number}. {parameter.label}
                  </span>
                  <span className="block pl-3">[{parameter.prompt}]</span>
                </td>
                <td className={cn(F_CELL, "text-center")}>{MARKET_CONSIDERED_OPTIONS.find((option) => option.value === result?.considered)?.label ?? ""}</td>
                <td className={cn(F_CELL, "whitespace-pre-wrap")}>{result?.recommendation ?? ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="mt-8 grid grid-cols-2 gap-10">
        <Signatory caption="Prepared by:" role="Personnel-in-Charge, End-User or Implementing Unit" name={preparedBy?.name} position={preparedBy?.title} date={preparedBy?.date} />
        <Signatory caption="Approved by:" role="Head, End-User or Implementing Unit" name={approvedBy?.name} position={approvedBy?.title} date={approvedBy?.date} />
      </div>
      <p className="mt-6 text-[10px] italic text-slate-600">Market Scoping Checklist</p>
    </FormSheet>
  );
}

/* ------------------------------------------------------------------ */
/* Work and Financial Plan (Annex C)                                   */
/* ------------------------------------------------------------------ */

export interface WfpFormGroup {
  /** KEY RESULT AREA heading; blank rows are printed without one. */
  keyResultArea: string;
  specificObjective: string;
  programItem: string;
  rows: WfpRow[];
}

export interface WfpFormHeader {
  proponent: string;
  fiscalYear: number;
  cluster?: string;
  overallObjective: string;
  costStructure?: string;
  planLevel?: string;
  revisionNo?: string;
}

function planBox(on: boolean) {
  return <span className="inline-block w-4 text-center">{on ? "x" : " "}</span>;
}

function num(value: string | undefined): string {
  return value && value.trim() !== "" ? (isNaN(Number(value)) ? value : formatNumber(Number(value))) : "";
}

function money(value: string | undefined): string {
  return value && /^\d+(\.\d+)?$/.test(value) && Number(value) !== 0 ? formatMoney(value) : "";
}

export function rowTotal(values: string[]): string {
  return sumAmounts(values.map((value) => (/^\d+(\.\d+)?$/.test(value) ? value : "0")));
}

export function targetTotal(values: string[]): string {
  const total = values.reduce((sum, value) => sum + (/^\d+$/.test(value) ? Number(value) : 0), 0);

  return total === 0 ? "" : String(total);
}

export function WfpForm({ header, groups, preparedBy }: { header: WfpFormHeader; groups: WfpFormGroup[]; preparedBy?: { name: string; title: string; date?: string } }) {
  const allRows = groups.flatMap((group) => group.rows);
  const columnTotals = QUARTERS.map((_, index) => rowTotal(allRows.map((row) => row.amounts[index] ?? "0")));
  const grandTotal = rowTotal(columnTotals);
  const evaluatedBy = userWithRole("planning_officer");
  const recommendedBy = userWithRole("budget_officer");
  const approvedBy = userWithRole("hope");

  return (
    <FormSheet landscape>
      <div className="grid grid-cols-[1fr_minmax(20rem,2fr)]">
        <div className="border border-slate-500 border-r-0" aria-hidden />
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <td colSpan={2} className={cn(F_CELL, "text-center font-semibold uppercase")}>
                Work and Financial Plan
              </td>
            </tr>
            <tr>
              <td className={cn(F_CELL, "text-center")}>Document Reference No.</td>
              <td className={cn(F_CELL, "text-center")}>{" "}</td>
            </tr>
            <tr>
              <td className={cn(F_CELL, "text-center")}>Effectivity Date</td>
              <td className={cn(F_CELL, "text-center")}>{" "}</td>
            </tr>
            <tr>
              <td className={cn(F_CELL, "text-center")}>Version No.</td>
              <td className={cn(F_CELL, "text-center")}>{" "}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <table className="mt-4 w-full border-collapse">
        <tbody>
          <tr>
            <th scope="row" className={cn(F_LABEL, "w-32 bg-slate-100 text-left uppercase print:bg-transparent")}>
              Proponent
            </th>
            <td className={cn(F_CELL, "uppercase")}>{header.proponent}</td>
            <th scope="row" className={cn(F_LABEL, "w-28 bg-slate-100 text-left uppercase print:bg-transparent")}>
              Fiscal Year
            </th>
            <td className={F_CELL}>FY {header.fiscalYear}</td>
            <th colSpan={4} className={cn(F_HEAD, "uppercase")}>
              Plan Level
            </th>
            <th className={cn(F_HEAD, "w-28 uppercase")}>Revision No.</th>
          </tr>
          <tr>
            <th scope="row" rowSpan={2} className={cn(F_LABEL, "bg-slate-100 text-left uppercase print:bg-transparent")}>
              Overall Objective
            </th>
            <td rowSpan={2} className={F_CELL}>
              {header.overallObjective}
            </td>
            <th scope="row" className={cn(F_LABEL, "bg-slate-100 text-left uppercase print:bg-transparent")}>
              Cluster
            </th>
            <td className={F_CELL}>{header.cluster || " "}</td>
            <td className={cn(F_CELL, "w-6 text-center")}>{planBox(header.planLevel === WFP_PLAN_LEVELS[0])}</td>
            <td className={F_CELL}>{WFP_PLAN_LEVELS[0]}</td>
            <td className={cn(F_CELL, "w-6 text-center")}>{planBox(header.planLevel === WFP_PLAN_LEVELS[2])}</td>
            <td className={F_CELL}>{WFP_PLAN_LEVELS[2]}</td>
            <td rowSpan={2} className={cn(F_CELL, "text-center")}>
              {header.revisionNo || " "}
            </td>
          </tr>
          <tr>
            <th scope="row" className={cn(F_LABEL, "bg-slate-100 text-left uppercase print:bg-transparent")}>
              Cost Structure
            </th>
            <td className={F_CELL}>{header.costStructure || " "}</td>
            <td className={cn(F_CELL, "text-center")}>{planBox(header.planLevel === WFP_PLAN_LEVELS[1])}</td>
            <td className={F_CELL}>{WFP_PLAN_LEVELS[1]}</td>
            <td className={cn(F_CELL, "text-center")}>{planBox(header.planLevel === WFP_PLAN_LEVELS[3])}</td>
            <td className={F_CELL}>{WFP_PLAN_LEVELS[3]}</td>
          </tr>
        </tbody>
      </table>

      <div>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th colSpan={8} className={cn(F_HEAD, "bg-slate-800 text-white uppercase print:bg-transparent print:text-slate-900")}>
                Work Plan (Per Key Result Area)
              </th>
              <th colSpan={7} className={cn(F_HEAD, "bg-slate-800 text-white uppercase print:bg-transparent print:text-slate-900")}>
                Financial Plan
              </th>
              <th rowSpan={3} className={cn(F_HEAD, "w-28 bg-slate-800 text-white uppercase print:bg-transparent print:text-slate-900")}>
                Remarks
              </th>
            </tr>
            <tr>
              <th rowSpan={2} className={cn(F_HEAD, "w-40")}>
                Specific Objective
              </th>
              <th rowSpan={2} className={cn(F_HEAD, "w-40")}>
                Program/Project Item
                <br />
                per Key Result Area
              </th>
              <th rowSpan={2} className={cn(F_HEAD, "w-40")}>
                Activity/Process
              </th>
              <th colSpan={5} className={F_HEAD}>
                Physical Target
              </th>
              <th rowSpan={2} className={cn(F_HEAD, "w-28")}>
                Object of Expenditure
              </th>
              <th colSpan={5} className={F_HEAD}>
                Amount (in Php)
              </th>
              <th rowSpan={2} className={cn(F_HEAD, "w-24")}>
                Fund Source
              </th>
            </tr>
            <tr>
              {["Q1", "Q2", "Q3", "Q4", "TOTAL"].map((label) => (
                <th key={`pt-${label}`} className={cn(F_HEAD, "w-12 px-1")}>
                  {label}
                </th>
              ))}
              {["Q1", "Q2", "Q3", "Q4", "TOTAL"].map((label) => (
                <th key={`am-${label}`} className={cn(F_HEAD, "w-24 px-1")}>
                  {label}
                </th>
              ))}
            </tr>
            <tr>
              <th className={cn(F_HEAD, "font-normal")}>[1]</th>
              <th className={cn(F_HEAD, "font-normal")}>[2]</th>
              <th className={cn(F_HEAD, "font-normal")}>[3]</th>
              <th colSpan={5} className={cn(F_HEAD, "font-normal")}>
                [4]
              </th>
              <th className={cn(F_HEAD, "font-normal")}>[5]</th>
              <th colSpan={5} className={cn(F_HEAD, "font-normal")}>
                [6]
              </th>
              <th className={cn(F_HEAD, "font-normal")}>[7]</th>
              <th className={cn(F_HEAD, "font-normal")}>[8]</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group, groupIndex) => (
              <GroupRows key={`${group.keyResultArea}-${groupIndex}`} group={group} />
            ))}
            <tr>
              <td colSpan={9} className={cn(F_CELL, "text-right font-bold uppercase")}>
                Total
              </td>
              {columnTotals.map((total, index) => (
                <td key={QUARTERS[index]} className={cn(F_CELL, "whitespace-nowrap text-right font-bold tabular-nums")}>
                  {money(total)}
                </td>
              ))}
              <td className={cn(F_CELL, "whitespace-nowrap text-right font-bold tabular-nums")}>{money(grandTotal)}</td>
              <td className={F_CELL} />
              <td className={F_CELL} />
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-6 grid grid-cols-4 gap-8">
        <Signatory caption="Prepared by :" name={preparedBy?.name} position={preparedBy?.title} date={preparedBy?.date} />
        <Signatory caption="Evaluated by :" position={evaluatedBy?.title} />
        <Signatory caption="Recommending Approval by :" position={recommendedBy?.title} />
        <Signatory caption="Approved by :" position={approvedBy?.title} />
      </div>

      <p className="mt-6 text-center text-[9px] text-slate-600">
        This document contains information of the {AGENCY_NAME}.
        <br />
        Any disclosure and reproduction are prohibited except upon written permission by the {AGENCY_NAME}.
      </p>
    </FormSheet>
  );
}

function GroupRows({ group }: { group: WfpFormGroup }) {
  const rows = group.rows.length > 0 ? group.rows : [{ id: "blank", activity: "", physicalTargets: ["", "", "", ""], objectOfExpenditure: "", amounts: ["", "", "", ""], fundSource: "", remarks: "" }];

  return (
    <>
      {rows.map((row, index) => (
        <tr key={row.id}>
          {index === 0 ? (
            <td rowSpan={rows.length} className={F_CELL}>
              {group.specificObjective}
            </td>
          ) : null}
          {index === 0 ? (
            <td rowSpan={rows.length} className={F_CELL}>
              {group.keyResultArea ? <span className="mb-1 block font-bold uppercase underline">{group.keyResultArea}</span> : null}
              {group.programItem}
            </td>
          ) : null}
          <td className={F_CELL}>{row.activity}</td>
          {row.physicalTargets.map((target, quarter) => (
            <td key={QUARTERS[quarter]} className={cn(F_CELL, "text-right tabular-nums")}>
              {num(target)}
            </td>
          ))}
          <td className={cn(F_CELL, "text-right tabular-nums")}>{num(targetTotal(row.physicalTargets))}</td>
          <td className={F_CELL}>{row.objectOfExpenditure}</td>
          {row.amounts.map((amount, quarter) => (
            <td key={QUARTERS[quarter]} className={cn(F_CELL, "whitespace-nowrap text-right tabular-nums")}>
              {money(amount)}
            </td>
          ))}
          <td className={cn(F_CELL, "whitespace-nowrap text-right tabular-nums")}>{money(rowTotal(row.amounts))}</td>
          <td className={F_CELL}>{row.fundSource}</td>
          <td className={F_CELL}>{row.remarks}</td>
        </tr>
      ))}
    </>
  );
}

/** The rows of the proposal's own WFP section as one Key Result Area group. */
export function wfpGroupOf(proposal: Pick<Proposal, "title" | "objective" | "sections" | "expenseClass" | "expenseClasses">, keyResultArea = "Key Result Area 1"): WfpFormGroup {
  const wfp = proposal.sections.wfp;
  const rows: WfpRow[] =
    wfp.rows && wfp.rows.length > 0
      ? wfp.rows
      : [
          {
            id: "legacy",
            activity: richTextToPlain(wfp.physicalTargets),
            physicalTargets: ["", "", "", ""],
            objectOfExpenditure: (proposal.expenseClasses ?? [proposal.expenseClass]).map((expenseClass) => EXPENSE_CLASS_LABELS[expenseClass]).join(" / "),
            amounts: wfp.quarters,
            fundSource: wfp.fundSource,
            remarks: "",
          },
        ];

  return { keyResultArea, specificObjective: richTextToPlain(proposal.objective), programItem: `1. ${proposal.title}`, rows };
}

/* ------------------------------------------------------------------ */
/* BP Form 202 — Profile for Locally-Funded Projects                   */
/* ------------------------------------------------------------------ */

/** Amounts in section 12 are "in P'000". */
function thousands(amount: string): string {
  const cents = toCentavos(amount);

  if (cents === BigInt(0)) return "0.";

  return `${formatNumber(Number(fromCentavos(cents / BigInt(1000)).split(".")[0]))}.${fromCentavos(cents / BigInt(1000)).split(".")[1]}`;
}

function Row2({ label, children, tall = false }: { label: string; children?: ReactNode; tall?: boolean }) {
  return (
    <tr>
      <th scope="row" className={cn(F_CELL, "w-1/2 text-left font-normal", tall ? "h-20" : "")}>
        {label}
      </th>
      <td className={F_CELL}>{children ?? " "}</td>
    </tr>
  );
}

function SubHead({ children }: { children: ReactNode }) {
  return <h3 className="mt-4 text-[11px] font-semibold uppercase">{children}</h3>;
}

export function Bp202Form({ proposal, fiscalYear, rank, generatedAt }: { proposal: Proposal; fiscalYear: number; rank?: number; generatedAt?: string }) {
  const years = [fiscalYear, fiscalYear + 1, fiscalYear + 2];
  const infrastructure = /infrastructure/i.test(proposal.category);
  const byYear = years.map((year) => fyClassAmounts(proposal, year));
  const classTotal = fyClassAmounts(proposal, fiscalYear);
  const overall = { CO: sumAmounts(years.map((_, index) => byYear[index].CO)), MOOE: sumAmounts(years.map((_, index) => byYear[index].MOOE)) };
  const quarterIndex = QUARTERS.indexOf(proposal.targetQuarter);
  const startDate = `${fiscalYear}-${String(quarterIndex * 3 + 1).padStart(2, "0")}-01`;
  const budgetOfficer = userWithRole("budget_officer");
  const planningOfficer = userWithRole("planning_officer");
  const accountant = userWithRole("accountant");
  const agencyHead = userWithRole("hope");
  const classRow = (label: string, values: string[]) => (
    <tr>
      <td className={F_CELL}>{label}</td>
      {values.map((value, index) => (
        <td key={index} className={cn(F_CELL, "text-right tabular-nums")}>
          {value}
        </td>
      ))}
    </tr>
  );

  return (
    <FormSheet>
      <p className="text-right text-[11px] font-bold">Revised BP FORM 202 (2024 Budget Tier 2)</p>
      <h1 className="mt-3 text-center text-xs font-bold uppercase">Profile for Locally-Funded Projects</h1>

      <table className="mt-3 w-full border-collapse">
        <tbody>
          <Row2 label="1. Proposal/Project Name">{proposal.title}</Row2>
          <Row2 label="2. Implementing Department / Agency">{`${AGENCY_NAME} — ${officeName(proposal.officeId)}`}</Row2>
          <Row2 label="3.  Priority Ranking No.">{rank ?? ""}</Row2>
          <tr>
            <th scope="row" className={cn(F_CELL, "text-left font-normal")}>
              4. Categorization
            </th>
            <td className="p-0">
              <table className="w-full border-collapse">
                <tbody>
                  <tr>
                    <td className={cn(F_CELL, "border-t-0 text-right")}>New</td>
                    <td className={cn(F_CELL, "w-8 border-t-0 text-center")}>{planBox(!proposal.deferredTo)}</td>
                    <td className={cn(F_CELL, "border-t-0 text-right")}>Infrastructure</td>
                    <td className={cn(F_CELL, "w-8 border-t-0 border-r-0 text-center")}>{planBox(infrastructure)}</td>
                  </tr>
                  <tr>
                    <td className={cn(F_CELL, "border-b-0 text-right")}>Expanded/Revised</td>
                    <td className={cn(F_CELL, "border-b-0 text-center")}>{planBox(Boolean(proposal.deferredTo))}</td>
                    <td className={cn(F_CELL, "border-b-0 text-right")}>Non-Infrastructure</td>
                    <td className={cn(F_CELL, "border-b-0 border-r-0 text-center")}>{planBox(!infrastructure)}</td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
          <Row2 label="PIP Code:" />
          <Row2 label="6. Total Proposal Cost:">
            <span className="tabular-nums">{formatMoney(proposal.estimatedAmount)}</span>
          </Row2>
          <Row2 label="7. Description:" tall>
            {richTextToPlain(proposal.objective)}
          </Row2>
          <Row2 label="8. Purpose:" tall>
            {richTextToPlain(proposal.justification)}
          </Row2>
          <Row2 label="9. Beneficiaries:">{proposal.beneficiaries || " "}</Row2>
          <tr>
            <th scope="row" className={cn(F_CELL, "text-left font-normal")}>
              10. Implementation Period:
            </th>
            <td className="p-0">
              <table className="w-full border-collapse">
                <tbody>
                  <tr>
                    <td colSpan={2} className={cn(F_CELL, "border-t-0 border-r-0 font-bold")}>
                      ORIGINAL
                    </td>
                  </tr>
                  <tr>
                    <td className={cn(F_CELL, "w-1/2")}>Start Date:</td>
                    <td className={cn(F_CELL, "border-r-0")}>{formatDate(startDate)}</td>
                  </tr>
                  <tr>
                    <td className={F_CELL}>Finish Date:</td>
                    <td className={cn(F_CELL, "border-r-0")}>{proposal.sections.tor.timeline || " "}</td>
                  </tr>
                  <tr>
                    <td colSpan={2} className={cn(F_CELL, "border-r-0 font-bold")}>
                      REVISED
                    </td>
                  </tr>
                  <tr>
                    <td className={F_CELL}>Start Date:</td>
                    <td className={cn(F_CELL, "border-r-0")}>{" "}</td>
                  </tr>
                  <tr>
                    <td className={cn(F_CELL, "border-b-0")}>Finish Date:</td>
                    <td className={cn(F_CELL, "border-b-0 border-r-0")}>{" "}</td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>

      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr>
            <th rowSpan={2} className={cn(F_HEAD, "w-24 font-normal")}>
              11. Pre-
              <br />
              Requisites:
            </th>
            <th rowSpan={2} className={cn(F_HEAD, "font-normal")}>
              Approving Authorities
            </th>
            <th colSpan={4} className={cn(F_HEAD, "font-normal")}>
              Reviewed/Approved
            </th>
          </tr>
          <tr>
            <th className={cn(F_HEAD, "w-12 font-normal")}>Yes</th>
            <th className={cn(F_HEAD, "w-12 font-normal")}>No</th>
            <th className={cn(F_HEAD, "w-20 font-normal")}>
              Not
              <br />
              Applicable
            </th>
            <th className={cn(F_HEAD, "font-normal")}>Remarks</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={F_CELL}>{" "}</td>
            <td className={F_CELL}>Division Head — endorsement</td>
            <td className={cn(F_CELL, "text-center")}>{proposal.endorsedAt ? "✓" : ""}</td>
            <td className={F_CELL} />
            <td className={F_CELL} />
            <td className={F_CELL}>{proposal.endorsedAt ? formatDate(proposal.endorsedAt) : ""}</td>
          </tr>
          <tr>
            <td className={F_CELL}>{" "}</td>
            <td className={F_CELL}>Budget Officer — approval</td>
            <td className={cn(F_CELL, "text-center")}>{proposal.approvedAt ? "✓" : ""}</td>
            <td className={F_CELL} />
            <td className={F_CELL} />
            <td className={F_CELL}>{proposal.approvedAt ? formatDate(proposal.approvedAt) : ""}</td>
          </tr>
        </tbody>
      </table>

      <h2 className="mt-4 text-[11px] font-semibold">12. Financial (in P&apos;000) and Physical Details</h2>

      <SubHead>12.1. PAP Attribution by Expense Class</SubHead>
      <table className="mt-1 w-full border-collapse">
        <thead>
          <tr>
            <th className={cn(F_HEAD, "w-1/2 font-normal")}>
              PAP
              <br />
              (A)
            </th>
            <th className={cn(F_HEAD, "font-normal")}>
              FY {fiscalYear} TIER2
              <br />
              (B)
            </th>
            <th className={cn(F_HEAD, "font-normal")}>
              {fiscalYear + 1}
              <br />
              (C)
            </th>
            <th className={cn(F_HEAD, "font-normal")}>
              {fiscalYear + 2}
              <br />
              (D)
            </th>
          </tr>
        </thead>
        <tbody>
          {classRow(
            proposal.category,
            years.map((year) => thousands(fyAmount(proposal, year))),
          )}
          {classRow(
            "CO",
            byYear.map((split) => thousands(split.CO)),
          )}
          {classRow(
            "MOOE",
            byYear.map((split) => thousands(split.MOOE)),
          )}
          {classRow(
            "GRAND TOTAL",
            years.map((year) => thousands(fyAmount(proposal, year))),
          )}
        </tbody>
      </table>

      <SubHead>12.2. Physical Accomplishments &amp; Targets</SubHead>
      <table className="mt-1 w-full border-collapse">
        <thead>
          <tr>
            <th rowSpan={2} className={cn(F_HEAD, "w-1/2 font-normal")}>
              Physical Accomplishments
              <br />
              (A)
            </th>
            <th colSpan={3} className={cn(F_HEAD, "font-normal")}>
              Targets
            </th>
          </tr>
          <tr>
            <th className={cn(F_HEAD, "font-normal")}>
              FY {fiscalYear} TIER2
              <br />
              (B)
            </th>
            <th className={cn(F_HEAD, "font-normal")}>
              {fiscalYear + 1}
              <br />
              (C)
            </th>
            <th className={cn(F_HEAD, "font-normal")}>
              {fiscalYear + 2}
              <br />
              (D)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={F_CELL}>{richTextToPlain(proposal.sections.wfp.physicalTargets) || " "}</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{num(targetTotal(proposal.sections.wfp.rows?.flatMap((row) => row.physicalTargets) ?? []))}</td>
            <td className={F_CELL} />
            <td className={F_CELL} />
          </tr>
        </tbody>
      </table>

      <SubHead>12.3. Total Project Cost</SubHead>
      <table className="mt-1 w-full border-collapse">
        <thead>
          <tr>
            <th className={cn(F_HEAD, "w-1/2 font-normal")}>Expense Class</th>
            <th className={cn(F_HEAD, "font-normal")}>Total Project Cost</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={F_CELL}>MOOE</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(overall.MOOE)}</td>
          </tr>
          <tr>
            <td className={F_CELL}>CO</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(overall.CO)}</td>
          </tr>
          <tr>
            <td className={F_CELL}>GRAND TOTAL</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(sumAmounts([overall.MOOE, overall.CO]))}</td>
          </tr>
        </tbody>
      </table>

      <SubHead>12.4. Requirements for Operating Cost of Infrastructure Project</SubHead>
      <p className="mt-1 border-b border-slate-400 pb-1 text-[11px]">For Infrastructure projects, show the estimated ongoing operating costs to be included in Forward Estimates</p>
      <table className="mt-1 w-full border-collapse">
        <thead>
          <tr>
            <th className={cn(F_HEAD, "w-1/2 font-normal")}>
              PAP
              <br />
              (A)
            </th>
            <th className={cn(F_HEAD, "font-normal")}>
              {fiscalYear}
              <br />
              (B)
            </th>
            <th className={cn(F_HEAD, "font-normal")}>
              {fiscalYear + 1}
              <br />
              (C)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={F_CELL}>{infrastructure ? proposal.category : " "}</td>
            <td className={F_CELL} />
            <td className={F_CELL} />
          </tr>
          <tr>
            <td className={F_CELL}>GRAND TOTAL</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>0.</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>0.</td>
          </tr>
        </tbody>
      </table>

      <SubHead>12.5. Costing by Component(s)</SubHead>
      <table className="mt-1 w-full border-collapse">
        <thead>
          <tr>
            <th className={cn(F_HEAD, "font-normal")}>
              Components
              <br />
              (A)
            </th>
            {["PS", "MOOE", "CO", "FINEX", "TOTAL"].map((label, index) => (
              <th key={label} className={cn(F_HEAD, "w-20 font-normal")}>
                {label}
                <br />({String.fromCharCode(66 + index)})
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {proposal.lineItems.map((line) => {
            const expenseClass = line.expenseClass ?? proposal.expenseClass;

            return (
              <tr key={line.id}>
                <td className={F_CELL}>{line.description}</td>
                <td className={F_CELL} />
                <td className={cn(F_CELL, "text-right tabular-nums")}>{expenseClass === "MOOE" ? thousands(line.amount) : ""}</td>
                <td className={cn(F_CELL, "text-right tabular-nums")}>{expenseClass === "CO" ? thousands(line.amount) : ""}</td>
                <td className={F_CELL} />
                <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(line.amount)}</td>
              </tr>
            );
          })}
          <tr>
            <td className={F_CELL}>GRAND TOTAL</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>0.</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(sumAmounts(proposal.lineItems.filter((line) => (line.expenseClass ?? proposal.expenseClass) === "MOOE").map((line) => line.amount)))}</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(sumAmounts(proposal.lineItems.filter((line) => (line.expenseClass ?? proposal.expenseClass) === "CO").map((line) => line.amount)))}</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>0.</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(proposal.estimatedAmount)}</td>
          </tr>
        </tbody>
      </table>

      <SubHead>12.6. Location of Implementation</SubHead>
      <table className="mt-1 w-full border-collapse">
        <thead>
          <tr>
            <th className={cn(F_HEAD, "font-normal")}>
              Location
              <br />
              (A)
            </th>
            {["PS", "MOOE", "CO", "FINEX", "TOTAL"].map((label, index) => (
              <th key={label} className={cn(F_HEAD, "w-20 font-normal")}>
                {label}
                <br />({String.fromCharCode(66 + index)})
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={F_CELL}>{officeName(proposal.officeId)}</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>0.</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(classTotal.MOOE)}</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(classTotal.CO)}</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>0.</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(fyAmount(proposal, fiscalYear))}</td>
          </tr>
          <tr>
            <td className={F_CELL}>GRAND TOTAL</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>0.</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(classTotal.MOOE)}</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(classTotal.CO)}</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>0.</td>
            <td className={cn(F_CELL, "text-right tabular-nums")}>{thousands(fyAmount(proposal, fiscalYear))}</td>
          </tr>
        </tbody>
      </table>

      <table className="mt-5 w-full border-collapse">
        <tbody>
          <tr>
            <td colSpan={2} className={F_CELL}>
              Prepared By:
            </td>
            <td className={F_CELL}>Certified Correct:</td>
            <td className={F_CELL}>Approved:</td>
            <td className={cn(F_CELL, "w-24")}>Date:</td>
          </tr>
          <tr>
            <td className={cn(F_CELL, "h-10 text-center font-semibold uppercase")}>{budgetOfficer?.name ?? " "}</td>
            <td className={cn(F_CELL, "text-center font-semibold uppercase")}>{planningOfficer?.name ?? " "}</td>
            <td className={cn(F_CELL, "text-center font-semibold uppercase")}>{accountant?.name ?? " "}</td>
            <td className={cn(F_CELL, "text-center font-semibold uppercase")}>{agencyHead?.name ?? " "}</td>
            <td className={F_CELL} />
          </tr>
          <tr>
            <td className={cn(F_CELL, "text-center")}>Budget Officer</td>
            <td className={cn(F_CELL, "text-center")}>Planning Officer</td>
            <td className={cn(F_CELL, "text-center")}>OIC, Accounting Section/Chief Administrative Officer</td>
            <td className={cn(F_CELL, "text-center")}>Agency Head / Medical Center Chief</td>
            <td className={cn(F_CELL, "text-center")}>{generatedAt ? formatDate(generatedAt) : "DAY/MO/YEAR"}</td>
          </tr>
        </tbody>
      </table>
    </FormSheet>
  );
}

/* ------------------------------------------------------------------ */
/* Project Proposal                                                    */
/* ------------------------------------------------------------------ */

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const SCALES = ["", " Thousand", " Million", " Billion", " Trillion"];

function hundredsInWords(value: number): string {
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  const tail = rest < 20 ? ONES[rest] : [TENS[Math.floor(rest / 10)], ONES[rest % 10]].filter(Boolean).join("-");

  return [hundreds ? `${ONES[hundreds]} Hundred` : "", tail].filter(Boolean).join(" ");
}

/** "1250.50" → "One Thousand Two Hundred Fifty Pesos and 50/100", as section 8 of the form asks. */
export function pesosInWords(amount: string): string {
  const centavos = toCentavos(amount);
  const sen = Number(centavos % BigInt(100));
  let pesos = centavos / BigInt(100);

  if (centavos <= BigInt(0)) return "";

  const groups: string[] = [];

  for (let scale = 0; pesos > BigInt(0) && scale < SCALES.length; scale += 1) {
    const group = Number(pesos % BigInt(1000));

    if (group > 0) groups.unshift(`${hundredsInWords(group)}${SCALES[scale]}`);
    pesos /= BigInt(1000);
  }

  return `${groups.join(" ") || "Zero"} Pesos${sen ? ` and ${String(sen).padStart(2, "0")}/100` : ""}`;
}

export const PROPOSAL_PURPOSE_LABELS = { budget_proposal: "For Budget Proposal", project_implementation: "For Project Implementation" } as const;
export const FUND_MANAGEMENT_LABELS = { centrally_managed: "Centrally Managed Fund", decentralized: "Decentralized Fund" } as const;
export const VENUE_MODE_LABELS = { online: "Online", onsite: "Onsite", hybrid: "Hybrid" } as const;

function ProposalHeading({ children }: { children: ReactNode }) {
  return <h2 className="mt-5 mb-1.5 text-[11px] font-bold">{children}</h2>;
}

function InfoRow({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <tr>
      <th scope="row" className={cn(F_LABEL, "w-40 text-left")}>
        {label}
      </th>
      <td className={F_CELL}>{children || " "}</td>
    </tr>
  );
}

function BlankRow({ columns }: { columns: number }) {
  return (
    <tr>
      {Array.from({ length: columns }, (_, index) => (
        <td key={index} className={cn(F_CELL, "h-7")} />
      ))}
    </tr>
  );
}

/**
 * The Project Proposal in the layout of the form on file. Signatories carry
 * the role only: the names and designations BRHMC signs with are not confirmed yet.
 */
export function ProjectProposalForm({ proposal }: { proposal: Proposal }) {
  const details = proposal.formDetails;
  const fundSource = details?.fundSource || proposal.sections.wfp.fundSource;
  const grandTotal = sumAmounts(proposal.lineItems.map((item) => item.amount));
  const venue = [details?.venueMode ? VENUE_MODE_LABELS[details.venueMode] : "", details?.venue].filter(Boolean).join(": ");
  const budgetProposal = details?.purpose === "budget_proposal";
  const centrallyManaged = budgetProposal && details?.fundManagement === "centrally_managed";

  return (
    <FormSheet>
      <div className="grid grid-cols-[1fr_minmax(16rem,1fr)]">
        <div className="flex items-center border border-slate-500 border-r-0 px-3 text-[11px] font-semibold uppercase">{AGENCY_NAME}</div>
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <td colSpan={2} className={cn(F_CELL, "text-center font-semibold uppercase")}>
                Project Proposal
              </td>
            </tr>
            {["Document Reference No.", "Effectivity Date", "Version No."].map((label) => (
              <tr key={label}>
                <td className={cn(F_CELL, "text-center")}>{label}</td>
                <td className={cn(F_CELL, "text-center")}>{" "}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ProposalHeading>1. Basic Information</ProposalHeading>
      <table className="w-full border-collapse">
        <tbody>
          <tr>
            <th scope="row" className={cn(F_LABEL, "w-40 text-left")}>
              Purpose
            </th>
            <td className={F_CELL}>
              <p className="flex items-center gap-2">
                {CHECK(budgetProposal)} {PROPOSAL_PURPOSE_LABELS.budget_proposal}
              </p>
              <p className="mt-1 ml-6 flex items-center gap-2">
                {CHECK(centrallyManaged)} {FUND_MANAGEMENT_LABELS.centrally_managed}
              </p>
              <p className="mt-1 ml-6 flex items-center gap-2">
                {CHECK(budgetProposal && details?.fundManagement === "decentralized")} {FUND_MANAGEMENT_LABELS.decentralized}
              </p>
              <p className="mt-1 flex items-center gap-2">
                {CHECK(details?.purpose === "project_implementation")} {PROPOSAL_PURPOSE_LABELS.project_implementation}
              </p>
            </td>
          </tr>
          <InfoRow label="Type of Project">{details?.projectType || proposal.category}</InfoRow>
          <InfoRow label="Title">{proposal.title}</InfoRow>
          <InfoRow label="Schedule">{details?.schedule}</InfoRow>
          <InfoRow label="Venue / Area">{venue}</InfoRow>
          <InfoRow label="Total Cost">{money(proposal.estimatedAmount)}</InfoRow>
          <InfoRow label="Fund Source">{fundSource}</InfoRow>
          <tr>
            <th scope="row" className={cn(F_LABEL, "text-left")}>
              Target Participants
            </th>
            <td className={F_CELL}>
              <p>Internal : {details?.participantsInternal}</p>
              <p>External : {details?.participantsExternal}</p>
            </td>
          </tr>
          <InfoRow label="Proponent">{`${proposal.proponentName} — ${officeName(proposal.officeId)}`}</InfoRow>
        </tbody>
      </table>

      <ProposalHeading>2. Rationale</ProposalHeading>
      <RichText html={proposal.justification} className="text-[11px]" emptyText=" " />

      <ProposalHeading>3. Objectives</ProposalHeading>
      <RichText html={proposal.objective} className="text-[11px]" emptyText=" " />

      <ProposalHeading>4. GAD Result Statement</ProposalHeading>
      {details?.gadResultStatement ? <p className="text-[11px] whitespace-pre-line">{details.gadResultStatement}</p> : null}
      <p className="mt-1 text-[10px] italic text-slate-600">[If the proposed program is Gender-responsive, attach the accomplished HGDG Checklist]</p>

      <ProposalHeading>5. Work Plan and Timetable</ProposalHeading>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={F_HEAD}>Activity</th>
            <th className={F_HEAD}>Target output</th>
            <th className={F_HEAD}>Division/ Person</th>
            <th className={cn(F_HEAD, "w-28")}>Date</th>
          </tr>
        </thead>
        <tbody>
          {details?.workPlan.length ? (
            details.workPlan.map((row) => (
              <tr key={row.id}>
                <td className={F_CELL}>{row.activity}</td>
                <td className={F_CELL}>{row.targetOutput}</td>
                <td className={F_CELL}>{row.responsible}</td>
                <td className={F_CELL}>{row.date}</td>
              </tr>
            ))
          ) : (
            <BlankRow columns={4} />
          )}
        </tbody>
      </table>

      <ProposalHeading>6. Program of Activities (if applicable)</ProposalHeading>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={cn(F_HEAD, "w-28")}>Time</th>
            <th className={F_HEAD}>Topic</th>
            <th className={F_HEAD}>Responsible Person</th>
          </tr>
        </thead>
        <tbody>
          {details?.program.length ? (
            details.program.map((row) => (
              <tr key={row.id}>
                <td className={F_CELL}>{row.time}</td>
                <td className={F_CELL}>{row.topic}</td>
                <td className={F_CELL}>{row.responsible}</td>
              </tr>
            ))
          ) : (
            <BlankRow columns={3} />
          )}
        </tbody>
      </table>

      <ProposalHeading>7. Budgetary Requirements</ProposalHeading>
      <p className="mb-1.5 text-[11px]">Estimated funding requirements for the activities are as follows:</p>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={F_HEAD}>Object of Expenditures</th>
            <th className={F_HEAD}>Particulars / Item</th>
            <th className={cn(F_HEAD, "w-16")}>Quantity</th>
            <th className={cn(F_HEAD, "w-24")}>Unit Cost</th>
            <th className={cn(F_HEAD, "w-28")}>Total Cost (Php)</th>
            <th className={F_HEAD}>Funding Source</th>
            <th className={F_HEAD}>Remarks</th>
          </tr>
        </thead>
        <tbody>
          {proposal.lineItems.length > 0 ? (
            proposal.lineItems.map((item) => (
              <tr key={item.id}>
                <td className={F_CELL}>{EXPENSE_CLASS_LABELS[item.expenseClass]}</td>
                <td className={F_CELL}>{item.description}</td>
                <td className={cn(F_CELL, "text-right tabular-nums")}>{`${formatNumber(item.quantity)} ${item.unit}`.trim()}</td>
                <td className={cn(F_CELL, "whitespace-nowrap text-right tabular-nums")}>{money(item.unitCost)}</td>
                <td className={cn(F_CELL, "whitespace-nowrap text-right tabular-nums")}>{money(item.amount)}</td>
                <td className={F_CELL}>{fundSource}</td>
                <td className={F_CELL} />
              </tr>
            ))
          ) : (
            <BlankRow columns={7} />
          )}
          <tr>
            <td colSpan={4} className={cn(F_CELL, "text-right font-bold")}>
              Grand Total
            </td>
            <td className={cn(F_CELL, "whitespace-nowrap text-right font-bold tabular-nums")}>{money(grandTotal)}</td>
            <td className={F_CELL} />
            <td className={F_CELL} />
          </tr>
        </tbody>
      </table>

      <ProposalHeading>8. Fund Source</ProposalHeading>
      <p className="text-[11px]">
        The budget amounting to <span className="font-semibold">{pesosInWords(grandTotal) || "[Amount in words]"}</span> ({money(grandTotal) || "PHP 0.00"}) is needed for the conduct of the proposed activities and shall be charged against the{" "}
        <span className="font-semibold">{fundSource || "[Fund Source]"}</span>.
      </p>

      <div className="mt-8 grid grid-cols-3 gap-x-10 gap-y-6">
        <Signatory caption="Prepared by :" name={proposal.proponentName} position="Project Proponent" date={proposal.submittedAt} />
        <Signatory caption="Reviewed by :" position="Division Head" date={proposal.endorsedAt} />
        <Signatory caption="Recommending Approval by :" position="Budget Officer" />
        {centrallyManaged ? <Signatory caption="Noted by :" role="(Centrally Managed Fund only)" position="Fund Manager" /> : null}
        <Signatory caption="Approved by :" position="Head of the Procuring Entity" />
      </div>

      <p className="mt-6 text-center text-[9px] text-slate-600">
        This document contains information of the {AGENCY_NAME}.
        <br />
        Any disclosure and reproduction are prohibited except upon written permission by the {AGENCY_NAME}.
      </p>
    </FormSheet>
  );
}

/* ------------------------------------------------------------------ */
/* HGDG checklist — Box 5 and Box 6                                    */
/* ------------------------------------------------------------------ */

function score2(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : value.toFixed(2);
}

function HgdgBox({ stage, section }: { stage: HgdgStage; section: HgdgSection }) {
  const responses = hgdgResponsesOf(section);
  const elements = HGDG_CHECKLIST.filter((element) => element.stage === stage);

  return (
    <table className="mt-3 w-full border-collapse">
      <caption className="mb-1 text-left text-[11px] font-bold">{HGDG_STAGE_LABELS[stage]}</caption>
      <thead>
        <tr>
          <th rowSpan={2} className={F_HEAD}>
            Element and Item/Question
            <br />
            <span className="font-normal">(Col. 1)</span>
          </th>
          <th colSpan={3} className={F_HEAD}>
            Response <span className="font-normal">(Col. 2)</span>
          </th>
          <th rowSpan={2} className={cn(F_HEAD, "w-16")}>
            Score for an Element
            <br />
            <span className="font-normal">(Col. 3)</span>
          </th>
          <th rowSpan={2} className={cn(F_HEAD, "w-44")}>
            Gender Issues identified / Remarks
            <br />
            <span className="font-normal">(Col. 4)</span>
          </th>
        </tr>
        <tr>
          {HGDG_RESPONSES.map((option) => (
            <th key={option.value} className={cn(F_HEAD, "w-11 px-1")}>
              {option.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {elements.map((element) => {
          const single = element.items.length === 1;
          const elementScore = hgdgElementScore(element, responses);

          return element.items.map((item, index) => (
            <tr key={item.code}>
              <td className={F_CELL}>
                {index === 0 ? (
                  <span className="block font-semibold">
                    {element.number}. {element.title}
                  </span>
                ) : null}
                {single ? (item.text === element.title ? null : item.text) : <span className="block pl-3">{`${item.code} ${item.text}`}</span>}
              </td>
              {HGDG_RESPONSES.map((option) => (
                <td key={option.value} className={cn(F_CELL, "text-center")}>
                  {responses[item.code] === option.value ? "✓" : ""}
                </td>
              ))}
              {index === 0 ? (
                <td rowSpan={element.items.length} className={cn(F_CELL, "text-center align-middle font-semibold tabular-nums")}>
                  {score2(elementScore)}
                </td>
              ) : null}
              <td className={F_CELL}>{section.remarks?.[item.code]}</td>
            </tr>
          ));
        })}
        <tr>
          <td colSpan={4} className={cn(F_CELL, "text-right font-bold uppercase")}>
            Total GAD score — project {stage === "identification" ? "identification" : "design"} stage
          </td>
          <td className={cn(F_CELL, "text-center font-bold tabular-nums")}>{score2(hgdgStageScore(section.scores, stage))}</td>
          <td className={F_CELL} />
        </tr>
      </tbody>
    </table>
  );
}

/** The accomplished HGDG checklist with its totals, interpretation and GAD attribution. */
export function HgdgChecklistForm({ section, projectName, fiscalYear, fiscalYearAmount }: { section: HgdgSection; projectName?: string; fiscalYear?: number; fiscalYearAmount?: string }) {
  const total = hgdgScore(section.scores);
  const band = hgdgBand(total);
  const complete = section.scores.length > 0 && section.scores.every((value) => value !== null && value !== undefined);
  const attributed = fiscalYearAmount ? hgdgAttributedAmount(total, fiscalYearAmount) : "";

  return (
    <FormSheet>
      <h1 className="text-center text-xs font-bold uppercase">HGDG Checklist</h1>
      <p className="text-center text-[11px]">Harmonized Gender and Development Guidelines — {AGENCY_NAME}</p>
      {projectName ? (
        <p className="mt-3 text-[11px]">
          <span className="font-semibold">Program / Project / Activity:</span> {projectName}
        </p>
      ) : null}
      {section.genderIssue ? (
        <p className="mt-1 text-[11px]">
          <span className="font-semibold">Gender issue or concern addressed:</span> {section.genderIssue}
        </p>
      ) : null}

      <HgdgBox stage="identification" section={section} />
      <HgdgBox stage="design" section={section} />

      <table className="mt-3 w-full border-collapse">
        <tbody>
          <tr>
            <th scope="row" className={cn(F_LABEL, "text-left uppercase")}>
              Total GAD score
            </th>
            <td className={cn(F_CELL, "w-40 text-center font-bold tabular-nums")}>{complete ? `${total.toFixed(2)} of ${HGDG_MAX_SCORE}` : " "}</td>
          </tr>
          <tr>
            <th scope="row" className={cn(F_LABEL, "text-left uppercase")}>
              Interpretation of the GAD score
            </th>
            <td className={cn(F_CELL, "text-center")}>{complete ? band.label : " "}</td>
          </tr>
          <tr>
            <th scope="row" className={cn(F_LABEL, "text-left uppercase")}>
              Budget{fiscalYear ? ` for FY ${fiscalYear}` : " for the year"} that may be attributed to the GAD budget
            </th>
            <td className={cn(F_CELL, "text-center tabular-nums")}>{complete ? `${band.attribution}%${attributed ? ` — ${formatMoney(attributed)}` : ""}` : " "}</td>
          </tr>
        </tbody>
      </table>

      <p className="mt-2 text-[10px] text-slate-600">The division’s self-rating is not final. It is pre-evaluated by the GAD Focal Point System, with the means of verification named in the remarks attached.</p>
      {section.notes ? <p className="mt-1 text-[11px]">{section.notes}</p> : null}
    </FormSheet>
  );
}
