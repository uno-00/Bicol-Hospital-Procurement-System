"use client";

import { useState } from "react";
import { ArrowRight, FileWarning, Megaphone, Newspaper, Send } from "lucide-react";
import { Badge, MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { formatDate, formatDateTime } from "@/lib/format";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { keyDatesFrom, manilaTimestamp } from "@/mock/modules/procurement/timeline";
import type { BidBulletin, Posting, PostingChannel, ProcurementActivity } from "@/mock/modules/procurement/types";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { patchActivity } from "./store-ops";
import { CHANNEL_LABELS, Prose, formatPlanned } from "./ui";

const POSTING_STAGES = ["preparation", "posted", "receiving", "suspended"];
const BULLETIN_STAGES = ["posted", "receiving", "suspended"];

function RecordPostingDialog({ activity, onClose }: { activity: ProcurementActivity; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [channel, setChannel] = useState<PostingChannel>(activity.postings.some((posting) => posting.channel === "philgeps") ? "website" : "philgeps");
  const [reference, setReference] = useState("");
  const [postedOn, setPostedOn] = useState(DEMO_TODAY);
  const [note, setNote] = useState("");
  const [attempted, setAttempted] = useState(false);
  const errors = {
    reference: channel === "philgeps" && !/^\d{6,10}$/.test(reference.trim()) ? "Enter the PhilGEPS reference number (6 to 10 digits)." : null,
    postedOn: !postedOn ? "Enter the posting date." : postedOn > DEMO_TODAY ? "A posting cannot be recorded for a future date." : null,
  };

  function save() {
    setAttempted(true);

    if (!user || errors.reference || errors.postedOn) {
      return;
    }

    const at = nowIso();
    const posting: Posting = { id: newId("pst"), channel, reference: reference.trim() || undefined, postedOn, recordedByName: user.name, recordedAt: at, note: note.trim() || undefined };
    const live = activity.status === "posted" || activity.status === "receiving";

    patchActivity(
      activity.id,
      {
        postings: [...activity.postings, posting],
        ...(channel === "philgeps" && live ? { philgepsRef: posting.reference, postedAt: postedOn } : {}),
      },
      actorOf(user),
      `Recorded ${CHANNEL_LABELS[channel]} posting for ${activity.referenceNo}${posting.reference ? ` (${posting.reference})` : ""} — recorded by staff, not transmitted`,
      { historyAction: `Recorded ${CHANNEL_LABELS[channel]} posting${posting.reference ? ` ${posting.reference}` : ""} (recorded by staff)`, auditAction: "procurement.posting.record" },
    );
    toast.success("Posting recorded", `${CHANNEL_LABELS[channel]} posting of ${formatDate(postedOn)} added to ${activity.referenceNo}.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record a posting"
      description="BPMS does not post to PhilGEPS or any other channel. Record here what staff posted, with its reference."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Record posting</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Channel" htmlFor="posting-channel" required>
          <Select id="posting-channel" value={channel} onChange={(event) => setChannel(event.target.value as PostingChannel)} options={(Object.keys(CHANNEL_LABELS) as PostingChannel[]).map((value) => ({ value, label: CHANNEL_LABELS[value] }))} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Reference" htmlFor="posting-reference" required={channel === "philgeps"} error={attempted ? errors.reference : null} hint={channel === "philgeps" ? "The PhilGEPS reference number shown after posting." : undefined}>
            <Input id="posting-reference" value={reference} invalid={attempted && Boolean(errors.reference)} onChange={(event) => setReference(event.target.value)} />
          </Field>
          <Field label="Posted on" htmlFor="posting-date" required error={attempted ? errors.postedOn : null}>
            <Input id="posting-date" type="date" value={postedOn} invalid={attempted && Boolean(errors.postedOn)} onChange={(event) => setPostedOn(event.target.value)} />
          </Field>
        </div>
        <Field label="Note" htmlFor="posting-note">
          <Textarea id="posting-note" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function IssueBulletinDialog({ activity, canExtend, onClose }: { activity: ProcurementActivity; canExtend: boolean; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const deadline = activity.bidDeadline;
  const opening = activity.openingAt;
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [material, setMaterial] = useState(false);
  const [deadlineDate, setDeadlineDate] = useState(deadline?.slice(0, 10) ?? "");
  const [deadlineTime, setDeadlineTime] = useState(deadline?.slice(11, 16) || "10:00");
  const [openingDate, setOpeningDate] = useState(opening?.slice(0, 10) ?? "");
  const [openingTime, setOpeningTime] = useState(opening?.slice(11, 16) || "10:30");
  const [reason, setReason] = useState("");
  const [attempted, setAttempted] = useState(false);
  const newDeadline = deadlineDate ? manilaTimestamp(deadlineDate, deadlineTime || "10:00") : "";
  const newOpening = openingDate ? manilaTimestamp(openingDate, openingTime || "10:30") : "";

  const errors = {
    subject: subject.trim().length < 5 ? "Enter the subject of the bulletin." : null,
    content: content.trim().length < 20 ? "Write the bulletin text (at least 20 characters)." : null,
    deadline: material && (!newDeadline || (deadline !== undefined && newDeadline <= deadline)) ? "The new deadline must be later than the current one." : null,
    opening: material && (!newOpening || newOpening < newDeadline) ? "The opening cannot be earlier than the new deadline." : null,
    reason: material && reason.trim().length < 10 ? "Explain why the deadline moves." : null,
  };

  function save() {
    setAttempted(true);

    if (!user || Object.values(errors).some(Boolean)) {
      return;
    }

    const at = nowIso();
    const sequence = activity.bulletins.length + 1;
    const serial = activity.referenceNo.split("-").pop() ?? "000";
    const bulletinId = newId("bb");
    const bulletin: BidBulletin = {
      id: bulletinId,
      sequence,
      number: `BB-${activity.fiscalYear}-${serial}-${String(sequence).padStart(2, "0")}`,
      subject: subject.trim(),
      content: content.trim(),
      material,
      previousDeadline: material ? deadline : undefined,
      newDeadline: material ? newDeadline : undefined,
      previousOpening: material ? opening : undefined,
      newOpening: material ? newOpening : undefined,
      deadlineReason: material ? reason.trim() : undefined,
      issuedAt: at,
      issuedByName: user.name,
    };
    const calendar = material
      ? activity.calendar.map((event) => {
          if (event.status === "cancelled" || (event.type !== "deadline" && event.type !== "opening")) {
            return event;
          }

          const to = event.type === "deadline" ? newDeadline : newOpening;

          return { ...event, plannedAt: to, changes: [...event.changes, { id: newId("chg"), at, byName: user.name, from: event.plannedAt, to, reason: `Bid Bulletin No. ${sequence} — ${reason.trim()}`, bulletinId }] };
        })
      : activity.calendar;
    const history = material ? `Issued Bid Bulletin No. ${sequence} — material amendment; bid deadline moved from ${formatPlanned(deadline)} to ${formatPlanned(newDeadline)}` : `Issued Bid Bulletin No. ${sequence} (no change to the deadline)`;

    patchActivity(
      activity.id,
      {
        bulletins: [...activity.bulletins, bulletin],
        calendar,
        ...keyDatesFrom(calendar),
        documents: [...activity.documents, documentRef(newId("doc"), `Bid Bulletin No. ${sequence} — ${activity.referenceNo}.pdf`, "Bid bulletin", at, user.name, { sizeKb: 120 })],
      },
      actorOf(user),
      `Issued ${bulletin.number} for ${activity.referenceNo}`,
      { historyAction: history, reason: material ? reason.trim() : undefined, auditAction: material ? "procurement.bulletin.extend_deadline" : "procurement.bulletin.issue" },
    );
    addNotification({
      title: material ? `Bid Bulletin No. ${sequence} issued — deadline extended` : `Bid Bulletin No. ${sequence} issued`,
      body: `${activity.referenceNo} — ${activity.title}: ${bulletin.subject}.${material ? ` New deadline ${formatPlanned(newDeadline)}.` : ""}`,
      href: routes.activity(activity.id),
      tone: material ? "warning" : "info",
      module: "procurement",
      recipientRoleCodes: ["bac_chair", "bac_member", "twg_evaluator"],
    });
    toast.success(`${bulletin.number} issued`, material ? `The deadline is now ${formatPlanned(newDeadline)}.` : "Published to every prospective bidder.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Issue Bid Bulletin No. ${activity.bulletins.length + 1}`}
      description={`${activity.referenceNo} · current deadline ${formatPlanned(deadline)}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Send} onClick={save}>
            Issue bulletin
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Subject" htmlFor="bb-subject" required error={attempted ? errors.subject : null}>
          <Input id="bb-subject" value={subject} invalid={attempted && Boolean(errors.subject)} onChange={(event) => setSubject(event.target.value)} />
        </Field>
        <Field label="Bulletin text" htmlFor="bb-content" required hint="Numbered clarifications or amendments, as published to every prospective bidder." error={attempted ? errors.content : null}>
          <Textarea id="bb-content" rows={6} value={content} invalid={attempted && Boolean(errors.content)} onChange={(event) => setContent(event.target.value)} />
        </Field>
        <Checkbox
          checked={material}
          disabled={!canExtend || !deadline}
          onChange={(event) => setMaterial(event.target.checked)}
          label="Material amendment — extend the bid deadline"
          description={canExtend ? "Bidders get time to revise their bids; the deadline and opening in the calendar move with this bulletin." : "Requires the permission to extend a deadline via material amendment."}
        />
        {material ? (
          <div className="space-y-4 rounded-lg border border-amber-200 bg-amber-50/60 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="New deadline" htmlFor="bb-deadline" required error={attempted ? errors.deadline : null}>
                <div className="flex gap-2">
                  <Input id="bb-deadline" type="date" value={deadlineDate} invalid={attempted && Boolean(errors.deadline)} onChange={(event) => setDeadlineDate(event.target.value)} />
                  <Input type="time" aria-label="Deadline time" value={deadlineTime} onChange={(event) => setDeadlineTime(event.target.value)} className="w-32" />
                </div>
              </Field>
              <Field label="New opening" htmlFor="bb-opening" required error={attempted ? errors.opening : null}>
                <div className="flex gap-2">
                  <Input id="bb-opening" type="date" value={openingDate} invalid={attempted && Boolean(errors.opening)} onChange={(event) => setOpeningDate(event.target.value)} />
                  <Input type="time" aria-label="Opening time" value={openingTime} onChange={(event) => setOpeningTime(event.target.value)} className="w-32" />
                </div>
              </Field>
            </div>
            <Field label="Reason for the extension" htmlFor="bb-reason" required error={attempted ? errors.reason : null}>
              <Textarea id="bb-reason" rows={2} value={reason} invalid={attempted && Boolean(errors.reason)} onChange={(event) => setReason(event.target.value)} />
            </Field>
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-amber-800">
              Minimum notice before the deadline for material amendments <MockBadge />
            </p>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

export function PostingsTab({ activity, canPublish, canIssue, canExtend }: { activity: ProcurementActivity; canPublish: boolean; canIssue: boolean; canExtend: boolean }) {
  const [recording, setRecording] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const postings = [...activity.postings].sort((a, b) => a.postedOn.localeCompare(b.postedOn));
  const bulletins = [...activity.bulletins].sort((a, b) => b.sequence - a.sequence);

  return (
    <div className="space-y-6">
      <Card
        title="Postings"
        icon={Newspaper}
        description="Where the invitation was posted. BPMS transmits nothing; staff post the notice and record its reference here."
        actions={
          canPublish && POSTING_STAGES.includes(activity.status) ? (
            <Button size="sm" variant="secondary" icon={Megaphone} onClick={() => setRecording(true)}>
              Record posting
            </Button>
          ) : undefined
        }
        padded={false}
      >
        {activity.philgepsRef ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3 text-sm">
            <span className="text-slate-500">PhilGEPS reference</span>
            <span className="font-mono font-semibold text-slate-900">{activity.philgepsRef}</span>
            <MockBadge>Recorded by staff</MockBadge>
            {activity.postedAt ? <span className="text-slate-500">· posted {formatDate(activity.postedAt)}</span> : null}
          </div>
        ) : null}
        {postings.length === 0 ? (
          <EmptyState icon={Newspaper} title="No postings recorded" description="Record the PhilGEPS posting reference before publishing the opportunity." compact />
        ) : (
          <ul className="divide-y divide-slate-100">
            {postings.map((posting) => (
              <li key={posting.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900">
                    {CHANNEL_LABELS[posting.channel]}
                    {posting.reference ? <span className="ml-2 font-mono text-xs text-slate-600">{posting.reference}</span> : null}
                  </span>
                  <span className="block text-xs text-slate-500">
                    Posted {formatDate(posting.postedOn)} · recorded by {posting.recordedByName}, {formatDateTime(posting.recordedAt)}
                    {posting.note ? ` · ${posting.note}` : ""}
                  </span>
                </span>
                <MockBadge>Recorded by staff</MockBadge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Bid bulletins"
        icon={FileWarning}
        description="Clarifications and amendments published to every prospective bidder. A material amendment extends the deadline."
        actions={
          canIssue && BULLETIN_STAGES.includes(activity.status) ? (
            <Button size="sm" icon={Send} onClick={() => setIssuing(true)}>
              Issue bid bulletin
            </Button>
          ) : undefined
        }
        padded={false}
      >
        {bulletins.length === 0 ? (
          <EmptyState icon={FileWarning} title="No bid bulletins issued" description="Bulletins can be issued once the opportunity is posted." compact />
        ) : (
          <ul className="divide-y divide-slate-100">
            {bulletins.map((bulletin) => (
              <li key={bulletin.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Bid Bulletin No. {bulletin.sequence} <span className="ml-1 font-mono text-xs font-normal text-slate-500">{bulletin.number}</span>
                    </p>
                    <p className="text-sm text-slate-700">{bulletin.subject}</p>
                    <p className="text-xs text-slate-500">
                      Issued {formatDateTime(bulletin.issuedAt)} by {bulletin.issuedByName}
                    </p>
                  </div>
                  <Badge tone={bulletin.material ? "warning" : "info"}>{bulletin.material ? "Material amendment — deadline extended" : "No change to the deadline"}</Badge>
                </div>
                {bulletin.material && bulletin.newDeadline ? (
                  <div className="grid gap-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-sm sm:grid-cols-2">
                    <p>
                      <span className="block text-xs font-medium uppercase tracking-wide text-amber-800">Bid deadline</span>
                      <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-800">
                        <span className="line-through decoration-slate-400">{formatPlanned(bulletin.previousDeadline)}</span>
                        <ArrowRight className="size-3.5 text-amber-700" aria-hidden />
                        <span className="font-semibold">{formatPlanned(bulletin.newDeadline)}</span>
                      </span>
                    </p>
                    {bulletin.newOpening ? (
                      <p>
                        <span className="block text-xs font-medium uppercase tracking-wide text-amber-800">Opening of bids</span>
                        <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-800">
                          <span className="line-through decoration-slate-400">{formatPlanned(bulletin.previousOpening)}</span>
                          <ArrowRight className="size-3.5 text-amber-700" aria-hidden />
                          <span className="font-semibold">{formatPlanned(bulletin.newOpening)}</span>
                        </span>
                      </p>
                    ) : null}
                    {bulletin.deadlineReason ? <p className="text-xs text-amber-900 sm:col-span-2">Reason: {bulletin.deadlineReason}</p> : null}
                  </div>
                ) : null}
                <Prose text={bulletin.content} className="rounded-lg bg-slate-50 p-3" />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {recording ? <RecordPostingDialog activity={activity} onClose={() => setRecording(false)} /> : null}
      {issuing ? <IssueBulletinDialog activity={activity} canExtend={canExtend} onClose={() => setIssuing(false)} /> : null}
    </div>
  );
}
