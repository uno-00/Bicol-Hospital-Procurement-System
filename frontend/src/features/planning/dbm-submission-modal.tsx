"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, FileChip, FileDrop, Input, Select, Textarea, type PickedFile } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PLANNING_FROM_API } from "@/config/env";
import { recordDbmSubmission } from "@/lib/api/planning-commands";
import { newId, runTransition } from "@/mock/actions";
import { daysFromToday, manilaDate } from "@/mock/clock";
import type { DbmPackage } from "@/mock/modules/planning/types";
import { dbmWorkflow, withAction } from "@/mock/modules/planning/workflows";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";

export const DBM_CHANNELS = ["DBM Online Submission of Budget Proposals System (OSBPS)", "Through the DOH Central Office (Finance Service)", "Hand-carried with transmittal letter"];

function Body({ pkg, onClose }: { pkg: DbmPackage; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [externalRef, setExternalRef] = useState("");
  const [submittedOn, setSubmittedOn] = useState("");
  const [channel, setChannel] = useState(DBM_CHANNELS[0]);
  const [receivedBy, setReceivedBy] = useState("");
  const [remarks, setRemarks] = useState("");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function record() {
    if (!user) {
      return;
    }

    const next: Record<string, string> = {};

    if (externalRef.trim().length < 6) next.externalRef = "Enter the reference exactly as shown on the acknowledgement.";
    if (!submittedOn) next.submittedOn = "Enter the date staff submitted the package.";
    else if (daysFromToday(submittedOn) > 0) next.submittedOn = "The submission date cannot be in the future.";
    else if (pkg.readyAt && submittedOn < manilaDate(pkg.readyAt)) next.submittedOn = "The package was marked ready after this date. Check the date.";
    if (receivedBy.trim().length < 3) next.receivedBy = "Enter who received or acknowledged the submission.";

    if (PLANNING_FROM_API && !file?.file) next.file = "Attach the acknowledgement from DBM. A submission is recorded only with this evidence.";

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    if (PLANNING_FROM_API && file?.file) {
      const outcome = await recordDbmSubmission(pkg, {
        externalRef: externalRef.trim(),
        submittedOn,
        channel,
        receivedBy: receivedBy.trim(),
        remarks: remarks.trim(),
        evidence: file.file,
      });

      if (!outcome.ok) {
        setErrors({ form: outcome.error });
        return;
      }

      toast.success("External submission recorded", `${pkg.number} · reference ${externalRef.trim()}`);
      onClose();

      return;
    }

    const flow = withAction(dbmWorkflow, "record_submission", {
      guard: undefined,
      patch: (current, context) => ({
        submission: {
          externalRef: externalRef.trim(),
          submittedOn,
          channel,
          receivedBy: receivedBy.trim(),
          remarks: remarks.trim(),
          recordedAt: context.at,
          recordedByName: context.actorName,
        },
        documents: file
          ? [...current.documents, documentRef(newId("doc"), file.name, "Submission acknowledgement", context.at, context.actorName, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })]
          : current.documents,
      }),
    });
    const result = runTransition(flow, pkg.id, "record_submission", actorOf(user));

    if (!result.ok) {
      setErrors({ form: result.reasons.join(" ") });
      return;
    }

    toast.success(result.message, `${pkg.number} · reference ${externalRef.trim()}`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Record external submission — ${pkg.number}`}
      description={pkg.title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Send} onClick={() => void record()}>
            Record submission
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Alert tone="info" title="Submitted outside BPMS">
          <p>BPMS does not transmit anything to DBM. Staff submit the package through the official channel, then enter the details from the acknowledgement here. This record cannot be changed afterwards.</p>
          <p className="mt-2">
            <MockBadge>Recorded by staff</MockBadge>
          </p>
        </Alert>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="External reference" htmlFor="dbm-ref" required error={errors.externalRef}>
            <Input id="dbm-ref" value={externalRef} placeholder="e.g. OSBPS-FY2028-BRHMC-0000" invalid={Boolean(errors.externalRef)} onChange={(event) => setExternalRef(event.target.value)} />
          </Field>
          <Field label="Date submitted" htmlFor="dbm-date" required error={errors.submittedOn}>
            <Input id="dbm-date" type="date" value={submittedOn} invalid={Boolean(errors.submittedOn)} onChange={(event) => setSubmittedOn(event.target.value)} />
          </Field>
          <Field label="Channel" htmlFor="dbm-channel" required className="sm:col-span-2">
            <Select id="dbm-channel" value={channel} options={DBM_CHANNELS.map((value) => ({ value, label: value }))} onChange={(event) => setChannel(event.target.value)} />
          </Field>
          <Field label="Received or acknowledged by" htmlFor="dbm-received" required error={errors.receivedBy} className="sm:col-span-2">
            <Input id="dbm-received" value={receivedBy} placeholder="Office or officer shown on the acknowledgement" invalid={Boolean(errors.receivedBy)} onChange={(event) => setReceivedBy(event.target.value)} />
          </Field>
          <Field label="Remarks" htmlFor="dbm-remarks" className="sm:col-span-2">
            <Textarea id="dbm-remarks" rows={2} value={remarks} onChange={(event) => setRemarks(event.target.value)} />
          </Field>
        </div>
        <Field label={PLANNING_FROM_API ? "Acknowledgement" : "Acknowledgement (optional)"} required={PLANNING_FROM_API} error={errors.file} hint="Attach the acknowledgement e-mail or receipt as PDF.">
          {file ? <FileChip file={file} onRemove={() => setFile(null)} /> : <FileDrop onPick={setFile} hint="PDF or image of the acknowledgement" />}
        </Field>
        {errors.form ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {errors.form}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** Staff record the reference of a submission made outside BPMS (planning.dbm_package.record_submission). */
export function DbmSubmissionModal({ pkg, open, onClose }: { pkg: DbmPackage; open: boolean; onClose: () => void }) {
  return open ? <Body pkg={pkg} onClose={onClose} /> : null;
}
