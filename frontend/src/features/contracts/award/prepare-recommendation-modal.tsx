"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { recommendAward } from "@/lib/api/procurement-commands";
import { compareAmounts, fromCentavos, isValidAmount, toCentavos } from "@/lib/decimal";
import { formatMoney } from "@/lib/format";
import { addNotification, addRecord, newId, nowIso } from "@/mock/actions";
import { supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { FUND_SOURCES } from "@/mock/modules/contracts/config";
import type { Award, BidLine } from "@/mock/modules/contracts/types";
import { protestBlocker } from "@/mock/modules/contracts/workflows";
import { canSeeOffice, officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import { SPINE, spineByActivity } from "@/mock/spine";
import { notFuture, syncActivityStage } from "../shared";

/** Minimal read-only views of other modules' records (read defensively). */
interface ActivityRow {
  id: string;
  status?: string;
  referenceNo?: string;
  title?: string;
  abc?: string;
  officeId?: string;
  modeLabel?: string;
  category?: string;
  projectKey?: string;
  prNos?: string[];
}

interface SubmissionRow {
  id: string;
  activityId?: string;
  supplierId?: string;
  bidAmount?: string;
  sealed?: boolean;
  status?: string;
}

interface ResolutionRow {
  id: string;
  seq?: string;
  type?: string;
  activityId?: string;
  resolvedOn?: string;
  status?: string;
}

interface Candidate {
  activityId: string;
  ref: string;
  title: string;
  abc: string;
  officeId: string;
  modeLabel: string;
  category: string;
  projectKey: string | null;
  prNo?: string;
  bidderIds: string[];
  suggestedSupplierId?: string;
  openingDate?: string;
}

function buildCandidates(activities: ActivityRow[], awards: Award[]): Candidate[] {
  const awarded = new Set(awards.filter((award) => award.status !== "declined").map((award) => award.activityId));
  const known = new Set(activities.map((activity) => activity.id));
  const list: Candidate[] = [];

  for (const activity of activities) {
    if (activity.status !== "post_qualifying") continue;

    const spine = spineByActivity(activity.id);

    list.push({
      activityId: activity.id,
      ref: activity.referenceNo ?? spine?.activityRef ?? activity.id,
      title: activity.title ?? spine?.title ?? activity.id,
      abc: activity.abc ?? spine?.abc ?? "0.00",
      officeId: activity.officeId ?? spine?.officeId ?? "",
      modeLabel: activity.modeLabel ?? spine?.modeLabel ?? "Competitive Bidding",
      category: activity.category ?? spine?.category ?? "",
      projectKey: activity.projectKey ?? spine?.key ?? null,
      prNo: activity.prNos?.[0] ?? spine?.prNo,
      bidderIds: spine?.bidderIds ?? [],
      suggestedSupplierId: spine?.supplierId,
      openingDate: spine?.keyDates.opening,
    });
  }

  for (const project of SPINE) {
    if (!project.activityId || project.stage !== "post_qualifying" || known.has(project.activityId)) continue;

    list.push({
      activityId: project.activityId,
      ref: project.activityRef ?? project.activityId,
      title: project.title,
      abc: project.abc,
      officeId: project.officeId,
      modeLabel: project.modeLabel ?? "Competitive Bidding",
      category: project.category,
      projectKey: project.key,
      prNo: project.prNo,
      bidderIds: project.bidderIds ?? [],
      suggestedSupplierId: project.supplierId,
      openingDate: project.keyDates.opening,
    });
  }

  return list.filter((candidate) => !awarded.has(candidate.activityId));
}

export function PrepareRecommendationModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) {
    return null;
  }

  return PROCUREMENT_FROM_API ? <ConnectedRecommendationBody onClose={onClose} /> : <PrepareRecommendationBody onClose={onClose} />;
}

interface PostQualRow {
  id: string;
  activityId: string;
  supplierId: string;
  calculatedAmount: string;
  status: string;
}

/**
 * Connected mode: the award goes to the bidder that passed post-qualification,
 * at its calculated amount — both come from the records, not from typing. The
 * BAC Secretariat records the resolution; the activity then moves to the HoPE.
 */
function ConnectedRecommendationBody({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const awards = useCollection<Award>("awards");
  const activities = useCollection<ActivityRow>("procurementActivities");
  const postQuals = useCollection<PostQualRow>("postQualifications");
  const candidates = activities.filter(
    (activity) =>
      activity.status === "post_qualifying" &&
      postQuals.some((item) => item.activityId === activity.id && item.status === "passed") &&
      !awards.some((award) => award.activityId === activity.id && award.status !== "declined") &&
      (user ? canSeeOffice(user, activity.officeId ?? "") : false),
  );
  const [activityId, setActivityId] = useState(candidates[0]?.id ?? "");
  const [number, setNumber] = useState("");
  const [date, setDate] = useState("");
  const [summary, setSummary] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const activity = candidates.find((item) => item.id === activityId);
  const passed = postQuals.find((item) => item.activityId === activityId && item.status === "passed");
  const protest = activityId ? protestBlocker(activityId) : null;

  async function submit() {
    const next: Errors = {};

    if (!activity || !passed) next.activity = "Choose a procurement whose post-qualification has passed.";
    if (number.trim().length < 3) next.seq = "Enter the BAC resolution number.";
    if (!notFuture(date)) next.date = "Enter the resolution date (it cannot be in the future).";
    if (summary.trim().length < 30) next.recommendation = "State the recommendation as written in the resolution (at least 30 characters).";

    setErrors(next);

    if (Object.keys(next).length > 0 || protest || !activity) return;

    setSaving(true);
    const outcome = await recommendAward(activity.id, { number: number.trim(), date, summary: summary.trim() });
    setSaving(false);

    if (!outcome.ok) {
      toast.error("Recommendation not recorded", outcome.error);
      return;
    }

    toast.success("Award recommendation recorded", "It is with the HoPE for the decision.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Prepare award recommendation"
      description="Records the BAC resolution recommending award to the post-qualified bidder. The HoPE then decides."
      size="lg"
      footer={
        candidates.length > 0 ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button icon={FileCheck2} onClick={() => void submit()} disabled={protest !== null} loading={saving}>
              Record recommendation
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      {candidates.length === 0 ? (
        <EmptyState icon={FileCheck2} title="No procurement is ready for a recommendation" description="A recommendation is prepared after a bidder passes post-qualification." />
      ) : (
        <div className="space-y-4">
          <Field label="Procurement activity" htmlFor="rec-activity" required error={errors.activity}>
            <Select id="rec-activity" value={activityId} onChange={(event) => setActivityId(event.target.value)} options={candidates.map((item) => ({ value: item.id, label: `${item.referenceNo ?? item.id} — ${item.title ?? ""}` }))} />
          </Field>
          {passed ? (
            <Alert tone="info" title={`${supplierName(passed.supplierId)} — ${formatMoney(passed.calculatedAmount)}`}>
              Passed post-qualification. The award is recorded on this bidder at its calculated amount.
            </Alert>
          ) : null}
          {protest ? <Alert tone="warning" title="Recommendation blocked">{protest}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="BAC resolution no." htmlFor="rec-seq" required error={errors.seq}>
              <Input id="rec-seq" value={number} invalid={Boolean(errors.seq)} onChange={(event) => setNumber(event.target.value)} />
            </Field>
            <Field label="Resolution date" htmlFor="rec-date" required error={errors.date}>
              <Input id="rec-date" type="date" value={date} invalid={Boolean(errors.date)} onChange={(event) => setDate(event.target.value)} />
            </Field>
          </div>
          <Field label="Recommendation" htmlFor="rec-text" required error={errors.recommendation}>
            <Textarea id="rec-text" rows={4} value={summary} invalid={Boolean(errors.recommendation)} onChange={(event) => setSummary(event.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  );
}

type Errors = Partial<Record<"activity" | "supplier" | "amount" | "seq" | "date" | "postQual" | "recommendation", string>>;

function PrepareRecommendationBody({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useSession();
  const awards = useCollection<Award>("awards");
  const activities = useCollection<ActivityRow>("procurementActivities");
  const submissions = useCollection<SubmissionRow>("bidSubmissions");
  const resolutions = useCollection<ResolutionRow>("bacResolutions");

  const candidates = useMemo(
    () => buildCandidates(activities, awards).filter((candidate) => (user ? canSeeOffice(user, candidate.officeId) : false)),
    [activities, awards, user],
  );

  function openedAmounts(activityId: string): Map<string, string> {
    const map = new Map<string, string>();

    for (const submission of submissions) {
      if (submission.activityId === activityId && submission.supplierId && submission.bidAmount && !submission.sealed && submission.status !== "withdrawn") {
        map.set(submission.supplierId, submission.bidAmount);
      }
    }

    return map;
  }

  function biddersOf(candidate: Candidate | undefined): string[] {
    if (!candidate) return [];

    const fromSubmissions = submissions.filter((submission) => submission.activityId === candidate.activityId && submission.supplierId).map((submission) => submission.supplierId as string);

    return Array.from(new Set([...candidate.bidderIds, ...fromSubmissions]));
  }

  function defaultsFor(candidate: Candidate | undefined) {
    const supplierId = candidate?.suggestedSupplierId ?? biddersOf(candidate)[0] ?? "";
    const resolution = resolutions.find((row) => row.activityId === candidate?.activityId && row.type === "recommend_award" && row.status === "approved");

    return {
      supplierId,
      amount: candidate ? (openedAmounts(candidate.activityId).get(supplierId) ?? "") : "",
      seq: resolution?.seq ?? "",
      date: resolution?.resolvedOn ?? "",
    };
  }

  const initial = defaultsFor(candidates[0]);
  const [activityId, setActivityId] = useState(candidates[0]?.activityId ?? "");
  const [supplierId, setSupplierId] = useState(initial.supplierId);
  const [amount, setAmount] = useState(initial.amount);
  const [seq, setSeq] = useState(initial.seq);
  const [resolutionDate, setResolutionDate] = useState(initial.date);
  const [fundSource, setFundSource] = useState(FUND_SOURCES[0]);
  const [postQual, setPostQual] = useState("");
  const [recommendation, setRecommendation] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  const candidate = candidates.find((item) => item.activityId === activityId);
  const bidders = biddersOf(candidate);
  const protest = candidate ? protestBlocker(candidate.activityId) : null;

  function chooseActivity(nextId: string) {
    const next = candidates.find((item) => item.activityId === nextId);
    const defaults = defaultsFor(next);

    setActivityId(nextId);
    setSupplierId(defaults.supplierId);
    setAmount(defaults.amount);
    setSeq(defaults.seq);
    setResolutionDate(defaults.date);
    setErrors({});
  }

  function submit() {
    if (!user || !candidate) return;

    const next: Errors = {};
    const cleanAmount = amount.replaceAll(",", "").trim();

    if (!supplierId) next.supplier = "Choose the bidder the BAC recommends.";
    if (!isValidAmount(cleanAmount) || toCentavos(cleanAmount) <= BigInt(0)) next.amount = "Enter the calculated bid amount, e.g. 1125000.00.";
    else if (compareAmounts(cleanAmount, candidate.abc) > 0) next.amount = `The amount cannot exceed the ABC of ${formatMoney(candidate.abc)}.`;
    if (!/^\d{4}-\d{3}$/.test(seq.trim())) next.seq = "Use the resolution series number, e.g. 2026-123.";
    if (!notFuture(resolutionDate)) next.date = "Enter the resolution date (it cannot be in the future).";
    if (postQual.trim().length < 20) next.postQual = "Summarise the post-qualification result (at least 20 characters).";
    if (recommendation.trim().length < 30) next.recommendation = "State the recommendation as written in the resolution (at least 30 characters).";

    setErrors(next);

    if (Object.keys(next).length > 0 || protest) return;

    const normalised = fromCentavos(toCentavos(cleanAmount));
    const amounts = openedAmounts(candidate.activityId);
    amounts.set(supplierId, normalised);
    const ranked = Array.from(amounts.entries()).sort((a, b) => compareAmounts(a[1], b[1]));
    const bids: BidLine[] = ranked.map(([bidder, value], index) => ({
      supplierId: bidder,
      bidAmount: value,
      calculatedAmount: value,
      rank: index + 1,
      outcome: bidder === supplierId ? "recommended" : "responsive",
    }));

    const baseId = `awd-${candidate.activityId.replace(/^act-/, "")}`;
    const taken = new Set(awards.map((award) => award.id));
    let id = baseId;
    let revision = 2;

    while (taken.has(id)) {
      id = `${baseId}-r${revision}`;
      revision += 1;
    }

    const at = nowIso();
    const number = id.toUpperCase();
    const resolutionNo = `BAC Resolution No. ${seq.trim()}`;
    const record: Award = {
      id,
      status: "recommended",
      number,
      title: candidate.title,
      projectKey: candidate.projectKey,
      activityId: candidate.activityId,
      activityRef: candidate.ref,
      prNo: candidate.prNo,
      officeId: candidate.officeId,
      category: candidate.category,
      modeLabel: candidate.modeLabel,
      fundSource,
      abc: candidate.abc,
      amount: normalised,
      supplierId,
      openingDate: candidate.openingDate ?? "",
      bids,
      postQualification: { completedAt: resolutionDate, summary: postQual.trim(), leadName: "Technical Working Group" },
      bacResolutionNo: resolutionNo,
      bacResolutionDate: resolutionDate,
      recommendation: recommendation.trim(),
      recommendedAt: at,
      recommendedByName: user.name,
      protest: { status: "none" },
      conflictChecks: [],
      documents: [],
      history: [
        {
          id: newId("his"),
          at,
          actorId: user.id,
          actorName: user.name,
          actorRole: user.primaryRole.name,
          action: "Prepared award recommendation",
          actionCode: "prepare",
          toStatus: "recommended",
          note: `${resolutionNo} dated ${resolutionDate} recorded as the basis of the recommendation.`,
        },
      ],
      createdAt: at,
      updatedAt: at,
    };

    const actor = actorOf(user);
    addRecord("awards", record, actor, `Prepared award recommendation ${number}`);
    syncActivityStage(candidate.activityId, "recommended", actor, `Award recommended (${number})`);
    addNotification({
      title: "Award recommendation awaiting the conflict check and decision",
      body: `${resolutionNo} recommends award of ${candidate.title} to ${supplierName(supplierId)} at ${formatMoney(normalised)}.`,
      href: routes.award(id),
      module: "contracts",
      recipientRoleCodes: ["legal_officer", "hope"],
      tone: "info",
    });
    toast.success("Award recommendation recorded", "The Legal Unit records the conflict-of-interest check next; then the HoPE decides.");
    onClose();
    router.push(routes.award(id));
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Prepare award recommendation"
      description="Record the BAC resolution recommending award. The HoPE decides; the system only checks the gates."
      footer={
        candidates.length > 0 ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button icon={FileCheck2} onClick={submit} disabled={protest !== null}>
              Record recommendation
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      {candidates.length === 0 ? (
        <EmptyState
          icon={FileCheck2}
          title="No procurement is ready for an award recommendation"
          description="A recommendation can be prepared once post-qualification of the ranked bidder is complete and no award is pending for the activity."
          compact
        />
      ) : (
        <div className="space-y-4">
          <Field label="Procurement activity" htmlFor="rec-activity" required error={errors.activity}>
            <Select
              id="rec-activity"
              value={activityId}
              onChange={(event) => chooseActivity(event.target.value)}
              options={candidates.map((item) => ({ value: item.activityId, label: `${item.ref} — ${item.title}` }))}
            />
          </Field>
          {candidate ? (
            <p className="text-xs text-slate-500">
              {officeName(candidate.officeId)} · {candidate.modeLabel} · ABC {formatMoney(candidate.abc)}
            </p>
          ) : null}
          {protest ? (
            <Alert tone="warning" title="Downstream steps are suspended">
              {protest}
            </Alert>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Recommended bidder" htmlFor="rec-supplier" required error={errors.supplier}>
              <Select
                id="rec-supplier"
                value={supplierId}
                placeholder="Choose a bidder"
                invalid={Boolean(errors.supplier)}
                onChange={(event) => {
                  setSupplierId(event.target.value);
                  setAmount(openedAmounts(activityId).get(event.target.value) ?? amount);
                  setErrors((current) => ({ ...current, supplier: undefined }));
                }}
                options={bidders.map((bidder) => ({ value: bidder, label: supplierName(bidder) }))}
              />
            </Field>
            <Field label="Calculated bid amount" htmlFor="rec-amount" required error={errors.amount} hint="As corrected by the BAC; cannot exceed the ABC.">
              <MoneyInput
                id="rec-amount"
                value={amount}
                invalid={Boolean(errors.amount)}
                onChange={(value) => {
                  setAmount(value);
                  setErrors((current) => ({ ...current, amount: undefined }));
                }}
              />
            </Field>
            <Field label="BAC resolution series no." htmlFor="rec-seq" required error={errors.seq} hint="Prefilled when the BAC module has an approved resolution.">
              <Input id="rec-seq" value={seq} placeholder="2026-123" invalid={Boolean(errors.seq)} onChange={(event) => setSeq(event.target.value)} />
            </Field>
            <Field label="Resolution date" htmlFor="rec-date" required error={errors.date}>
              <Input id="rec-date" type="date" value={resolutionDate} invalid={Boolean(errors.date)} onChange={(event) => setResolutionDate(event.target.value)} />
            </Field>
          </div>
          <Field label="Fund source" htmlFor="rec-fund" required>
            <Select id="rec-fund" value={fundSource} onChange={(event) => setFundSource(event.target.value)} options={FUND_SOURCES.map((value) => ({ value, label: value }))} />
          </Field>
          <Field label="Post-qualification result" htmlFor="rec-pq" required error={errors.postQual}>
            <Textarea id="rec-pq" rows={2} value={postQual} invalid={Boolean(errors.postQual)} placeholder="e.g. Passed. Legal, technical and financial documents verified; submitted products conformed to the specifications." onChange={(event) => setPostQual(event.target.value)} />
          </Field>
          <Field label="Recommendation" htmlFor="rec-text" required error={errors.recommendation}>
            <Textarea id="rec-text" rows={3} value={recommendation} invalid={Boolean(errors.recommendation)} placeholder="The BAC recommends award of the contract to … at ₱… , the Lowest Calculated and Responsive Bid." onChange={(event) => setRecommendation(event.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  );
}
