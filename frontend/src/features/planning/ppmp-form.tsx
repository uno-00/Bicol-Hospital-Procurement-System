import { cn } from "@/lib/cn";
import { richTextToPlain } from "@/components/ui/rich-text";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { fundLabel, indicativeModeFor, scheduleFor } from "@/mock/modules/planning/logic";
import type { IndicativePpmp, PpmpLine, Proposal } from "@/mock/modules/planning/types";
import { officeById, OFFICES } from "@/mock/people";
import { AGENCY_NAME, F_CELL, F_HEAD, FormSheet } from "./official-forms";

/**
 * The Project Procurement Management Plan form: header with the PPMP number
 * and the Indicative / Final boxes, twelve numbered columns in three groups,
 * the TOTAL BUDGET row and the Prepared by / Submitted by blocks. Each line of
 * the plan is one row; the proposal behind it supplies the description,
 * quantity and size, supporting documents and remarks.
 */

/** "04/2026" from "2026-04" or a date. */
function monthYear(value: string | undefined): string {
  if (!value) return "";

  const [year, month] = value.split("-");

  return year && month ? `${month}/${year}` : "";
}

/** Column 2 — Goods, Infrastructure or Consulting Services, per the guide (services are Goods (General Support Services)). */
function projectType(category: string): string {
  if (/infrastructure/i.test(category)) return "Infrastructure";
  if (/services/i.test(category)) return "Goods (General Support Services)";

  return "Goods";
}

function planBox(on: boolean) {
  return <span className="inline-block size-3.5 border border-slate-800 text-center align-middle text-[10px] leading-[13px]">{on ? "✓" : ""}</span>;
}

function Signatory({ caption, name, position, unitLabel, date }: { caption: string; name?: string; position?: string; unitLabel: string; date?: string }) {
  return (
    <div className="text-[11px]">
      <p>{caption}</p>
      <div className="mt-9 text-center">
        <p className="border-t border-slate-800 pt-0.5 font-semibold uppercase">{name || " "}</p>
        <p>Signature over Printed Name</p>
        <p>{position || "Position/Designation"}</p>
        <p className="italic underline">[{unitLabel}]</p>
      </div>
      <p className="mt-3">Date : {date ? formatDate(date) : "____________"}</p>
    </div>
  );
}

/** A line of the form. A Final PPMP line carries its decided mode instead of the indicative one. */
export type PpmpPrintLine = PpmpLine & { modeLabel?: string };

interface RowProps {
  line: PpmpPrintLine;
  proposal?: Proposal;
  fiscalYear: number;
  ppmp: Pick<IndicativePpmp, "revisionReason" | "version">;
}

function Row({ line, proposal, fiscalYear, ppmp }: RowProps) {
  const indicative = indicativeModeFor(line.amount, proposal?.spineKey);
  const mode = line.modeLabel ? { label: line.modeLabel, code: /competitive bidding/i.test(line.modeLabel) ? "competitive_bidding" : "other" } : indicative;
  const schedule = scheduleFor(fiscalYear, line.schedule);
  const items = proposal ? proposal.lineItems.filter((item) => (item.expenseClass ?? proposal.expenseClass) === line.expenseClass) : [];
  const multiYear = proposal && proposal.yearAmounts.length > 1;
  const lastYear = multiYear ? Math.max(...proposal.yearAmounts.map((year) => year.fiscalYear)) : fiscalYear;
  const deliveryFrom = monthYear(schedule.signing);
  const deliveryTo = multiYear ? `12/${lastYear}` : "";
  const documents = [
    "Market Scoping Checklist",
    ...(proposal && proposal.sections.tor.complete ? [line.expenseClass === "CO" ? "Technical Specifications" : "Terms of Reference"] : []),
    ...(proposal ? Array.from(new Set(proposal.documents.map((document) => document.kind))).filter((kind) => !/market scoping|terms of reference/i.test(kind)) : []),
  ];
  const remarks = [
    multiYear && proposal ? `Multi-year contract — ${formatMoney(proposal.estimatedAmount)} for FY ${proposal.yearAmounts[0].fiscalYear}–${lastYear}${line.requiresMyca ? " (MYCA)" : ""}` : null,
    ppmp.revisionReason ? `Basis of change from PPMP No. ${ppmp.version - 1}: ${ppmp.revisionReason}` : null,
  ].filter(Boolean);

  return (
    <tr className="break-inside-avoid">
      <td className={F_CELL}>
        <p className="font-medium">{line.description}</p>
        {proposal ? <p className="mt-1">{richTextToPlain(proposal.objective)}</p> : null}
        <p className="mt-1 text-[10px] text-slate-600">{line.proposalNo}</p>
      </td>
      <td className={cn(F_CELL, "text-center")}>{projectType(line.category)}</td>
      <td className={F_CELL}>
        <p className="font-medium">Quantity :</p>
        {items.length > 0 ? (
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                {formatNumber(item.quantity)} {item.unit} {item.description}
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {formatNumber(line.quantity)} {line.unit}
          </p>
        )}
        <p className="mt-1 font-medium">Size :</p>
        <p>{proposal && proposal.sections.tor.specifications ? richTextToPlain(proposal.sections.tor.specifications) : "As specified in the attached Technical Specifications"}</p>
      </td>
      <td className={cn(F_CELL, "text-center")}>{mode.label}</td>
      <td className={cn(F_CELL, "text-center")}>{mode.code === "competitive_bidding" ? "Yes" : "No"}</td>
      <td className={cn(F_CELL, "text-center tabular-nums")}>{monthYear(schedule.posting)}</td>
      <td className={cn(F_CELL, "text-center tabular-nums")}>{monthYear(schedule.award)}</td>
      <td className={cn(F_CELL, "text-center tabular-nums")}>{deliveryTo ? `${deliveryFrom} to ${deliveryTo}` : deliveryFrom}</td>
      <td className={F_CELL}>{fundLabel(line.fundSource, fiscalYear)}</td>
      <td className={cn(F_CELL, "whitespace-nowrap text-right tabular-nums")}>{formatMoney(line.amount)}</td>
      <td className={F_CELL}>
        <ul>
          {documents.map((document) => (
            <li key={document}>{document}</li>
          ))}
        </ul>
      </td>
      <td className={F_CELL}>{remarks.length > 0 ? remarks.map((remark) => <p key={remark as string}>{remark}</p>) : " "}</td>
    </tr>
  );
}

const GROUP_HEAD = cn(F_HEAD, "uppercase");

/** Width of columns 1 to 12, in percent. The description and quantity columns get the room so rows stay short in print. */
const COLUMN_WIDTHS = [12.5, 7, 15, 8, 7, 6.5, 6.5, 7.5, 7, 9.5, 8, 5.5];

export function PpmpPrintForm({
  ppmp,
  proposals,
  preparedBy,
  preparedPosition,
  preparedOn,
  final = false,
}: {
  ppmp: Pick<IndicativePpmp, "scope" | "officeId" | "divisionId" | "fiscalYear" | "version" | "totalAmount" | "revisionReason"> & { lines: PpmpPrintLine[] };
  /** Ticks the Final box instead of Indicative. */
  final?: boolean;
  proposals: Map<string, Proposal>;
  preparedBy: string;
  preparedPosition: string;
  preparedOn?: string;
}) {
  const office = ppmp.scope === "agency" ? OFFICES.find((item) => item.parentId === null) : officeById(ppmp.scope === "office" ? ppmp.officeId : ppmp.divisionId);
  const lines = [...ppmp.lines].sort((a, b) => a.lineNo - b.lineNo);
  const head = office?.headName;

  return (
    <FormSheet landscape>
      <p className="text-center text-xs font-bold">[Agency Letterhead with Logo]</p>
      <p className="text-center text-[11px] uppercase text-slate-600">{AGENCY_NAME}</p>
      <h1 className="mt-2 text-center text-sm font-bold uppercase">
        Project Procurement Management Plan (PPMP) No. <span className="inline-block min-w-8 border-b border-slate-800 px-1 text-center">{ppmp.version}</span>
      </h1>
      <p className="mt-1 flex items-center justify-center gap-8 text-xs font-bold uppercase">
        <span className="inline-flex items-center gap-2">
          {planBox(!final)} Indicative
        </span>
        <span className="inline-flex items-center gap-2">
          {planBox(final)} Final
        </span>
      </p>

      <dl className="mt-4 text-xs font-bold">
        <div className="flex gap-2">
          <dt>Fiscal Year :</dt>
          <dd className="font-normal">{ppmp.fiscalYear}</dd>
        </div>
        <div className="flex gap-2">
          <dt>End-User or Implementing Unit:</dt>
          <dd className="font-normal">{office?.name ?? "—"}</dd>
        </div>
      </dl>

      <table className="mt-3 w-full table-fixed border-collapse [&_th]:[overflow-wrap:anywhere] print:[&_td]:px-1 print:[&_td]:text-[9.5px] print:[&_th]:px-1 print:[&_th]:text-[9px]">
        <colgroup>
          {COLUMN_WIDTHS.map((width, index) => (
            <col key={index} style={{ width: `${width}%` }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th colSpan={5} className={GROUP_HEAD}>
              Procurement Project Details
            </th>
            <th colSpan={3} className={GROUP_HEAD}>
              Projected Timeline (MM/YYYY)
            </th>
            <th colSpan={2} className={GROUP_HEAD}>
              Funding Details
            </th>
            <th rowSpan={2} className={cn(GROUP_HEAD, "align-middle")}>
              Attached
              <br />
              Supporting
              <br />
              Documents
            </th>
            <th rowSpan={2} className={cn(GROUP_HEAD, "align-middle")}>
              Remarks
            </th>
          </tr>
          <tr>
            <th className={F_HEAD}>
              General Description and Objective
              <br />
              of the Project to be Procured
            </th>
            <th className={F_HEAD}>
              Type of the Project
              <br />
              to be Procured
              <br />
              (whether Goods, Infrastructure and Consulting Services)
            </th>
            <th className={F_HEAD}>
              Quantity and Size of the Project
              <br />
              to be Procured
            </th>
            <th className={F_HEAD}>
              Recommended
              <br />
              Mode of
              <br />
              Procurement
            </th>
            <th className={F_HEAD}>
              Pre-Procurement
              <br />
              Conference,
              <br />
              if applicable
              <br />
              (Yes/No)
            </th>
            <th className={F_HEAD}>
              Start of
              <br />
              Procurement
              <br />
              Activity
            </th>
            <th className={F_HEAD}>
              End of
              <br />
              Procurement
              <br />
              Activity
            </th>
            <th className={F_HEAD}>
              Expected
              <br />
              Delivery/
              <br />
              Implementation Period
            </th>
            <th className={F_HEAD}>Source of Funds</th>
            <th className={F_HEAD}>
              Estimated
              <br />
              Budget /
              <br />
              Authorized
              <br />
              Budgetary
              <br />
              Allocation
              <br />
              (PhP)
            </th>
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
          {lines.length === 0 ? (
            <tr>
              <td colSpan={12} className={cn(F_CELL, "py-6 text-center text-slate-500")}>
                No lines — refresh the lines from the approved proposals first.
              </td>
            </tr>
          ) : (
            lines.map((line) => <Row key={line.id} line={line} proposal={proposals.get(line.proposalId)} fiscalYear={ppmp.fiscalYear} ppmp={ppmp} />)
          )}
          <tr>
            <td colSpan={8} className="border-0" />
            <td className={cn(F_CELL, "font-bold uppercase")}>Total Budget:</td>
            <td className={cn(F_CELL, "whitespace-nowrap text-right font-bold tabular-nums")}>{formatMoney(ppmp.totalAmount)}</td>
            <td colSpan={2} className="border-0" />
          </tr>
        </tbody>
      </table>

      <div className="mt-6 grid max-w-2xl break-inside-avoid grid-cols-2 gap-16 px-10">
        <Signatory caption="Prepared by:" name={preparedBy} position={preparedPosition} unitLabel="End-User or Implementing Unit" date={preparedOn} />
        <Signatory caption="Submitted by:" name={head} position={head && office ? `Head, ${office.shortName}` : undefined} unitLabel="Head of the End-User or Implementing Unit" />
      </div>
    </FormSheet>
  );
}
