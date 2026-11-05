"use client";

import { signatureMethod, useBrhmcSettings } from "@/lib/api/settings-sync";

/**
 * Printed only, on every form, when BRHMC set approvals to count as electronic signatures
 * (Administration → BRHMC settings). With wet signatures (the default) nothing is added and the
 * signature lines are signed on paper.
 */
export function SignatureMethodNote() {
  useBrhmcSettings();

  if (signatureMethod() !== "electronic") {
    return null;
  }

  return (
    <p className="hidden pt-6 text-center text-[10px] text-slate-600 print:block">
      Approved and signed electronically in BPMS; each approval, its signer and its time are kept in the audit trail (RA 8792; COA Circular 2021-006).
    </p>
  );
}
