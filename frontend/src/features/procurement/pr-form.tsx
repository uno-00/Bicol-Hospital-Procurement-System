"use client";

import { formatMoney, formatNumber } from "@/lib/format";
import { signatoryFor, useSignatories } from "@/lib/api/signatory-sync";
import type { PurchaseRequest } from "@/mock/modules/procurement/types";
import { officeById, officeName } from "@/mock/people";
import { formatLongDate } from "@/features/contracts/format";
import { lineTotal } from "./pr-logic";

const CELL = "border border-slate-500 px-2 py-1 align-top text-[12px]";
const HEAD = `${CELL} bg-slate-100 text-center font-semibold print:bg-transparent`;

function Signer({ caption, name, designation }: { caption: string; name?: string; designation?: string }) {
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
      </dl>
    </td>
  );
}

/**
 * The Purchase Request in the layout of COA Government Accounting Manual Appendix 60: entity name,
 * fund cluster, office/section, PR No. and date, responsibility center code; stock/property no., unit,
 * item description, quantity, unit cost and total cost; purpose; Requested by and Approved by. The
 * approving official is the one designated in Administration → Signatories on the approval date.
 */
export function PurchaseRequestForm({ pr, requesterTitle, approverTitle }: { pr: PurchaseRequest; requesterTitle?: string; approverTitle?: string }) {
  useSignatories();
  const approver = signatoryFor("pr_approver", pr.approvedAt);

  return (
    <article className="mx-auto max-w-3xl font-serif text-slate-900">
      <p className="text-right text-[10px] italic text-slate-600">Appendix 60</p>
      <h2 className="text-center text-base font-bold uppercase tracking-widest">Purchase Request</h2>

      <table className="mt-4 w-full border-collapse">
        <tbody>
          <tr>
            <td className={CELL} colSpan={3}>
              <span className="font-semibold">Entity Name:</span> Bicol Regional Hospital and Medical Center
            </td>
            <td className={CELL} colSpan={3}>
              <span className="font-semibold">Fund Cluster:</span> {pr.fundSource}
            </td>
          </tr>
          <tr>
            <td className={CELL} colSpan={2}>
              <span className="font-semibold">Office/Section:</span>
              <br />
              {officeName(pr.officeId)}
            </td>
            <td className={CELL} colSpan={2}>
              <span className="font-semibold">PR No.:</span> {pr.number}
              <br />
              <span className="font-semibold">Responsibility Center Code:</span> {officeById(pr.officeId)?.code ?? ""}
            </td>
            <td className={CELL} colSpan={2}>
              <span className="font-semibold">Date:</span> {formatLongDate(pr.submittedAt ?? pr.createdAt)}
            </td>
          </tr>
          <tr>
            <th className={HEAD}>Stock/ Property No.</th>
            <th className={HEAD}>Unit</th>
            <th className={HEAD}>Item Description</th>
            <th className={HEAD}>Quantity</th>
            <th className={HEAD}>Unit Cost</th>
            <th className={HEAD}>Total Cost</th>
          </tr>
          {pr.lineItems.map((line) => (
            <tr key={line.id} className="break-inside-avoid">
              <td className={`${CELL} text-center`} />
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
            <Signer caption="Requested by:" name={pr.requestedByName} designation={requesterTitle} />
            <Signer caption="Approved by:" name={approver?.name ?? pr.approvedByName} designation={approver?.title ?? (pr.approvedByName ? approverTitle : undefined)} />
          </tr>
        </tbody>
      </table>
      <p className="mt-6 border-t border-slate-200 pt-2 text-[10px] leading-snug text-slate-500">
        Printed from the BPMS in the layout of the COA Government Accounting Manual, Appendix 60. Final PPMP item {pr.ppmpItemRef}. Signatures are applied on paper.
      </p>
    </article>
  );
}
