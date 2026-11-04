"use client";

import { PROCUREMENT_FROM_API } from "@/config/env";
import { answerClarification, recordClarification } from "@/lib/api/procurement-commands";
import { useState } from "react";
import { MessageCircleQuestion, MessageSquarePlus, Reply } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { SUPPLIERS, supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import type { Clarification, ProcurementActivity } from "@/mock/modules/procurement/types";
import { actorOf, useSession } from "@/mock/session";
import { patchActivity } from "./store-ops";

const OPEN_STAGES = ["posted", "receiving", "suspended"];
const CLOSED_STAGES = ["closed", "cancelled", "failed"];
const CHANNELS = ["Letter / e-mail", "Pre-bid conference", "Telephone call", "Walk-in"];

/** A supplier-portal participation, read defensively (owned by the Suppliers module). */
interface ParticipationLite {
  id: string;
  activityId?: unknown;
  supplierId?: unknown;
  clarifications?: unknown;
}

interface Entry {
  clarification: Clarification;
  /** Received through the portal and not yet answered in this record. */
  portalOnly: boolean;
  section?: string;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function portalEntries(activity: ProcurementActivity, participations: ParticipationLite[]): Entry[] {
  const known = new Set(activity.clarifications.map((item) => item.portalClarificationId).filter(Boolean));
  const entries: Entry[] = [];

  for (const participation of participations) {
    if (participation.activityId !== activity.id || !Array.isArray(participation.clarifications)) {
      continue;
    }

    for (const raw of participation.clarifications as Array<Record<string, unknown>>) {
      const id = text(raw?.id);
      const question = text(raw?.question);

      if (!id || !question || known.has(id)) {
        continue;
      }

      const answered = raw.status === "answered" && text(raw.answer);

      entries.push({
        portalOnly: !answered,
        section: text(raw.section),
        clarification: {
          id: `portal-${id}`,
          question,
          askedByName: supplierName(text(participation.supplierId)),
          supplierId: text(participation.supplierId),
          channel: "Supplier portal",
          askedAt: text(raw.askedAt) ?? activity.updatedAt,
          status: answered ? "answered" : "pending",
          answer: text(raw.answer),
          answeredAt: text(raw.answeredAt),
          bulletinNumber: text(raw.bulletinRef),
          portalClarificationId: id,
        },
      });
    }
  }

  return entries;
}

function AnswerDialog({ activity, entry, onClose }: { activity: ProcurementActivity; entry: Entry; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [answer, setAnswer] = useState("");
  const [bulletin, setBulletin] = useState("");
  const [attempted, setAttempted] = useState(false);
  const error = answer.trim().length < 10 ? "Write the answer (at least 10 characters)." : null;

  async function save() {
    setAttempted(true);

    if (!user || error) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      const outcome = entry.portalOnly
        ? { ok: false as const, error: "Portal questions are recorded on the supplier portal, which is not connected yet." }
        : await answerClarification(entry.clarification.id, answer.trim());

      if (!outcome.ok) {
        toast.error("Answer not recorded", outcome.error);
        return;
      }

      toast.success("Answer recorded", "It is shared with every prospective bidder without naming who asked.");
      onClose();

      return;
    }

    const answered: Clarification = {
      ...entry.clarification,
      id: entry.portalOnly ? newId("clr") : entry.clarification.id,
      status: "answered",
      answer: answer.trim(),
      answeredAt: nowIso(),
      answeredByName: user.name,
      bulletinNumber: bulletin || undefined,
    };

    patchActivity(
      activity.id,
      (record) => ({
        clarifications: entry.portalOnly ? [...record.clarifications, answered] : record.clarifications.map((item) => (item.id === answered.id ? answered : item)),
      }),
      actorOf(user),
      `Answered a clarification on ${activity.referenceNo}`,
      { historyAction: `Answered clarification from ${entry.clarification.askedByName}${bulletin ? ` (see ${bulletin})` : ""}`, auditAction: "procurement.clarification.respond" },
    );
    toast.success("Answer recorded", "It is shared with every prospective bidder without naming who asked.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Answer clarification"
      description={`${entry.clarification.askedByName} · ${entry.clarification.channel} · ${formatDateTime(entry.clarification.askedAt)}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Reply} onClick={save}>
            Record answer
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <blockquote className="rounded-lg border-l-2 border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700">“{entry.clarification.question}”</blockquote>
        <Field label="Answer" htmlFor="clr-answer" required hint="Answers are published to every prospective bidder. Do not name the company that asked." error={attempted ? error : null}>
          <Textarea id="clr-answer" rows={5} value={answer} invalid={attempted && Boolean(error)} onChange={(event) => setAnswer(event.target.value)} />
        </Field>
        {activity.bulletins.length > 0 ? (
          <Field label="Published in" htmlFor="clr-bulletin">
            <Select
              id="clr-bulletin"
              value={bulletin}
              onChange={(event) => setBulletin(event.target.value)}
              placeholder="Not published in a bid bulletin"
              options={activity.bulletins.map((item) => ({ value: item.number, label: `Bid Bulletin No. ${item.sequence} (${item.number})` }))}
            />
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}

function LogQuestionDialog({ activity, onClose }: { activity: ProcurementActivity; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [askedBy, setAskedBy] = useState("");
  const [channel, setChannel] = useState(CHANNELS[0]);
  const [question, setQuestion] = useState("");
  const [attempted, setAttempted] = useState(false);
  const errors = { askedBy: askedBy.trim().length < 3 ? "Enter who asked." : null, question: question.trim().length < 10 ? "Enter the question as received." : null };

  async function save() {
    setAttempted(true);

    if (!user || errors.askedBy || errors.question) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      const outcome = await recordClarification(activity.id, { question: question.trim(), askedByName: askedBy.trim(), channel });

      if (!outcome.ok) {
        toast.error("Question not logged", outcome.error);
        return;
      }

      toast.success("Question logged", "Answer it here once the BAC has agreed the reply.");
      onClose();

      return;
    }

    const supplier = SUPPLIERS.find((entry) => entry.name.toLowerCase() === askedBy.trim().toLowerCase());
    const clarification: Clarification = { id: newId("clr"), question: question.trim(), askedByName: askedBy.trim(), supplierId: supplier?.id, channel, askedAt: nowIso(), status: "pending" };

    patchActivity(
      activity.id,
      (record) => ({ clarifications: [...record.clarifications, clarification] }),
      actorOf(user),
      `Logged a clarification question on ${activity.referenceNo}`,
      { historyAction: `Logged clarification question from ${clarification.askedByName} (${channel})` },
    );
    toast.success("Question logged", "Answer it here once the BAC has agreed the reply.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Log a clarification question"
      description="For questions received outside the supplier portal."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Log question</Button>
        </>
      }
    >
      <div className="space-y-4">
        <datalist id="clr-suppliers">
          {SUPPLIERS.map((supplier) => (
            <option key={supplier.id} value={supplier.name} />
          ))}
        </datalist>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Asked by" htmlFor="clr-asked-by" required error={attempted ? errors.askedBy : null}>
            <Input id="clr-asked-by" list="clr-suppliers" value={askedBy} invalid={attempted && Boolean(errors.askedBy)} onChange={(event) => setAskedBy(event.target.value)} />
          </Field>
          <Field label="Received through" htmlFor="clr-channel" required>
            <Select id="clr-channel" value={channel} onChange={(event) => setChannel(event.target.value)} options={CHANNELS.map((value) => ({ value, label: value }))} />
          </Field>
        </div>
        <Field label="Question" htmlFor="clr-question" required error={attempted ? errors.question : null}>
          <Textarea id="clr-question" rows={4} value={question} invalid={attempted && Boolean(errors.question)} onChange={(event) => setQuestion(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export function ClarificationsTab({ activity, canRespond }: { activity: ProcurementActivity; canRespond: boolean }) {
  const participations = useCollection<ParticipationLite>("supplierParticipations");
  const [answering, setAnswering] = useState<Entry | null>(null);
  const [logging, setLogging] = useState(false);
  // Connected mode: portal questions are saved with the others on the server, so the activity's list is complete.
  const entries: Entry[] = [...activity.clarifications.map((clarification) => ({ clarification, portalOnly: false })), ...(PROCUREMENT_FROM_API ? [] : portalEntries(activity, participations))].sort(
    (a, b) => Number(b.clarification.status === "pending") - Number(a.clarification.status === "pending") || b.clarification.askedAt.localeCompare(a.clarification.askedAt),
  );
  const canAnswer = canRespond && !CLOSED_STAGES.includes(activity.status);

  return (
    <Card
      title="Clarifications"
      description="Answers are shared with every prospective bidder without naming who asked."
      actions={
        canRespond && OPEN_STAGES.includes(activity.status) ? (
          <Button size="sm" variant="secondary" icon={MessageSquarePlus} onClick={() => setLogging(true)}>
            Log a question
          </Button>
        ) : undefined
      }
      padded={false}
    >
      {entries.length === 0 ? (
        <EmptyState icon={MessageCircleQuestion} title="No clarification questions" description="Questions asked through the supplier portal, by letter or at the pre-bid conference appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {entries.map((entry) => {
            const item = entry.clarification;

            return (
              <li key={item.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">“{item.question}”</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.askedByName} · {item.channel}
                      {entry.section ? ` · ${entry.section}` : ""} · {formatDateTime(item.askedAt)}
                      {item.lateUnderIrr ? " · received less than 10 days before the deadline (IRR Sec. 51.5.1)" : ""}
                    </p>
                  </div>
                  <StatusBadge label={item.status === "answered" ? "Answered" : "Awaiting answer"} tone={item.status === "answered" ? "success" : "info"} />
                </div>
                {item.status === "answered" && item.answer ? (
                  <div className="border-l-2 border-slate-200 pl-3 text-sm text-slate-700">
                    <p>{item.answer}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Answered{item.answeredByName ? ` by ${item.answeredByName}` : ""}
                      {item.answeredAt ? `, ${formatDateTime(item.answeredAt)}` : ""}
                      {item.bulletinNumber ? ` · published in ${item.bulletinNumber}` : ""}
                    </p>
                  </div>
                ) : canAnswer ? (
                  <Button size="sm" variant="secondary" icon={Reply} onClick={() => setAnswering(entry)}>
                    Answer
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {answering ? <AnswerDialog activity={activity} entry={answering} onClose={() => setAnswering(null)} /> : null}
      {logging ? <LogQuestionDialog activity={activity} onClose={() => setLogging(false)} /> : null}
    </Card>
  );
}
