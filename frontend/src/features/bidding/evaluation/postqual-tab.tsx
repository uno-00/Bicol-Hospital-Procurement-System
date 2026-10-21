"use client";

import Link from "next/link";
import { useState } from "react";
import { Award, CircleDashed, Gavel, ListChecks, PencilLine, ShieldCheck, ShieldX } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionList, Money, Timeline, type TimelineItem } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { AuditTrailPanel, HistoryTimeline } from "@/components/workflow/history";
import { DocumentList } from "@/components/workflow/documents";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { recordPostQualFindings, runPostQualAction } from "@/lib/api/procurement-commands";
import { formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { POSTQUAL_GROUP_LABELS } from "@/mock/modules/bidding/constants";
import { postQualPending } from "@/mock/modules/bidding/rules";
import type { BidEvaluation, BidProtest, BidSubmission, ItemResult, PostQualGroup, PostQualification } from "@/mock/modules/bidding/types";
import { postQualWorkflow } from "@/mock/modules/bidding/workflows";
import { userName } from "@/mock/people";
import { documentRef } from "@/mock/seed-helpers";
import { actorOf, useSession } from "@/mock/session";
import { StatusActionsCard } from "../status-card";
import { patchBiddingRecord } from "../store-ops";
import { ResultBadge } from "../ui";
import { POSTQUAL_STANDING } from "./bidder-cards";
import { afterPostQualTransition } from "./effects";
import { ResultPicker } from "./result-picker";

const GROUPS = Object.keys(POSTQUAL_GROUP_LABELS) as PostQualGroup[];

const GROUP_TITLE = "text-sm font-medium text-slate-900";

function toLocalInput(iso: string | undefined): string {
  if (!iso) {
    return "";
  }

  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(" ", "T");
}

function FindingsForm({ record, onClose }: { record: PostQualification; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [items, setItems] = useState(() => record.checklist.map((item) => ({ ...item, note: item.note ?? "" })));
  const [visitDate, setVisitDate] = useState(toLocalInput(record.siteVisit?.date));
  const [location, setLocation] = useState(record.siteVisit?.location ?? "");
  const [findings, setFindings] = useState(record.siteVisit?.findings ?? "");
  const [summary, setSummary] = useState(record.summary ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Connected mode with no configured checklist (FR-BID-008): the TWG writes a summary of what was verified.
  const needsSummary = PROCUREMENT_FROM_API && items.length === 0;

  function update(id: string, change: { result?: ItemResult; note?: string }) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));
    setErrors((current) => ({ ...current, [id]: "" }));
  }

  async function save() {
    const nextErrors: Record<string, string> = {};

    if (needsSummary && summary.trim().length < 20) nextErrors.summary = "Summarise the legal, technical and financial verification (at least 20 characters).";

    for (const item of items) {
      if (item.result === "fail" && item.note.trim().length < 10) nextErrors[item.id] = "State the finding (at least 10 characters).";
    }

    const anyVisit = visitDate !== "" || location.trim() !== "" || findings.trim() !== "";

    if (anyVisit) {
      if (visitDate === "") nextErrors.visitDate = "Enter the date and time of the visit.";
      if (location.trim().length < 5) nextErrors.location = "Enter the address visited.";
      if (findings.trim().length < 10) nextErrors.findings = "Summarise what was verified.";
    }

    if (Object.values(nextErrors).some(Boolean)) {
      setErrors(nextErrors);
      return;
    }

    if (!user) {
      return;
    }

    const assessed = items.filter((item) => item.result !== "pending").length;

    if (PROCUREMENT_FROM_API) {
      if (assessed < items.length) {
        toast.error("Findings not saved", `Assess every checklist item first (${items.length - assessed} pending).`);
        return;
      }

      const outcome = await recordPostQualFindings(record.id, {
        checklist: items.map((item) => ({ id: item.id, group: item.group, label: item.label, result: item.result, note: item.note.trim() || undefined })),
        siteVisit: anyVisit ? { date: `${visitDate}:00+08:00`, location: location.trim(), findings: findings.trim() } : undefined,
        summary: summary.trim() || undefined,
      });

      if (!outcome.ok) {
        toast.error("Findings not saved", outcome.error);
        return;
      }

      toast.success("Findings saved", "They are with the BAC Chairperson for the pass or fail decision.");
      onClose();
      return;
    }

    patchBiddingRecord<PostQualification>(
      "postQualifications",
      record.id,
      {
        checklist: items.map((item) => ({ ...item, note: item.note.trim() || undefined })),
        siteVisit: anyVisit ? { date: `${visitDate}:00+08:00`, location: location.trim(), findings: findings.trim() } : undefined,
      },
      actorOf(user),
      `Post-qualification findings updated: ${supplierName(record.supplierId)} (${record.activityRef})`,
      { historyAction: `Updated post-qualification findings (${assessed} of ${items.length} items assessed)` },
    );
    toast.success("Findings saved", `${assessed} of ${items.length} checklist items assessed.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Post-qualification findings — ${supplierName(record.supplierId)}`}
      description="Verify each document and record the site and stock verification. The pass or fail decision is the BAC Chairperson's."
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Save findings</Button>
        </>
      }
    >
      <div className="space-y-5">
        {GROUPS.map((group) => (
          <section key={group}>
            <h3 className={GROUP_TITLE}>{POSTQUAL_GROUP_LABELS[group]}</h3>
            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {items
                .filter((item) => item.group === group)
                .map((item) => (
                  <li key={item.id} className="space-y-2 px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="min-w-0 flex-1 text-sm text-slate-800">{item.label}</p>
                      <ResultPicker label={item.label} value={item.result} onChange={(value) => update(item.id, { result: value })} />
                    </div>
                    <Field label="Note" htmlFor={`pq-${item.id}`} error={errors[item.id] || null} className="[&>label]:sr-only">
                      <Input
                        id={`pq-${item.id}`}
                        value={item.note}
                        invalid={Boolean(errors[item.id])}
                        placeholder={item.result === "fail" ? "Finding (required for a fail)" : "Evidence or remark (optional)"}
                        onChange={(event) => update(item.id, { note: event.target.value })}
                      />
                    </Field>
                  </li>
                ))}
            </ul>
          </section>
        ))}
        {needsSummary ? (
          <Field label="Summary of findings" htmlFor="pq-summary" required error={errors.summary || null} hint="No post-qualification checklist is configured yet (FR-BID-008).">
            <Textarea id="pq-summary" rows={4} value={summary} invalid={Boolean(errors.summary)} onChange={(event) => setSummary(event.target.value)} />
          </Field>
        ) : null}
        <section className="space-y-3">
          <h3 className={GROUP_TITLE}>Site and stock verification visit</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date and time" htmlFor="pq-visit-date" error={errors.visitDate || null}>
              <Input id="pq-visit-date" type="datetime-local" value={visitDate} invalid={Boolean(errors.visitDate)} onChange={(event) => setVisitDate(event.target.value)} />
            </Field>
            <Field label="Location" htmlFor="pq-visit-location" error={errors.location || null}>
              <Input id="pq-visit-location" value={location} invalid={Boolean(errors.location)} onChange={(event) => setLocation(event.target.value)} />
            </Field>
          </div>
          <Field label="Findings" htmlFor="pq-visit-findings" error={errors.findings || null}>
            <Textarea id="pq-visit-findings" rows={2} value={findings} invalid={Boolean(errors.findings)} onChange={(event) => setFindings(event.target.value)} />
          </Field>
        </section>
      </div>
    </Modal>
  );
}

function PostQualDetail({
  record,
  evaluation,
  postQuals,
  submissions,
  unresolvedProtests,
}: {
  record: PostQualification;
  evaluation: BidEvaluation;
  postQuals: PostQualification[];
  submissions: BidSubmission[];
  unresolvedProtests: BidProtest[];
}) {
  const { user, can } = useSession();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const pending = postQualPending(record);

  function handleDone(toStatus: string) {
    if (!user) {
      return;
    }

    const outcome = afterPostQualTransition(toStatus, { postQual: record, evaluation, postQuals, submissions, user, hasUnresolvedProtest: unresolvedProtests.length > 0 });

    if (outcome) {
      toast[outcome.tone](outcome.title, outcome.message);
    }
  }

  return (
    <div className="space-y-6">
      <StatusActionsCard
        workflow={postQualWorkflow}
        record={record}
        onDone={PROCUREMENT_FROM_API ? undefined : handleDone}
        runner={PROCUREMENT_FROM_API ? (actionCode, reason) => runPostQualAction(record, actionCode, reason) : undefined}
        title="Next step for this bidder"
      >
        {record.status === "passed" && unresolvedProtests.length > 0 ? (
          <Alert tone="warning" icon={Gavel} title="Award recommendation blocked">
            {unresolvedProtests.map((protest) => protest.referenceNo).join(", ")} must be resolved first.
          </Alert>
        ) : null}
        {record.status === "passed" && unresolvedProtests.length === 0 ? (
          <Alert tone="success" icon={ShieldCheck} title="Ready for award recommendation">
            The BAC prepares its recommendation in the{" "}
            <Link href={routes.awards} className="text-link">
              Award module
            </Link>
            .
          </Alert>
        ) : null}
      </StatusActionsCard>

      <Card
        title={`${supplierName(record.supplierId)} — rank ${record.rank}`}
        actions={
          (record.status === "in_progress" || (PROCUREMENT_FROM_API && record.status === "for_decision")) && can("bidding.postqual.conduct") ? (
            <Button size="sm" variant="outline" icon={PencilLine} onClick={() => setEditing(true)}>
              Update findings
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-6">
          <DescriptionList
            columns={2}
            items={[
              { label: "Notice of post-qualification", value: formatDateTime(record.noticeSentAt), hint: "Served by the BAC Secretariat — tracked, not transmitted" },
              { label: "Documents due", value: record.documentsDueAt ? formatDateTime(record.documentsDueAt) : "Period not configured" },
              { label: "TWG lead", value: userName(record.twgLeadId) },
              { label: "Checklist", value: record.checklist.length === 0 ? "No checklist configured (FR-BID-008)" : pending > 0 ? `${record.checklist.length - pending} of ${record.checklist.length} assessed` : "All items assessed" },
              ...(record.decidedAt ? [{ label: "Decision", value: `${record.status === "passed" ? "Passed" : "Failed"} — ${record.decidedBy ?? ""}`, hint: formatDateTime(record.decidedAt) }] : []),
            ]}
          />
          {record.decisionReason ? (
            <Alert tone="danger" icon={ShieldX} title="Reason for post-disqualification">
              {record.decisionReason}
            </Alert>
          ) : null}
          {GROUPS.map((group) => (
            <section key={group}>
              <h3 className={GROUP_TITLE}>{POSTQUAL_GROUP_LABELS[group]}</h3>
              <ul className="mt-1 divide-y divide-slate-100">
                {record.checklist
                  .filter((item) => item.group === group)
                  .map((item) => (
                    <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-slate-800">{item.label}</p>
                        {item.note ? <p className="text-xs text-slate-500">{item.note}</p> : null}
                      </div>
                      <ResultBadge result={item.result} />
                    </li>
                  ))}
              </ul>
            </section>
          ))}
          {record.summary ? (
            <section>
              <h3 className={GROUP_TITLE}>Summary of findings</h3>
              <p className="mt-1.5 text-sm text-slate-700">{record.summary}</p>
            </section>
          ) : null}
          {record.siteVisit ? (
            <section>
              <h3 className={GROUP_TITLE}>Site and stock verification visit</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatDateTime(record.siteVisit.date)} · {record.siteVisit.location}
              </p>
              <p className="mt-1.5 text-sm text-slate-700">{record.siteVisit.findings}</p>
            </section>
          ) : null}
        </div>
      </Card>

      <Card title="Documents">
        <DocumentList
          documents={record.documents}
          canUpload={!PROCUREMENT_FROM_API && can("document.version.upload")}
          kinds={["Mayor's permit", "Tax clearance", "Financial statements", "Post-qualification report", "Notice", "Supporting document"]}
          onUpload={(file, kind) => {
            if (!user) {
              return;
            }

            patchBiddingRecord<PostQualification>(
              "postQualifications",
              record.id,
              { documents: [...record.documents, documentRef(newId("doc"), file.name, kind, nowIso(), user.name, { fileType: file.fileType, sizeKb: file.sizeKb, status: "pending_review" })] },
              actorOf(user),
              `Uploaded ${file.name} to post-qualification of ${supplierName(record.supplierId)}`,
              { historyAction: `Uploaded document: ${file.name}` },
            );
          }}
        />
      </Card>

      <Card title="Post-qualification history">
        <HistoryTimeline history={record.history} workflow={postQualWorkflow} />
        {can("audit.trail.view") ? (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <AuditTrailPanel entityType="postQualifications" entityId={record.id} />
          </div>
        ) : null}
      </Card>

      {editing ? <FindingsForm record={record} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

/** EVAL-06: post-qualification in rank order, with the next-ranked fallback. */
export function PostQualTab({
  evaluation,
  postQuals,
  submissions,
  unresolvedProtests,
}: {
  evaluation: BidEvaluation;
  postQuals: PostQualification[];
  submissions: BidSubmission[];
  unresolvedProtests: BidProtest[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const records = postQuals.filter((item) => item.evaluationId === evaluation.id).sort((a, b) => a.rank - b.rank);
  const ranking = evaluation.ranking ?? [];

  if (!evaluation.ranking) {
    return <EmptyState icon={Award} title="Post-qualification has not started" description="It starts with the rank 1 bidder once the BAC Chairperson records the ranking." />;
  }

  const active = records.find((item) => item.status === "in_progress" || item.status === "for_decision") ?? records[records.length - 1];
  const selected = records.find((item) => item.id === selectedId) ?? active;

  const timeline: TimelineItem[] = ranking.map((entry) => {
    const standing = POSTQUAL_STANDING[entry.postQual];
    const record = records.find((item) => item.submissionId === entry.submissionId);

    return {
      id: entry.submissionId,
      title: `Rank ${entry.rank} — ${supplierName(entry.supplierId)}`,
      tone: standing.tone,
      icon: entry.postQual === "passed" ? ShieldCheck : entry.postQual === "failed" ? ShieldX : entry.postQual === "not_started" ? CircleDashed : ListChecks,
      meta: (
        <span className="inline-flex flex-wrap items-center gap-2">
          <Money value={entry.calculatedAmount} /> <StatusBadge label={standing.label} tone={standing.tone} />
        </span>
      ),
      description:
        entry.postQual === "not_started"
          ? "Waits — post-qualified only if every higher-ranked bidder fails."
          : record?.decisionReason ?? (record?.decidedAt ? `Decided ${formatDateTime(record.decidedAt)} by ${record.decidedBy}.` : record ? `Started ${formatDateTime(record.createdAt)}.` : undefined),
    };
  });

  return (
    <div className="space-y-6">
      <Card title="Rank-order fallback" description="If a bidder fails, the next-ranked bidder is post-qualified. The process never jumps straight to award.">
        <Timeline items={timeline} />
      </Card>

      {records.length > 1 ? (
        <Segmented options={records.map((item) => ({ id: item.id, label: `Rank ${item.rank} · ${supplierName(item.supplierId).split(" ")[0]}` }))} value={selected?.id ?? ""} onChange={setSelectedId} />
      ) : null}

      {selected ? <PostQualDetail key={selected.id} record={selected} evaluation={evaluation} postQuals={postQuals} submissions={submissions} unresolvedProtests={unresolvedProtests} /> : null}
    </div>
  );
}
