"use client";

import { useState } from "react";
import { FileClock, Globe, MailCheck } from "lucide-react";
import { Can } from "@/components/access/guards";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { recordContractPosting, recordNtpReceipt } from "@/lib/api/procurement-commands";
import { formatDate, formatDateTime } from "@/lib/format";
import { addNotification, nowIso } from "@/mock/actions";
import type { Contract } from "@/mock/modules/contracts/types";
import { useSession } from "@/mock/session";
import { addDays, daysBetween } from "../format";
import { NtpLetter } from "../letters";
import { PrintableSheet, PrintButton } from "../print";
import { HonestyNote, notFuture } from "../shared";
import { changeContract } from "./contract-ops";
import { manilaDate } from "@/mock/clock";

/** Recording the supplier's receipt of the NTP (it starts the contract time). */
export const NTP_RECEIPT_PERMISSIONS = ["contract.milestone.manage", "contract.version.manage"];

const POSTING_PERMISSIONS = ["award.resolution.record", "contract.version.manage"];

/**
 * The Notice to Proceed section. Issuing the NTP is a workflow action and lives
 * in the page's Next step card (with its gates); this section shows the letter,
 * the supplier's receipt and the PhilGEPS posting.
 */
export function NtpPanel({ contract }: { contract: Contract }) {
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [postingOpen, setPostingOpen] = useState(false);
  const ntp = contract.ntp;

  if (!ntp) {
    if (contract.status !== "signed") {
      return (
        <Card title="Notice to Proceed">
          <EmptyState
            icon={FileClock}
            title="Notice to Proceed not yet available"
            description="The HoPE issues the Notice to Proceed once every signature is recorded and the performance security is validated."
            compact
          />
        </Card>
      );
    }

    return (
      <div className="space-y-4">
        <Card title="Notice to Proceed">
          <p className="text-sm text-slate-600">Not yet issued. The HoPE issues it from Next step; the NTP number and date are assigned then. The draft below shows the wording.</p>
        </Card>
        <PrintableSheet watermark="Draft">
          <NtpLetter contract={contract} />
        </PrintableSheet>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card title="Notice to Proceed">
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="text-sm text-slate-600">
              <p className="font-semibold tabular-nums text-slate-900">{ntp.number}</p>
              <p>
                Issued {formatDateTime(ntp.issuedAt)} by {ntp.issuedByName}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!ntp.receivedAt && contract.status === "ntp_issued" ? (
                <Can anyOf={NTP_RECEIPT_PERMISSIONS}>
                  <Button size="sm" icon={MailCheck} onClick={() => setReceiptOpen(true)}>
                    Record supplier&apos;s receipt
                  </Button>
                </Can>
              ) : null}
              {!contract.philgepsNotice && contract.status !== "closed" ? (
                <Can anyOf={POSTING_PERMISSIONS}>
                  <Button size="sm" variant="secondary" icon={Globe} onClick={() => setPostingOpen(true)}>
                    Record PhilGEPS posting
                  </Button>
                </Can>
              ) : null}
              <PrintButton label="Print NTP" />
            </div>
          </div>

          {!ntp.receivedAt && !PROCUREMENT_FROM_API ? (
            <Alert tone="info" title="Supplier's receipt not yet recorded">
              The contract time of {ntp.contractDays} calendar days starts on the date the supplier receives the Notice. Record it from the signed conforme; implementation starts after that.
            </Alert>
          ) : null}

          <DescriptionList
            columns={2}
            items={[
              { label: "Contract time", value: `${ntp.contractDays} calendar days`, hint: "Counted from the supplier's receipt" },
              {
                label: "Received by the supplier",
                value: ntp.receivedAt ? (ntp.receivedBy ?? "—") : "Not yet recorded",
                hint: ntp.receivedAt ? `${formatDate(ntp.receivedAt)} · recorded by ${ntp.receiptRecordedByName ?? "—"}` : undefined,
              },
              {
                label: ntp.receivedAt ? "Contract period" : "Estimated completion",
                value: ntp.receivedAt ? `${formatDate(contract.startDate ?? ntp.receivedAt)} – ${formatDate(contract.completionDate)}` : formatDate(contract.completionDate),
              },
              {
                label: "PhilGEPS contract and NTP posting",
                value: contract.philgepsNotice
                  ? `${contract.philgepsNotice.reference}, ${formatDate(contract.philgepsNotice.recordedAt)} (${contract.philgepsNotice.recordedByName})`
                  : "Not yet recorded",
                hint: "Posted by staff on PhilGEPS; the system does not transmit it.",
              },
            ]}
          />
        </div>
      </Card>

      <PrintableSheet>
        <NtpLetter contract={contract} />
      </PrintableSheet>

      {receiptOpen ? <NtpReceiptModal contract={contract} onClose={() => setReceiptOpen(false)} /> : null}
      {postingOpen ? <ContractPostingModal contract={contract} onClose={() => setPostingOpen(false)} /> : null}
    </div>
  );
}

function NtpReceiptModal({ contract, onClose }: { contract: Contract; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [receivedBy, setReceivedBy] = useState("");
  const [date, setDate] = useState("");
  const [errors, setErrors] = useState<{ by?: string; date?: string }>({});
  const ntp = contract.ntp;
  const issuedOn = manilaDate(ntp?.issuedAt);

  function submit() {
    if (!user || !ntp) return;

    const next: typeof errors = {};

    if (receivedBy.trim().length < 5) next.by = "Enter the name and position of the person who signed the conforme.";
    if (!notFuture(date) || date < issuedOn) next.date = `Enter a date from ${formatDate(issuedOn)} up to today.`;

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      void recordNtpReceipt(contract.id, receivedBy.trim(), date).then((outcome) => {
        if (!outcome.ok) {
          setErrors({ date: outcome.error });
          return;
        }

        toast.success("Receipt recorded", "The supplier's receipt of the Notice to Proceed is on record.");
        onClose();
      });
      return;
    }

    const completion = addDays(date, contract.contractDays - 1);
    const shift = daysBetween(contract.completionDate, completion);
    const who = receivedBy.trim();

    changeContract(
      contract,
      user,
      (record) => ({
        ntp: record.ntp ? { ...record.ntp, receivedAt: date, receivedBy: who, receiptRecordedByName: user.name } : record.ntp,
        startDate: date,
        completionDate: completion,
        // Estimated due dates become fixed dates counted from the receipt.
        milestones: record.milestones.map((milestone) => (milestone.dueBasis ? { ...milestone, dueDate: addDays(milestone.dueDate, shift), dueBasis: undefined } : milestone)),
        versions: record.versions.length === 1 ? record.versions.map((version) => ({ ...version, completionDate: completion })) : record.versions,
      }),
      `Recorded receipt of ${ntp.number} for ${contract.number}`,
      {
        action: "Recorded supplier's receipt of the NTP",
        note: `Received by ${who}; the contract time of ${contract.contractDays} calendar days runs from ${formatDate(date)} to ${formatDate(completion)}.`,
      },
    );
    addNotification({
      title: "Contract time started",
      body: `${contract.number} — ${contract.title}. The supplier received ${ntp.number} on ${formatDate(date)}; deliveries follow the schedule.`,
      href: routes.contract(contract.id),
      module: "contracts",
      recipientRoleCodes: ["inspection_officer"],
      tone: "info",
    });
    toast.success("Receipt recorded", `The contract runs to ${formatDate(completion)}. Start implementation from Next step.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record supplier's receipt of the NTP"
      description="Record the conforme signed by the supplier. The contract time starts on this date."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={MailCheck} onClick={submit}>
            Record receipt
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Received by (name and position)" htmlFor="ntp-by" required error={errors.by}>
          <Input id="ntp-by" value={receivedBy} invalid={Boolean(errors.by)} placeholder="e.g. Engr. Victor Balmadrid, Service Director" onChange={(event) => setReceivedBy(event.target.value)} />
        </Field>
        <Field label="Date received" htmlFor="ntp-date" required error={errors.date} hint={PROCUREMENT_FROM_API ? undefined : `${contract.contractDays} calendar days are counted from this date.`}>
          <Input id="ntp-date" type="date" value={date} invalid={Boolean(errors.date)} onChange={(event) => setDate(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function ContractPostingModal({ contract, onClose }: { contract: Contract; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (!user) return;

    if (reference.trim().length < 6) {
      setError("Enter the posting reference shown on PhilGEPS.");
      return;
    }

    const value = reference.trim();

    if (PROCUREMENT_FROM_API) {
      void recordContractPosting(contract.id, value).then((outcome) => {
        if (!outcome.ok) {
          setError(outcome.error);
          return;
        }

        toast.success("Posting reference recorded", "Recorded by staff — the system did not post anything to PhilGEPS.");
        onClose();
      });
      return;
    }

    changeContract(
      contract,
      user,
      () => ({ philgepsNotice: { reference: value, recordedAt: nowIso(), recordedByName: user.name } }),
      `Recorded PhilGEPS contract and NTP posting reference for ${contract.number}`,
      { action: "Recorded PhilGEPS contract and NTP posting reference", note: `${value} — recorded by staff, not transmitted by the system.` },
    );
    toast.success("Posting reference recorded", "Recorded by staff — the system did not post anything to PhilGEPS.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record PhilGEPS contract and NTP posting"
      description="Staff post the contract and the Notice to Proceed on PhilGEPS. Record the reference here for traceability."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Record reference</Button>
        </>
      }
    >
      <div className="space-y-4">
        <HonestyNote badge="Recorded by staff">The system does not connect to PhilGEPS; this only records the reference staff obtained.</HonestyNote>
        <Field label="PhilGEPS reference" htmlFor="ntp-posting" required error={error}>
          <Input id="ntp-posting" value={reference} invalid={Boolean(error)} placeholder="e.g. PhilGEPS contract and NTP posting ref. 2026-09-0533" onChange={(event) => setReference(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
