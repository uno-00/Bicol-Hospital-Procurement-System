import type { ReactNode } from "react";
import { Eye, ListChecks } from "lucide-react";
import { MockBadge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/feedback";
import { PROCUREMENT_FROM_API } from "@/config/env";

const PENDING = "Pending validation by BRHMC";

/** Marks a legal value (period, percentage, fee) that BRHMC has not confirmed yet. */
export function SampleValue({ children, question }: { children: ReactNode; question?: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5" title={question ? `${PENDING} (${question})` : PENDING}>
      <span>{children}</span>
      <MockBadge>{question ? `Pending validation · ${question}` : "Pending validation"}</MockBadge>
    </span>
  );
}

export function SampleValuesFootnote({ className }: { className?: string }) {
  return (
    <p className={className ?? "text-xs text-slate-500"}>
      Values marked <MockBadge /> are awaiting confirmation by BRHMC and may change.
    </p>
  );
}

/** The required-document checklist awaits BRHMC's confirmation (question A9). */
export function SampleChecklistNote({ compact = false }: { compact?: boolean }) {
  if (PROCUREMENT_FROM_API) {
    // The list itself is configuration (reference list supplier.required_documents); what remains open is the expiry rule.
    if (compact) {
      return <MockBadge>Expiry rule pending · A9</MockBadge>;
    }

    return (
      <Alert variant="provisional" icon={ListChecks} title={<span className="inline-flex flex-wrap items-center gap-2">Required documents <MockBadge>Expiry rule pending · A9</MockBadge></span>}>
        These are the documents on the configured list. A missing, expired or unvalidated document blocks approval, joining and bidding. What happens when a document expires during a procurement is awaiting BRHMC&apos;s confirmation.
      </Alert>
    );
  }

  if (compact) {
    return <MockBadge>Checklist pending validation · A9</MockBadge>;
  }

  return (
    <Alert variant="provisional" icon={ListChecks} title={<span className="inline-flex flex-wrap items-center gap-2">Required documents <MockBadge>Checklist pending validation · A9</MockBadge></span>}>
      The documents, validity periods and the rule that expired documents block approval and participation are awaiting BRHMC&apos;s confirmation, including what happens when a document expires during a procurement.
    </Alert>
  );
}

/** Public pages show only the approved field set; BRHMC is still confirming which fields may be published (question F4). */
export function PublicDisclosureNote() {
  return (
    <Alert variant="provisional" icon={Eye} title={<span className="inline-flex flex-wrap items-center gap-2">Public-disclosure field set <MockBadge>Pending approval · F4</MockBadge></span>}>
      Only the fields approved for publication are shown. Sealed bids, the identity of bidders before the opening, evaluators and internal records are never published here.
    </Alert>
  );
}
