import type { ReactNode } from "react";
import { formatDate, formatMoney } from "@/lib/format";
import type { Caf, Fund } from "@/mock/modules/budget/types";
import { signatoryFor, useSignatories } from "@/lib/api/signatory-sync";
import { officeName, userById } from "@/mock/people";
import { amountInWords } from "./amount-words";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <tr>
      <th scope="row" className="w-52 border border-slate-400 bg-slate-50 px-3 py-2 text-left align-top text-xs font-semibold uppercase tracking-wide text-slate-700 print:bg-transparent">
        {label}
      </th>
      <td className="border border-slate-400 px-3 py-2 align-top text-sm text-slate-900">{children}</td>
    </tr>
  );
}

function Signature({ caption, name, position }: { caption: string; name: string; position: string }) {
  return (
    <div className="text-center">
      <p className="text-left text-xs text-slate-600">{caption}</p>
      <div className="mt-12 border-t border-slate-900 pt-1">
        <p className="text-sm font-semibold uppercase">{name}</p>
        <p className="text-xs text-slate-600">{position}</p>
      </div>
    </div>
  );
}

/** The formal Certificate of Availability of Funds, as printed and signed. */
export function CafCertificate({ caf, fund, appItemRef, replacementNo }: { caf: Caf; fund?: Fund; appItemRef?: string; replacementNo?: string }) {
  useSignatories();
  const issuer = userById(caf.issuedById);
  // PD 1445 Sec. 86: the Chief Accountant certifies that funds are available; the designation in force on the date issued.
  const accountant = signatoryFor("chief_accountant", caf.issuedAt);

  return (
    <article className="relative mx-auto max-w-3xl overflow-hidden rounded-lg bg-white px-6 py-10 text-slate-900 shadow-card ring-1 ring-slate-200 sm:px-12 print:max-w-none print:rounded-none print:px-0 print:py-0 print:shadow-none print:ring-0">
      {caf.status === "superseded" ? (
        <div className="absolute right-6 top-6 rotate-6 rounded-md border-2 border-red-600 px-3 py-1 text-center text-red-700">
          <p className="text-sm font-bold uppercase tracking-widest">Superseded</p>
          {replacementNo ? <p className="text-[10px] font-medium">Replaced by {replacementNo}</p> : null}
        </div>
      ) : null}

      <header className="text-center">
        <p className="text-[11px] uppercase tracking-[0.25em] text-slate-600">Republic of the Philippines</p>
        <p className="text-[11px] uppercase tracking-[0.25em] text-slate-600">Department of Health</p>
        <p className="mt-2 text-lg font-bold uppercase tracking-wide">Bicol Regional Hospital and Medical Center</p>
        <p className="text-xs text-slate-600">Legazpi City, Albay · Finance Service — Budget Section</p>
      </header>

      <div className="my-6 border-t-2 border-slate-900" />

      <h1 className="text-center text-xl font-bold uppercase tracking-[0.18em]">Certificate of Availability of Funds</h1>

      <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm">
        <p>
          No. <span className="font-semibold">{caf.number ?? "—"}</span>
        </p>
        <p>
          Date: <span className="font-semibold">{formatDate(caf.issuedAt)}</span>
        </p>
      </div>

      <p className="mt-6 text-sm leading-7">
        This is to certify that funds in the amount of <span className="font-semibold">{amountInWords(caf.amount)}</span> (<span className="font-semibold">{formatMoney(caf.amount)}</span>) are
        available for the purpose stated below and are chargeable against the appropriation and allotment indicated, subject to existing accounting and auditing rules and regulations.
      </p>

      <table className="mt-6 w-full border-collapse">
        <tbody>
          <Row label="Purpose">{caf.purpose}</Row>
          <Row label="Requesting office">{officeName(caf.officeId)}</Row>
          <Row label="Purchase Request">{caf.prNo}</Row>
          <Row label="Final PPMP / APP item">
            {caf.ppmpItemId ? caf.ppmpItemId.toUpperCase() : "—"}
            {appItemRef ? ` · ${appItemRef}` : ""}
          </Row>
          <Row label="Fund / source">{fund ? `${fund.title} (${fund.classCode})` : "—"}</Row>
          <Row label="Allotment reference">{fund?.allotmentRef ?? "—"}</Row>
          <Row label="Object of expenditure">{caf.objectOfExpenditure}</Row>
          <Row label="Amount certified">
            <span className="font-semibold">{formatMoney(caf.amount)}</span>
          </Row>
        </tbody>
      </table>

      <div className="mt-12 grid gap-10 sm:grid-cols-2 print:grid-cols-2">
        <Signature caption="Prepared by:" name={caf.preparedByName} position="Budget Section" />
        <Signature caption="Certified correct:" name={accountant?.name ?? issuer?.name ?? "Chief Accountant"} position={accountant?.title ?? (accountant ? "Chief Accountant" : (issuer?.title ?? "Chief Accountant"))} />
      </div>

      <footer className="mt-12 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[10px] text-slate-500">
        <span>Certification of availability of funds under PD 1445 Sec. 86</span>
        <span>
          {caf.number ?? caf.prNo} · Procurement Management System record
        </span>
      </footer>
    </article>
  );
}
