"use client";

import { useState } from "react";
import { Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { resolutionBody } from "@/lib/api/bac-sync";
import { draftResolution, updateResolution } from "@/lib/api/procurement-commands";
import { compareAmounts, isValidAmount } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { addRecord, updateRecord } from "@/mock/modules/bac/mutations";
import { DEMO_TODAY } from "@/mock/clock";
import { SUPPLIERS, supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { PROCUREMENT_MODES, RESOLUTION_TYPE_META } from "@/mock/modules/bac/labels";
import { nextSequence } from "@/mock/modules/bac/selectors";
import type { BacMeeting, BacResolution, ResolutionType } from "@/mock/modules/bac/types";
import { actorOf, useSession } from "@/mock/session";
import { resolutionTemplate } from "./resolution-templates";
import { useActivityDirectory } from "./use-activity-directory";

interface FormErrors {
  title?: string;
  activityId?: string;
  supplierId?: string;
  amount?: string;
  modeLabel?: string;
  resolvedOn?: string;
  whereas?: string;
  resolved?: string;
}

const lines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

function Body({ resolution, onClose, onSaved }: { resolution?: BacResolution; onClose: () => void; onSaved: (id: string) => void }) {
  const { user } = useSession();
  const toast = useToast();
  const resolutions = useCollection<BacResolution>("bacResolutions");
  const meetings = useCollection<BacMeeting>("bacMeetings");
  const { list, byId } = useActivityDirectory();
  const [type, setType] = useState<ResolutionType>(resolution?.type ?? "recommend_award");
  const [title, setTitle] = useState(resolution?.title ?? "");
  const [activityId, setActivityId] = useState(resolution?.activityId ?? "");
  const [meetingId, setMeetingId] = useState(resolution?.meetingId ?? "");
  const [supplierId, setSupplierId] = useState(resolution?.supplierId ?? "");
  const [amount, setAmount] = useState(resolution?.amount ?? "");
  const [modeLabel, setModeLabel] = useState(resolution?.modeLabel ?? PROCUREMENT_MODES[0]);
  const [resolvedOn, setResolvedOn] = useState(resolution?.resolvedOn ?? DEMO_TODAY);
  const [whereas, setWhereas] = useState((resolution?.whereas ?? []).join("\n"));
  const [resolved, setResolved] = useState((resolution?.resolved ?? []).join("\n"));
  const [errors, setErrors] = useState<FormErrors>({});

  const activity = byId.get(activityId);
  // Connected mode stores the resolution text; the award takes its bidder and amount from post-qualification.
  const structured = !PROCUREMENT_FROM_API;
  const needsSupplier = structured && (type === "recommend_award" || type === "postqual_result");
  const asksAmount = structured && type === "recommend_award";
  const asksMode = structured && type === "recommend_mode";
  const bidders = activity && activity.bidderIds.length > 0 ? SUPPLIERS.filter((supplier) => activity.bidderIds.includes(supplier.id)) : SUPPLIERS.filter((supplier) => supplier.status === "approved");

  function applyTemplate() {
    const template = resolutionTemplate(type, activity, { supplierName: supplierId ? supplierName(supplierId) : undefined, amount: amount || undefined, modeLabel: type === "recommend_mode" ? modeLabel : undefined });

    setTitle(template.title);
    setWhereas(template.whereas.join("\n"));
    setResolved(template.resolved.join("\n"));
  }

  async function submit() {
    if (!user) {
      return;
    }

    const next: FormErrors = {};
    const clean = amount.replaceAll(",", "").trim();

    if (title.trim().length < 20) next.title = "Enter the full title of the resolution.";
    if (type !== "other" && !activity) next.activityId = "Link the procurement activity this resolution decides on.";
    if (needsSupplier && !supplierId) next.supplierId = "Choose the bidder.";
    if (asksAmount) {
      if (!isValidAmount(clean) || compareAmounts(clean, "0") <= 0) next.amount = "Enter the contract amount, e.g. 912500.00.";
      else if (activity && compareAmounts(clean, activity.abc) > 0) next.amount = `The amount exceeds the ABC of ${formatMoney(activity.abc)}.`;
    }
    if (asksMode && !modeLabel) next.modeLabel = "Choose the recommended mode.";
    if (!resolvedOn) next.resolvedOn = "Enter the date of the resolution.";
    if (lines(whereas).length === 0) next.whereas = "Add at least one WHEREAS clause (one per line).";
    if (lines(resolved).length === 0) next.resolved = "Add at least one RESOLVED clause (one per line).";

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      const body = resolutionBody(lines(whereas), lines(resolved));
      const outcome = resolution
        ? await updateResolution(resolution as unknown as { id: string; recordVersion?: number }, { title: title.trim(), body })
        : await draftResolution({ type, title: title.trim(), body, activityId: activity?.id, meetingId: meetingId || undefined });

      if (!outcome.ok) {
        setErrors({ title: outcome.error });
        return;
      }

      toast.success(resolution ? "Resolution updated" : "Resolution drafted", resolution ? undefined : "It is saved as a draft and numbered by the system.");
      const savedId = resolution ? resolution.id : (outcome as { ok: true; value: unknown }).value;
      onSaved(String(savedId));
      return;
    }

    const fields = {
      type,
      title: title.trim(),
      activityId: activity?.id,
      meetingId: meetingId || undefined,
      supplierId: needsSupplier ? supplierId : undefined,
      amount: type === "recommend_award" ? (clean.includes(".") ? clean : `${clean}.00`) : undefined,
      modeLabel: type === "recommend_mode" ? modeLabel : undefined,
      resolvedOn,
      whereas: lines(whereas),
      resolved: lines(resolved),
    };

    if (resolution) {
      updateRecord<BacResolution>("bacResolutions", resolution.id, fields, actorOf(user), `Revised ${resolution.number}`, { historyAction: "Resolution text revised", auditAction: "bac.resolution.revise" });
      toast.success("Resolution updated", `BAC Resolution No. ${resolution.seq} was saved.`);
      onSaved(resolution.id);

      return;
    }

    const at = nowIso();
    const id = newId("res");
    const seq = nextSequence(
      resolutions.map((item) => item.seq),
      `${resolvedOn.slice(0, 4)}-`,
    );
    const record: BacResolution = {
      id,
      number: `BAC Res. No. ${seq}`,
      seq,
      status: "draft",
      ...fields,
      draftedById: user.id,
      draftedByName: user.name,
      draftedAt: at,
      documents: [],
      officeId: "off-bac",
      history: [{ id: newId("his"), at, actorId: user.id, actorName: user.name, actorRole: user.primaryRole.name, action: "Resolution drafted", actionCode: "draft", toStatus: "draft" }],
      createdAt: at,
      updatedAt: at,
    };

    addRecord("bacResolutions", record, actorOf(user), `Drafted BAC Resolution No. ${seq}`);
    toast.success("Resolution drafted", `BAC Resolution No. ${seq} is saved as a draft.`);
    onSaved(id);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={resolution ? `Edit BAC Resolution No. ${resolution.seq}` : "Draft a BAC resolution"}
      description="Link the decision to its procurement activity and meeting. The BAC Chairperson approves it; approved text is never overwritten."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()}>{resolution ? "Save changes" : "Save draft"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type of resolution" htmlFor="res-type" required>
            <Select id="res-type" value={type} options={Object.entries(RESOLUTION_TYPE_META).map(([value, meta]) => ({ value, label: meta.label }))} onChange={(event) => setType(event.target.value as ResolutionType)} />
          </Field>
          <Field label="Date of resolution" htmlFor="res-date" required error={errors.resolvedOn}>
            <Input id="res-date" type="date" value={resolvedOn} invalid={Boolean(errors.resolvedOn)} onChange={(event) => setResolvedOn(event.target.value)} />
          </Field>
          <Field label="Procurement activity" htmlFor="res-activity" required={type !== "other"} error={errors.activityId}>
            <Select id="res-activity" value={activityId} placeholder="Choose an activity…" invalid={Boolean(errors.activityId)} options={list.map((item) => ({ value: item.id, label: `${item.ref} — ${item.title}` }))} onChange={(event) => setActivityId(event.target.value)} />
          </Field>
          <Field label="Meeting" htmlFor="res-meeting" hint="The proceeding where the BAC took up the matter.">
            <Select
              id="res-meeting"
              value={meetingId}
              placeholder="None"
              options={meetings
                .filter((meeting) => meeting.status !== "cancelled")
                .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))
                .map((meeting) => ({ value: meeting.id, label: `${meeting.number} — ${meeting.title}` }))}
              onChange={(event) => setMeetingId(event.target.value)}
            />
          </Field>
          {needsSupplier ? (
            <Field label="Bidder" htmlFor="res-supplier" required error={errors.supplierId}>
              <Select id="res-supplier" value={supplierId} placeholder="Choose the bidder…" invalid={Boolean(errors.supplierId)} options={bidders.map((supplier) => ({ value: supplier.id, label: supplier.name }))} onChange={(event) => setSupplierId(event.target.value)} />
            </Field>
          ) : null}
          {asksAmount ? (
            <Field label="Contract amount" htmlFor="res-amount" required error={errors.amount} hint={activity ? `ABC: ${formatMoney(activity.abc)}` : undefined}>
              <MoneyInput id="res-amount" value={amount} invalid={Boolean(errors.amount)} onChange={setAmount} placeholder="0.00" />
            </Field>
          ) : null}
          {asksMode ? (
            <Field label="Recommended mode" htmlFor="res-mode" required error={errors.modeLabel}>
              <Select id="res-mode" value={modeLabel} options={PROCUREMENT_MODES.map((value) => ({ value, label: value }))} onChange={(event) => setModeLabel(event.target.value)} />
            </Field>
          ) : null}
        </div>
        {!structured && (type === "recommend_award" || type === "postqual_result") ? (
          <p className="text-sm text-slate-600">The bidder and the contract amount are taken from the post-qualification of this activity when the award is recorded. Name them in the clauses below.</p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-4 py-3">
          <p className="text-sm text-slate-600">Start from the standard clauses for this type and activity, then edit them.</p>
          <Button size="sm" variant="secondary" icon={Wand2} onClick={applyTemplate}>
            Insert standard clauses
          </Button>
        </div>
        <Field label="Title" htmlFor="res-title" required error={errors.title}>
          <Input id="res-title" value={title} invalid={Boolean(errors.title)} placeholder="e.g. Recommending the Award of … to …" onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="WHEREAS clauses" htmlFor="res-whereas" required error={errors.whereas} hint="One clause per line. Each is printed after “WHEREAS,”.">
          <Textarea id="res-whereas" rows={6} value={whereas} invalid={Boolean(errors.whereas)} onChange={(event) => setWhereas(event.target.value)} />
        </Field>
        <Field label="RESOLVED clauses" htmlFor="res-resolved" required error={errors.resolved} hint="One clause per line, numbered when printed.">
          <Textarea id="res-resolved" rows={4} value={resolved} invalid={Boolean(errors.resolved)} onChange={(event) => setResolved(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** Drafts a new resolution or edits a draft / returned one (bac.resolution.draft). */
export function ResolutionFormModal({ open, resolution, onClose, onSaved }: { open: boolean; resolution?: BacResolution; onClose: () => void; onSaved: (id: string) => void }) {
  return open ? <Body resolution={resolution} onClose={onClose} onSaved={onSaved} /> : null;
}
