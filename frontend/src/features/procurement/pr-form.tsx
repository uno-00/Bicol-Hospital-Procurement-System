"use client";

import { formatMoney, formatNumber } from "@/lib/format";
import type { PurchaseRequest } from "@/mock/modules/procurement/types";
import { officeName } from "@/mock/people";
import { formatLongDate } from "@/features/contracts/format";
import { lineTotal } from "./pr-logic";

const CELL = "border border-slate-500 px-2 py-1 align-top text-[12px]";
const HEAD = `${CELL} bg-slate-100 text-center font-semibold print:bg-transparent`;

function Signer({ caption, name, designation, date }: { caption: string; name?: string; designation?: string; date?: string }) {
  return (
    <td className={`${CELL} w-1/2`}>
      <p className="font-semibold">{caption}</p>
      <dl className="mt-2 grid grid-cols-[7rem_1fr] gap-y-2">
        <dt>Signature:</dt>
        <dd className="border-b border-slate-400" />
        <dt>Printed Name:</dt>
        <dd className="border-b border-slate-400 font-semibold uppercase">{name ?? ""}</dd>
        <dt>Designation:</dt>
        <dd className="border-b border-slate-400">{designation ?? ""}</dd>
        <dt>Date:</dt>
        <dd className="border-b border-slate-400">{date ? formatLongDate(date) : ""}</dd>
      </dl>
    </td>
  );
}

/**
 * The Purchase Request as a printed form: entity and office, PR number and date, the item
 * lines with unit cost and total, the purpose, and the Requested by / Approved by blocks.
 * GPPB issues no standard PR form, so this layout is the system's own and is pending BRHMC
 * approval (docs/09 item 24).
 */
export function PurchaseRequestForm({ pr, requesterTitle, approverTitle }: { pr: PurchaseRequest; requesterTitle?: string; approverTitle?: string }) {
  return (
    <article className="mx-auto max-w-3xl font-serif text-slate-900">
      <header className="text-center">
        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-600">Republic of the Philippines · Department of Health</p>
        <p className="mt-1 text-lg font-bold uppercase">Bicol Regional Hospital and Medical Center</p>
        <h2 className="mt-3 text-base font-bold uppercase tracking-widest">Purchase Request</h2>
      </header>

      <table className="mt-4 w-full border-collapse">
        <tbody>
          <tr>
            <td className={CELL} colSpan={3}>
              <span className="font-semibold">Entity Name:</span> Bicol Regional Hospital and Medical Center
            </td>
            <td className={CELL} colSpan={3}>
              <span className="font-semibold">Fund:</span> {pr.fundSource}
            </td>
          </tr>
          <tr>
            <td className={CELL} colSpan={3}>
              <span className="font-semibold">Office/Section:</span> {officeName(pr.officeId)}
            </td>
            <td className={CELL} colSpan={3}>
              <span className="font-semibold">PR No.:</span> {pr.number}
              <br />
              <span className="font-semibold">Date:</span> {formatLongDate(pr.submittedAt ?? pr.createdAt)}
              <br />
              <span className="font-semibold">Final PPMP item:</span> {pr.ppmpItemRef}
            </td>
          </tr>
          <tr>
            <th className={HEAD}>Item No.</th>
            <th className={HEAD}>Unit</th>
            <th className={HEAD}>Item Description</th>
            <th className={HEAD}>Quantity</th>
            <th className={HEAD}>Unit Cost</th>
            <th className={HEAD}>Total Cost</th>
          </tr>
          {pr.lineItems.map((line, index) => (
            <tr key={line.id} className="break-inside-avoid">
              <td className={`${CELL} text-center`}>{index + 1}</td>
              <td className={`${CELL} text-center`}>{line.unit}</td>
              <td className={CELL}>
                <p className="font-medium">{line.description}</p>
                {line.specification ? <p className="mt-0.5 text-[11px]">{line.specification}</p> : null}
              </td>
              <td className={`${CELL} text-center tabular-nums`}>{formatNumber(line.quantity)}</td>
              <td className={`${CELL} whitespace-nowrap text-right tabular-nums`}>{formatMoney(line.unitCost)}</td>
              <td className={`${CELL} whitespace-nowrap text-right tabular-nums`}>{formatMoney(lineTotal(line))}</td>
            </tr>
          ))}
          <tr>
            <td className={`${CELL} text-right font-bold`} colSpan={5}>
              TOTAL
            </td>
            <td className={`${CELL} whitespace-nowrap text-right font-bold tabular-nums`}>{formatMoney(pr.total)}</td>
          </tr>
          <tr>
            <td className={CELL} colSpan={6}>
              <span className="font-semibold">Purpose:</span> {pr.purpose}
            </td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border-collapse break-inside-avoid">
        <tbody>
          <tr>
            <Signer caption="Requested by:" name={pr.requestedByName} designation={requesterTitle} date={pr.submittedAt} />
            <Signer caption="Approved by:" name={pr.approvedByName} designation={pr.approvedByName ? approverTitle : undefined} date={pr.approvedAt} />
          </tr>
        </tbody>
      </table>
      <p className="mt-6 border-t border-slate-200 pt-2 text-[10px] leading-snug text-slate-500">
        Printed from the BPMS. GPPB issues no standard Purchase Request form; this layout is pending BRHMC approval. Signatures are applied on paper.
      </p>
    </article>
  );
}
