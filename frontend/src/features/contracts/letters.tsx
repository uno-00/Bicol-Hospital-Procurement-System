"use client";

import { signatoryFor, useSignatories } from "@/lib/api/signatory-sync";
import type { ReactNode } from "react";
import { formatMoney } from "@/lib/format";
import { supplierById } from "@/mock/directory";
import { NOA_TERMS, SIGNATURE_HONESTY } from "@/mock/modules/contracts/config";
import type { Award, Contract, Delivery } from "@/mock/modules/contracts/types";
import { officeName } from "@/mock/people";
import { amountInWords, formatLongDate } from "./format";

/** Official letter templates (wording pending BRHMC validation — docs/09 item 24). */

function Letterhead({ office = "Office of the Medical Center Chief" }: { office?: string }) {
  return (
    <header className="border-b-2 border-slate-800 pb-3 text-center">
      <p className="text-[11px] uppercase tracking-[0.2em] text-slate-600">Republic of the Philippines · Department of Health</p>
      <p className="mt-1 text-lg font-bold uppercase tracking-wide text-slate-900">Bicol Regional Hospital and Medical Center</p>
      <p className="text-xs text-slate-600">{office}</p>
    </header>
  );
}

function SupplierBlock({ supplierId }: { supplierId: string }) {
  const supplier = supplierById(supplierId);

  if (!supplier) {
    return null;
  }

  return (
    <div className="text-sm leading-relaxed text-slate-800">
      <p className="font-semibold uppercase">{supplier.name}</p>
      <p>{supplier.address}</p>
      {supplier.city || supplier.province ? <p>{[supplier.city, supplier.province].filter(Boolean).join(", ")}</p> : null}
      <p className="mt-2">
        Attention: <span className="font-medium">{supplier.contactName}</span>
        {supplier.contactPosition ? `, ${supplier.contactPosition}` : ""}
      </p>
    </div>
  );
}

function SignatureBlock({ recordedAt, note }: { recordedAt?: string; note?: string }) {
  return (
    <div className="mt-8 text-sm text-slate-800">
      <p>Very truly yours,</p>
      <div className="mt-6 w-64 max-w-full">
        {recordedAt ? (
          <p className="mb-1 rounded border border-dashed border-slate-400 bg-slate-50 px-2 py-1 text-[11px] text-slate-700">
            Approved in the BPMS on {formatLongDate(recordedAt)}. {SIGNATURE_HONESTY}.
          </p>
        ) : (
          <p className="mb-1 h-6" />
        )}
        <p className="border-t border-slate-800 pt-1 font-semibold uppercase">Dr. Victoria Lim</p>
        <p>Medical Center Chief</p>
        <p>Head of the Procuring Entity</p>
      </div>
      {note ? <p className="mt-2 text-xs text-slate-500">{note}</p> : null}
    </div>
  );
}

function Conforme({ label, receivedBy, receivedAt, recordedBy }: { label: string; receivedBy?: string; receivedAt?: string; recordedBy?: string }) {
  return (
    <div className="mt-8 grid gap-4 border-t border-dashed border-slate-300 pt-4 text-sm text-slate-800 sm:grid-cols-2">
      <div>
        <p className="font-semibold">{label}</p>
        <p className="mt-6 border-t border-slate-800 pt-1">{receivedBy ?? "Signature over printed name of the authorised representative"}</p>
      </div>
      <div>
        <p className="font-semibold">Date received</p>
        <p className="mt-6 border-t border-slate-800 pt-1">{receivedAt ? formatLongDate(receivedAt) : " "}</p>
        {recordedBy ? <p className="mt-1 text-xs text-slate-500">Receipt recorded by {recordedBy} from the signed copy.</p> : null}
      </div>
    </div>
  );
}

function Footnote({ children }: { children: ReactNode }) {
  return <p className="mt-8 border-t border-slate-200 pt-2 text-[10px] leading-snug text-slate-500">{children}</p>;
}

export function NoaLetter({ award }: { award: Award }) {
  const supplier = supplierById(award.supplierId);
  const isQuotation = award.modeLabel.toLowerCase().includes("negotiated");

  return (
    <article className="mx-auto max-w-2xl font-serif">
      <Letterhead />
      <div className="mt-6 flex flex-wrap justify-between gap-2 text-sm text-slate-800">
        <p className="font-semibold">{award.noaNo ?? "NOA-2026-___ (assigned on issue)"}</p>
        <p>{award.noaIssuedAt ? formatLongDate(award.noaIssuedAt) : "(date of issue)"}</p>
      </div>
      <div className="mt-5">
        <SupplierBlock supplierId={award.supplierId} />
      </div>
      <h2 className="mt-6 text-center text-base font-bold uppercase tracking-widest text-slate-900">Notice of Award</h2>
      <p className="mt-3 text-sm text-slate-800">
        <span className="font-semibold">Subject:</span> {award.title} ({award.activityRef})
      </p>
      <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-800">
        <p>Dear {supplier?.contactName ?? "Sir/Madam"}:</p>
        <p>
          We are pleased to notify you that your {isQuotation ? "quotation" : "bid"} for the <span className="font-semibold">{award.title}</span>, Reference No.{" "}
          {award.activityRef}, with a contract price equivalent to <span className="font-semibold">{amountInWords(award.amount)}</span> ({formatMoney(award.amount)}), as
          calculated and found responsive by the Bids and Awards Committee in {award.bacResolutionNo}, is hereby accepted.
        </p>
        <p>
          You are required to post the performance security in the form and amount stated in the bidding documents within {NOA_TERMS.performanceSecurityDays} calendar days, and to enter into
          a contract with the Bicol Regional Hospital and Medical Center within {NOA_TERMS.contractSigningDays} calendar days, from receipt of this Notice.
        </p>
        <p>
          Failure to provide the performance security or to enter into the contract within the prescribed period shall constitute sufficient ground for the cancellation of the award and the
          forfeiture of your bid security.
        </p>
      </div>
      <SignatureBlock recordedAt={award.noaIssuedAt} />
      <Conforme label="Conforme" receivedBy={award.noaReceivedBy} receivedAt={award.noaReceivedAt} recordedBy={award.noaReceivedAt ? "the BAC Secretariat" : undefined} />
      <Footnote>
        Generated by the BPMS. The wording and the day counts ({NOA_TERMS.performanceSecurityDays} and {NOA_TERMS.contractSigningDays} calendar days) are pending BRHMC validation. The
        printed Notice carries the wet signature; the system records the approval only.
      </Footnote>
    </article>
  );
}

export function NtpLetter({ contract }: { contract: Contract }) {
  const supplier = supplierById(contract.supplierId);
  const ntp = contract.ntp;

  return (
    <article className="mx-auto max-w-2xl font-serif">
      <Letterhead />
      <div className="mt-6 flex flex-wrap justify-between gap-2 text-sm text-slate-800">
        <p className="font-semibold">{ntp?.number ?? "NTP-2026-___ (assigned on issue)"}</p>
        <p>{ntp ? formatLongDate(ntp.issuedAt) : "(date of issue)"}</p>
      </div>
      <div className="mt-5">
        <SupplierBlock supplierId={contract.supplierId} />
      </div>
      <h2 className="mt-6 text-center text-base font-bold uppercase tracking-widest text-slate-900">Notice to Proceed</h2>
      <p className="mt-3 text-sm text-slate-800">
        <span className="font-semibold">Subject:</span> {contract.title} (Contract No. {contract.number})
      </p>
      <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-800">
        <p>Dear {supplier?.contactName ?? "Sir/Madam"}:</p>
        <p>
          The Contract Agreement for the <span className="font-semibold">{contract.title}</span>, with a contract price of {amountInWords(contract.amount)} ({formatMoney(contract.amount)}), having been
          signed by the parties, notice is hereby given that you may proceed with the delivery of the goods or services in accordance with the contract and its schedule of requirements.
        </p>
        <p>
          The contract time of <span className="font-semibold">{contract.contractDays} calendar days</span> starts on the date you receive this Notice
          {ntp?.receivedAt ? `, ${formatLongDate(ntp.receivedAt)}, and the contract is to be completed on or before ${formatLongDate(contract.completionDate)}` : ""}.
        </p>
        <p>Please acknowledge receipt of this Notice by signing the conforme below and returning a copy to the Procurement Unit.</p>
      </div>
      <SignatureBlock recordedAt={ntp?.issuedAt} />
      <Conforme label="Received by the supplier" receivedBy={ntp?.receivedBy} receivedAt={ntp?.receivedAt} recordedBy={ntp?.receiptRecordedByName} />
      <Footnote>Generated by the BPMS. The wording is pending BRHMC validation. The printed Notice carries the wet signature; the system records the approval only.</Footnote>
    </article>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border border-slate-400 px-2 py-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-sm text-slate-900">{children}</p>
    </div>
  );
}

export function IarDocument({ contract, delivery, milestoneTitle }: { contract: Contract; delivery: Delivery; milestoneTitle: string }) {
  useSignatories();
  const inspection = delivery.inspection;
  const acceptance = delivery.acceptance;
  // COA GAM Appendix 62: the Supply and/or Property Custodian signs the acceptance.
  const custodian = signatoryFor("supply_custodian", acceptance?.decidedAt);

  return (
    <article className="mx-auto max-w-2xl font-serif text-slate-900">
      <Letterhead office="Supply and Property Management Unit" />
      <h2 className="mt-5 text-center text-base font-bold uppercase tracking-widest">Inspection and Acceptance Report</h2>
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2">
        <Cell label="Entity name">Bicol Regional Hospital and Medical Center</Cell>
        <Cell label="Fund cluster">{contract.fundSource}</Cell>
        <Cell label="Supplier">{supplierById(contract.supplierId)?.name ?? "—"}</Cell>
        <Cell label="IAR No.">{inspection?.iarNo ?? "—"}</Cell>
        <Cell label="Contract / PO No.">{contract.number}</Cell>
        <Cell label="Date">{inspection ? formatLongDate(inspection.inspectedAt) : "—"}</Cell>
        <Cell label="Requisitioning office">{officeName(contract.officeId)}</Cell>
        <Cell label="Delivery receipt No.">{delivery.drNo}</Cell>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="min-w-full border border-slate-400 text-sm">
          <thead>
            <tr className="bg-slate-100 text-left text-[11px] uppercase tracking-wide text-slate-600">
              <th className="border border-slate-400 px-2 py-1">Item</th>
              <th className="border border-slate-400 px-2 py-1">Description</th>
              <th className="border border-slate-400 px-2 py-1">Quantity</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-400 px-2 py-1.5 align-top">{milestoneTitle}</td>
              <td className="border border-slate-400 px-2 py-1.5 align-top">{delivery.description}</td>
              <td className="border border-slate-400 px-2 py-1.5 align-top">{delivery.quantity}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2">
        <div className="border border-slate-400 p-3 text-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">Inspection</p>
          <p className="mt-1">Date inspected: {inspection ? formatLongDate(inspection.inspectedAt) : "—"}</p>
          <p className="mt-2">
            {inspection?.result === "conforming" ? "☑" : "☐"} Inspected, verified and found in order as to quantity and specifications
          </p>
          <p className="mt-1">{inspection?.result === "deficient" ? "☑" : "☐"} Found deficient</p>
          {inspection ? <p className="mt-2 text-xs text-slate-700">{inspection.findings}</p> : null}
          <p className="mt-6 border-t border-slate-800 pt-1 text-center font-semibold">{inspection?.inspectorName ?? "Inspection Officer"}</p>
          <p className="text-center text-xs">Inspection Officer</p>
        </div>
        <div className="border border-slate-400 p-3 text-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">Acceptance</p>
          <p className="mt-1">Date received: {formatLongDate(delivery.deliveredAt)}</p>
          <p className="mt-2">{acceptance?.decision === "accepted" ? "☑" : "☐"} Accepted — complete</p>
          <p className="mt-1">{acceptance?.decision === "rejected" ? "☑" : "☐"} Rejected</p>
          {acceptance?.reason ? <p className="mt-2 text-xs text-slate-700">{acceptance.reason}</p> : null}
          <p className="mt-6 border-t border-slate-800 pt-1 text-center font-semibold">{custodian?.name ?? acceptance?.decidedByName ?? "Supply and/or Property Custodian"}</p>
          <p className="text-center text-xs">{custodian?.title ?? "Supply and/or Property Custodian"}{acceptance ? ` · ${formatLongDate(acceptance.decidedAt)}` : ""}</p>
        </div>
      </div>
      <Footnote>Generated by the BPMS. The layout follows the government IAR form and is pending BRHMC validation. {SIGNATURE_HONESTY} — the printed IAR carries the wet signatures.</Footnote>
    </article>
  );
}
