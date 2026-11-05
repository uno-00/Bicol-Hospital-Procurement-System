import { useSignatories } from "@/lib/api/signatory-sync";
import { cn } from "@/lib/cn";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney } from "@/lib/format";
import { AGENCY_NAME, F_CELL, F_HEAD, FormSheet } from "./official-forms";

/**
 * The Annual Procurement Plan in the GPPB standard form (GPPB Resolution No. 03-2025,
 * "Indicative, Final, and Updated APP"): the plan-type boxes, twelve numbered columns in
 * three groups, the Miscellaneous Items and CSE sections, the three totals and the
 * Prepared by (BAC Secretariat) / Recommended by (BAC Chairperson) / Approved by (HoPE)
 * blocks. A cell the system holds no data for is left blank to be filled in by hand.
 */

export interface AppFormRow {
  key: string;
  title: string;
  endUser: string;
  description: string;
  mode: string;
  /** Column 5. Undefined when the plan does not record it. */
  earlyProcurement?: boolean;
  /** Column 6. */
  evaluationCriteria?: string;
  /** YYYY-MM. */
  start?: string;
  /** YYYY-MM. */
  end?: string;
  fundSource: string;
  budget: string;
  strategy?: string;
  remarks?: string;
}

export interface AppFormSigner {
  name?: string;
  position?: string;
  date?: string;
}

/** "04/2026" from "2026-04" or a date. */
function monthYear(value: string | undefined): string {
  if (!value) return "";

  const [year, month] = value.split("-");

  return year && month ? `${month}/${year}` : "";
}

function planBox(on: boolean) {
  return <span className="inline-block size-3.5 border border-slate-800 text-center align-middle text-[10px] leading-[13px]">{on ? "✓" : ""}</span>;
}

function Signatory({ caption, authority, signer, unitLabel }: { caption: string; authority?: string; signer?: AppFormSigner; unitLabel: string }) {
  return (
    <div className="text-[11px]">
      <p>{caption}</p>
      {authority ? <p>{authority}</p> : null}
      <div className="mt-9 text-center">
        <p className="border-t border-slate-800 pt-0.5 font-semibold uppercase">{signer?.name || " "}</p>
        <p>Signature over Printed Name</p>
        <p>{signer?.position || "Position/Designation"}</p>
        <p className="font-semibold">{unitLabel}</p>
      </div>
      <p className="mt-3">Date : {signer?.date ? formatDate(signer.date) : "____________"}</p>
    </div>
  );
}

const GROUP_HEAD = cn(F_HEAD, "uppercase");

/** Width of columns 1 to 12, in percent. */
const COLUMN_WIDTHS = [11, 8, 14, 8, 6.5, 8.5, 6, 6, 8, 8.5, 7.5, 8];

function SectionRow({ label }: { label: string }) {
  return (
    <tr>
      <td colSpan={12} className={cn(F_CELL, "font-semibold")}>
        {label}
      </td>
    </tr>
  );
}

function BlankRow() {
  return (
    <tr>
      {Array.from({ length: 12 }, (_, index) => (
        <td key={index} className={cn(F_CELL, "h-6")} />
      ))}
    </tr>
  );
}

export function AppPrintForm({
  fiscalYear,
  kind,
  version,
  rows,
  total,
  preparedBy,
  recommendedBy,
  approvedBy,
}: {
  fiscalYear: number;
  kind: "indicative" | "final";
  /** Above 1, the form is ticked as an Updated APP with this version number. */
  version: number;
  rows: AppFormRow[];
  total: string;
  preparedBy?: AppFormSigner;
  recommendedBy?: AppFormSigner;
  approvedBy?: AppFormSigner;
}) {
  // Signatures follow Administration → Signatories when designated.
  useSignatories();
  const updated = version > 1;

  return (
    <FormSheet landscape>
      <p className="text-center text-xs font-bold">[Agency Letterhead with Logo]</p>
      <p className="text-center text-[11px] uppercase text-slate-600">{AGENCY_NAME}</p>
      <h1 className="mt-2 text-center text-sm font-bold uppercase">
        Annual Procurement Plan for FY <span className="inline-block min-w-12 border-b border-slate-800 px-1 text-center">{fiscalYear}</span>
      </h1>
      <p className="mt-1 flex flex-wrap items-center justify-center gap-8 text-xs font-bold uppercase">
        <span className="inline-flex items-center gap-2">
          {planBox(kind === "indicative" && !updated)} Indicative
        </span>
        <span className="inline-flex items-center gap-2">
          {planBox(kind === "final" && !updated)} Final
        </span>
        <span className="inline-flex items-center gap-2">
          {planBox(updated)} Updated [Version No. <span className="inline-block min-w-8 border-b border-slate-800 text-center">{updated ? version : ""}</span>]
        </span>
      </p>

      <table className="mt-4 w-full table-fixed border-collapse [&_th]:[overflow-wrap:anywhere] print:[&_td]:px-1 print:[&_td]:text-[9.5px] print:[&_th]:px-1 print:[&_th]:text-[9px]">
        <colgroup>
          {COLUMN_WIDTHS.map((width, index) => (
            <col key={index} style={{ width: `${width}%` }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th colSpan={6} className={GROUP_HEAD}>
              Procurement Project Details
            </th>
            <th colSpan={2} className={GROUP_HEAD}>
              Projected Timeline (MM/YYYY)
            </th>
            <th colSpan={2} className={GROUP_HEAD}>
              Funding Details
            </th>
            <th rowSpan={2} className={cn(GROUP_HEAD, "align-middle")}>
              Procurement Strategy or Tools
            </th>
            <th rowSpan={2} className={cn(GROUP_HEAD, "align-middle")}>
              Remarks
              <span className="block text-[9px] font-normal normal-case">(Other relevant descriptions of the procurement project, if applicable)</span>
            </th>
          </tr>
          <tr>
            <th className={F_HEAD}>Project Title</th>
            <th className={F_HEAD}>End-User or Implementing Unit</th>
            <th className={F_HEAD}>General Description of the Project</th>
            <th className={F_HEAD}>Mode of Procurement</th>
            <th className={F_HEAD}>To be covered by an Early Procurement Activity? (Yes/No)</th>
            <th className={F_HEAD}>Criteria for Bid Evaluation (Including Sustainability and Domestic Preference)</th>
            <th className={F_HEAD}>Start of Procurement Activity</th>
            <th className={F_HEAD}>End of Procurement Activity</th>
            <th className={F_HEAD}>Source of Fund</th>
            <th className={F_HEAD}>Estimated Budget / Approved Budget for the Contract (PhP)</th>
          </tr>
          <tr>
            {Array.from({ length: 12 }, (_, index) => (
              <th key={index} className={cn(F_HEAD, "font-semibold")}>
                Column {index + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <SectionRow label="General Requirements" />
          {rows.length === 0 ? (
            <tr>
              <td colSpan={12} className={cn(F_CELL, "py-6 text-center text-slate-500")}>
                No items in this plan yet.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.key} className="break-inside-avoid">
                <td className={cn(F_CELL, "font-medium")}>{row.title}</td>
                <td className={F_CELL}>{row.endUser}</td>
                <td className={F_CELL}>{row.description}</td>
                <td className={cn(F_CELL, "text-center")}>{row.mode}</td>
                <td className={cn(F_CELL, "text-center")}>{row.earlyProcurement === undefined ? "" : row.earlyProcurement ? "Yes" : "No"}</td>
                <td className={F_CELL}>{row.evaluationCriteria ?? ""}</td>
                <td className={cn(F_CELL, "text-center tabular-nums")}>{monthYear(row.start)}</td>
                <td className={cn(F_CELL, "text-center tabular-nums")}>{monthYear(row.end)}</td>
                <td className={F_CELL}>{row.fundSource}</td>
                <td className={cn(F_CELL, "whitespace-nowrap text-right tabular-nums")}>{formatMoney(row.budget)}</td>
                <td className={F_CELL}>{row.strategy ?? ""}</td>
                <td className={F_CELL}>{row.remarks ?? ""}</td>
              </tr>
            ))
          )}
          <SectionRow label="Miscellaneous Items (for Direct Acquisition only) Sec 32.2 of RA No. 12009" />
          <BlankRow />
          <SectionRow label="Common Use Supplies and Equipment (CSE) to be purchased from PS-DBM (kindly indicate the summary/total amounts only)" />
          <BlankRow />
        </tbody>
      </table>

      <div className="mt-2 flex justify-between gap-6 text-[11px]">
        <p className="italic">Note: Insert additional rows as necessary</p>
        <dl className="min-w-80 space-y-0.5">
          <div className="flex justify-between gap-4">
            <dt>Total Amount of Estimated Budget for EPA Projects:</dt>
            <dd className="tabular-nums">{rows.every((row) => row.earlyProcurement !== undefined) ? formatMoney(sumAmounts(rows.filter((row) => row.earlyProcurement).map((row) => row.budget))) : "____________"}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Total Amount of CSEs to be purchased from PS-DBM:</dt>
            <dd>____________</dd>
          </div>
          <div className="flex justify-between gap-4 font-bold">
            <dt>Total Amount of Estimated Budget:</dt>
            <dd className="tabular-nums">{formatMoney(total)}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-6 grid break-inside-avoid grid-cols-3 gap-12 px-6">
        <Signatory caption="Prepared by:" signer={preparedBy} unitLabel="Bids and Awards Committee Secretariat" />
        <Signatory caption="Recommended by:" authority="By the Authority of the Bids and Awards Committee:" signer={recommendedBy} unitLabel="Bids and Awards Committee Chairperson" />
        <Signatory caption="Approved by:" signer={approvedBy} unitLabel="Head of the Procuring Entity" />
      </div>
    </FormSheet>
  );
}
