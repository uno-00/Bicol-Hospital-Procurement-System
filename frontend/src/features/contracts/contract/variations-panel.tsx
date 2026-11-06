"use client";

import { useState } from "react";
import { FilePlus2, GitBranch } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { KeyFigure } from "@/components/ui/data-display";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Checkbox, Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { compareAmounts, fromCentavos, isValidAmount, sumAmounts, toCentavos } from "@/lib/decimal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { VARIATION_LIMIT_PERCENT, VARIATION_TYPE } from "@/mock/modules/contracts/config";
import { cumulativeVariation, milestoneState, nextVariationNumber, variationWithinLimit } from "@/mock/modules/contracts/logic";
import type { Contract, Variation, VariationType } from "@/mock/modules/contracts/types";
import { officeById } from "@/mock/people";
import { useSession } from "@/mock/session";
import { addDays } from "../format";
import { PendingValue, notFuture } from "../shared";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { recordVariation } from "@/lib/api/procurement-commands";
import { changeContract, newDocument, withDocument } from "./contract-ops";

/** Variations are recorded from signature until completion; the connected backend also accepts them on a completed contract, until close-out. */
const OPEN_STATES = new Set(PROCUREMENT_FROM_API ? ["signed", "ntp_issued", "implementing", "completed"] : ["signed", "ntp_issued", "implementing"]);

/** "+₱12,000.00", "−₱5,000.00" or "₱0.00". */
function signedMoney(amount: string): string {
  const comparison = compareAmounts(amount, "0");

  if (comparison === 0) return formatMoney("0");

  return comparison > 0 ? `+${formatMoney(amount)}` : `−${formatMoney(amount.replace(/^-/, ""))}`;
}

function VariationCard({ contract, variation }: { contract: Contract; variation: Variation }) {
  const affected = contract.milestones.filter((milestone) => variation.milestoneIds.includes(milestone.id));

  return (
    <li className="rounded-lg border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">
            {variation.number} · {VARIATION_TYPE[variation.type]}
          </p>
          <p className="font-medium text-slate-900">{variation.title}</p>
        </div>
        <StatusBadge label={`Created version ${variation.version}`} tone="neutral" />
      </div>
      <p className="mt-2 text-sm text-slate-700">{variation.reason}</p>
      <dl className="mt-3 grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-slate-500">Cost impact</dt>
          <dd className="font-medium tabular-nums text-slate-800">{signedMoney(variation.costImpact)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Time impact</dt>
          <dd className="font-medium text-slate-800">
            {variation.timeImpactDays > 0 ? `${variation.timeImpactDays} calendar days${variation.extendsCompletion ? " · completion extended" : ""}` : "None"}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Approved</dt>
          <dd className="text-slate-800">
            {variation.approvedByName}, {formatDate(variation.approvedAt)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Recorded</dt>
          <dd className="text-slate-800">
            {[variation.recordedByName, formatDateTime(variation.recordedAt)].filter(Boolean).join(", ")}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-slate-500">
        Authority: {variation.authorityRef}
        {affected.length > 0 ? ` · Milestones: ${affected.map((milestone) => milestone.title).join("; ")}` : ""}
      </p>
    </li>
  );
}

export function VariationsPanel({ contract }: { contract: Contract }) {
  const { can } = useSession();
  const [open, setOpen] = useState(false);

  const cumulative = cumulativeVariation(contract);
  const cap = fromCentavos((toCentavos(contract.originalAmount) * BigInt(VARIATION_LIMIT_PERCENT)) / BigInt(100));
  const used = toCentavos(cumulative) < BigInt(0) ? -toCentavos(cumulative) : toCentavos(cumulative);
  const headroom = fromCentavos(toCentavos(cap) - used);
  const versions = [...contract.versions].sort((a, b) => b.version - a.version);
  const variations = [...contract.variations].sort((a, b) => b.version - a.version);
  const mayRecord = can("contract.variation.record");
  const canRecord = mayRecord && OPEN_STATES.has(contract.status);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl space-y-1.5">
          <p className="text-sm text-slate-600">
            Approved changes to time, cost or scope are recorded as variations. Each one creates a new contract version; earlier versions are kept unchanged for audit.
          </p>
          {PROCUREMENT_FROM_API ? (
            <p className="text-xs text-slate-500">
              Increases may total up to 10% of the original contract price, or up to 20% with the HoPE&apos;s approval (IRR Sec. 71.1.1 and 71.2.1, Goods and Infrastructure). The server refuses anything beyond.
            </p>
          ) : (
            <PendingValue>
              Cumulative limit of {VARIATION_LIMIT_PERCENT}% of the original contract amount ({formatMoney(cap)}) pending BRHMC validation
            </PendingValue>
          )}
        </div>
        {canRecord ? (
          <Button size="sm" icon={FilePlus2} onClick={() => setOpen(true)}>
            Record variation
          </Button>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KeyFigure label="Original amount" value={formatMoney(contract.originalAmount)} />
        <KeyFigure label="Current amount" value={formatMoney(contract.amount)} />
        <KeyFigure label="Cumulative change" value={signedMoney(cumulative)} tone={compareAmounts(cumulative, "0") === 0 ? "neutral" : "warning"} />
        <KeyFigure label="Remaining within the limit" value={formatMoney(headroom)} />
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-500">Contract versions</p>
        {versions.length === 0 ? (
          <p className="text-sm text-slate-500">Version 1 is created when the HoPE&apos;s signature completes the ladder.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 scroll-thin">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50/80 text-left text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Version</th>
                  <th className="px-4 py-2.5">Basis</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5">Completion</th>
                  <th className="px-4 py-2.5">Effective</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {versions.map((version) => (
                  <tr key={version.version} className={version.current ? "bg-slate-50" : undefined}>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span className="mr-2 font-semibold text-slate-900">v{version.version}</span>
                      <StatusBadge label={version.current ? "Current" : "Kept on file"} tone={version.current ? "success" : "neutral"} />
                    </td>
                    <td className="min-w-56 px-4 py-2.5 text-slate-700">{version.basis}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium tabular-nums text-slate-900">{formatMoney(version.amount)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">{formatDate(version.completionDate)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">
                      {formatDate(version.effectiveAt)}{version.recordedByName ? ` · ${version.recordedByName}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {variations.length === 0 ? (
        <EmptyState icon={GitBranch} title="No variations recorded" description="The contract is being implemented as signed." compact />
      ) : (
        <ul className="space-y-3">
          {variations.map((variation) => (
            <VariationCard key={variation.id} contract={contract} variation={variation} />
          ))}
        </ul>
      )}

      {mayRecord && !canRecord ? <p className="text-xs text-slate-500">{PROCUREMENT_FROM_API ? "Variations can be recorded from signature until close-out." : "Variations can be recorded from signature until completion."}</p> : null}

      {open ? <RecordVariationModal contract={contract} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

type Direction = "none" | "additive" | "deductive";

type VariationErrors = Partial<Record<"title" | "reason" | "amount" | "days" | "milestones" | "authority" | "approvedOn" | "approvedBy" | "limit", string>>;

function RecordVariationModal({ contract, onClose }: { contract: Contract; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const [type, setType] = useState<VariationType>("time_extension");
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");
  const [direction, setDirection] = useState<Direction>("none");
  const [amount, setAmount] = useState("");
  const [days, setDays] = useState("0");
  const [selected, setSelected] = useState<string[]>([]);
  const [extendsCompletion, setExtendsCompletion] = useState(false);
  const [authorityRef, setAuthorityRef] = useState("");
  const [approvedOn, setApprovedOn] = useState("");
  const [approvedBy, setApprovedBy] = useState(() => officeById("off-omcc")?.headName ?? "");
  const [errors, setErrors] = useState<VariationErrors>({});
  /** Connected mode: the HoPE approved an increase beyond 10%, up to 20% (IRR Sec. 71.1.1, 71.2.1). */
  const [hopeApproved, setHopeApproved] = useState(false);

  const openMilestones = contract.milestones.filter((milestone) => milestoneState(contract, milestone) !== "accepted").sort((a, b) => a.sequence - b.sequence);
  const clean = amount.replaceAll(",", "").trim();
  const dayCount = Number.parseInt(days || "0", 10);
  const amountOk = direction === "none" || (isValidAmount(clean) && toCentavos(clean) > BigInt(0));
  const signedCost = direction === "none" || !amountOk ? "0.00" : direction === "deductive" ? fromCentavos(-toCentavos(clean)) : fromCentavos(toCentavos(clean));
  const newAmount = sumAmounts([contract.amount, signedCost]);
  const newCompletion = extendsCompletion && dayCount > 0 ? addDays(contract.completionDate, dayCount) : contract.completionDate;
  // Connected mode applies no limit: the legal limit is not configured.
  const withinLimit = PROCUREMENT_FROM_API || variationWithinLimit(contract, signedCost, VARIATION_LIMIT_PERCENT);
  const version = contract.versions.reduce((max, item) => Math.max(max, item.version), 0) + 1;
  const number = nextVariationNumber(contract);

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function submit() {
    if (!user) return;

    const next: VariationErrors = {};

    if (title.trim().length < 10) next.title = "Give the variation a short title (at least 10 characters).";
    if (reason.trim().length < 20) next.reason = "Explain the justification (at least 20 characters).";
    if (!amountOk) next.amount = "Enter the cost impact, e.g. 25000.00.";
    if (!Number.isInteger(dayCount) || dayCount < 0 || dayCount > 365) next.days = "Enter 0 to 365 calendar days.";
    else if (type === "time_extension" && dayCount < 1) next.days = "A time extension needs at least one day.";
    if (type === "time_extension" && direction !== "none") next.amount = "A time extension has no cost impact; record a variation order instead.";
    if (type === "variation_order" && direction === "none" && dayCount < 1) next.amount = "A variation order changes the cost, the time or both.";
    // Connected mode: a variation applies to the contract as a whole.
    if (!PROCUREMENT_FROM_API && dayCount > 0 && selected.length === 0 && !extendsCompletion) next.milestones = "Choose the milestones the extra time applies to, or extend the completion date.";
    if (!PROCUREMENT_FROM_API && direction !== "none" && selected.length === 0) next.milestones = "Choose the milestone that carries the cost change (the first one selected).";

    if (direction === "deductive" && amountOk && selected.length > 0) {
      const target = contract.milestones.find((milestone) => milestone.id === selected[0]);

      if (target && toCentavos(target.amount) + toCentavos(signedCost) <= BigInt(0)) next.amount = "The deduction exceeds the amount of the first selected milestone.";
    }

    if (!withinLimit) next.limit = `The cumulative change would exceed ${VARIATION_LIMIT_PERCENT}% of the original contract amount.`;
    if (authorityRef.trim().length < 5) next.authority = "Enter the approval reference, e.g. the memorandum approved by the HoPE.";
    if (!notFuture(approvedOn)) next.approvedOn = "Enter the approval date (it cannot be in the future).";
    if (approvedBy.trim().length < 3) next.approvedBy = "Enter who approved the variation.";

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      const outcome = await recordVariation(contract.id, {
        type,
        description: title.trim(),
        amountChange: compareAmounts(signedCost, "0") !== 0 ? signedCost : undefined,
        daysChange: dayCount > 0 ? dayCount : undefined,
        authorityReference: `${authorityRef.trim()} (approved ${approvedOn} by ${approvedBy.trim()})`,
        reason: reason.trim(),
        hopeApproved,
      });

      if (!outcome.ok) {
        setErrors({ authority: outcome.error });
        return;
      }

      toast.success("Variation recorded", "A new contract version is current; earlier versions are kept unchanged.");
      onClose();
      return;
    }

    const at = nowIso();
    const costChanged = compareAmounts(signedCost, "0") !== 0;
    const pricedMilestone = costChanged ? selected[0] : undefined;
    const variation: Variation = {
      id: newId("vo"),
      number,
      version,
      type,
      title: title.trim(),
      reason: reason.trim(),
      costImpact: signedCost,
      timeImpactDays: dayCount,
      milestoneIds: selected,
      extendsCompletion: extendsCompletion && dayCount > 0,
      authorityRef: authorityRef.trim(),
      approvedAt: approvedOn,
      approvedByName: approvedBy.trim(),
      recordedAt: at,
      recordedByName: user.name,
    };

    changeContract(
      contract,
      user,
      (record) => ({
        amount: newAmount,
        completionDate: newCompletion,
        versions: [
          ...record.versions.map((item) => ({ ...item, current: false })),
          { version, basis: `Variation ${number} — ${variation.title}`, amount: newAmount, completionDate: newCompletion, effectiveAt: at, recordedByName: user.name, current: true },
        ],
        variations: [...record.variations, variation],
        milestones: record.milestones.map((milestone) => {
          if (!selected.includes(milestone.id)) return milestone;

          const moved = dayCount > 0 ? { dueDate: addDays(milestone.dueDate, dayCount), originalDueDate: milestone.originalDueDate ?? milestone.dueDate } : {};
          const priced = milestone.id === pricedMilestone ? { amount: sumAmounts([milestone.amount, signedCost]) } : {};

          return { ...milestone, ...moved, ...priced };
        }),
        documents: withDocument(record.documents, newDocument(`${number} — Approved ${VARIATION_TYPE[type]}.pdf`, "Variation", user, { status: "approved" })),
      }),
      `Recorded variation ${number} on ${contract.number}`,
      {
        action: `Recorded variation ${number} (contract version ${version})`,
        note: `${VARIATION_TYPE[type]}: ${variation.title}.${version > 1 ? ` Version ${version - 1} kept unchanged.` : ""}`,
        auditAction: "contracts.variation.recorded",
      },
    );
    addNotification({
      title: "Contract variation recorded",
      body: `${number} on ${contract.number}: ${variation.title}. Contract version ${version} is now current.`,
      href: `${routes.contract(contract.id)}?tab=variations`,
      module: "contracts",
      recipientRoleCodes: costChanged ? ["hope", "accountant"] : ["hope"],
      tone: "info",
    });
    toast.success(`Variation ${number} recorded`, `Contract version ${version} is now current; earlier versions are kept unchanged.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Record variation ${number}`}
      description={`${contract.number} · creates contract version ${version}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={FilePlus2} onClick={() => void submit()}>
            Record variation
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" htmlFor="vo-type" required>
            <Select
              id="vo-type"
              value={type}
              onChange={(event) => setType(event.target.value as VariationType)}
              options={(Object.keys(VARIATION_TYPE) as VariationType[]).map((value) => ({ value, label: VARIATION_TYPE[value] }))}
            />
          </Field>
          <Field label="Title" htmlFor="vo-title" required error={errors.title}>
            <Input id="vo-title" value={title} invalid={Boolean(errors.title)} placeholder="e.g. Seven-day extension of the October delivery" onChange={(event) => setTitle(event.target.value)} />
          </Field>
        </div>
        <Field label="Justification" htmlFor="vo-reason" required error={errors.reason}>
          <Textarea id="vo-reason" rows={3} value={reason} invalid={Boolean(errors.reason)} onChange={(event) => setReason(event.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Cost impact" htmlFor="vo-direction" required>
            <Select
              id="vo-direction"
              value={direction}
              onChange={(event) => setDirection(event.target.value as Direction)}
              options={[
                { value: "none", label: "No cost change" },
                { value: "additive", label: "Additive (increase)" },
                { value: "deductive", label: "Deductive (decrease)" },
              ]}
            />
          </Field>
          <Field label="Amount" htmlFor="vo-amount" error={errors.amount}>
            <MoneyInput id="vo-amount" value={amount} disabled={direction === "none"} invalid={Boolean(errors.amount)} onChange={setAmount} />
          </Field>
          <Field label="Time impact (calendar days)" htmlFor="vo-days" error={errors.days}>
            <Input id="vo-days" inputMode="numeric" value={days} invalid={Boolean(errors.days)} onChange={(event) => setDays(event.target.value.replace(/\D/g, ""))} />
          </Field>
        </div>
        <Checkbox
          checked={extendsCompletion}
          onChange={(event) => setExtendsCompletion(event.target.checked)}
          label="Extend the contract completion date by the time impact"
          description={`Current completion date: ${formatDate(contract.completionDate)}`}
        />
        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-700">Affected milestones</p>
          {openMilestones.length === 0 ? (
            <p className="text-xs text-slate-500">Every milestone is already accepted.</p>
          ) : (
            <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3 scroll-thin">
              {openMilestones.map((milestone) => (
                <Checkbox
                  key={milestone.id}
                  checked={selected.includes(milestone.id)}
                  onChange={() => toggle(milestone.id)}
                  label={`${milestone.sequence}. ${milestone.title}`}
                  description={`Due ${formatDate(milestone.dueDate)} · ${formatMoney(milestone.amount)}`}
                />
              ))}
            </div>
          )}
          {errors.milestones ? <p className="text-xs font-medium text-red-600">{errors.milestones}</p> : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Approval reference" htmlFor="vo-authority" required error={errors.authority}>
            <Input id="vo-authority" value={authorityRef} invalid={Boolean(errors.authority)} placeholder="e.g. PU-MEMO-2026-0142" onChange={(event) => setAuthorityRef(event.target.value)} />
          </Field>
          <Field label="Approved on" htmlFor="vo-approved-on" required error={errors.approvedOn}>
            <Input id="vo-approved-on" type="date" value={approvedOn} invalid={Boolean(errors.approvedOn)} onChange={(event) => setApprovedOn(event.target.value)} />
          </Field>
          <Field label="Approved by" htmlFor="vo-approved-by" required error={errors.approvedBy}>
            <Input id="vo-approved-by" value={approvedBy} invalid={Boolean(errors.approvedBy)} onChange={(event) => setApprovedBy(event.target.value)} />
          </Field>
        </div>
        {PROCUREMENT_FROM_API && compareAmounts(signedCost, "0") > 0 ? (
          <Checkbox
            checked={hopeApproved}
            onChange={(event) => setHopeApproved(event.target.checked)}
            label="The HoPE approved this increase"
            description="Needed when the increases total more than 10% of the original contract price, up to 20% (IRR Sec. 71.1.1 and 71.2.1)."
          />
        ) : null}
        <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-sm sm:grid-cols-3">
          <p>
            <span className="block text-xs text-slate-500">New contract amount</span>
            <span className="font-medium tabular-nums text-slate-900">{formatMoney(newAmount)}</span>
          </p>
          <p>
            <span className="block text-xs text-slate-500">Completion date</span>
            <span className="font-medium text-slate-900">{formatDate(newCompletion)}</span>
          </p>
          <p>
            <span className="block text-xs text-slate-500">Cumulative change after this</span>
            <span className="font-medium tabular-nums text-slate-900">{signedMoney(sumAmounts([cumulativeVariation(contract), signedCost]))}</span>
          </p>
        </div>
        {errors.limit || !withinLimit ? (
          <Alert tone="danger" title="Above the variation limit">
            {errors.limit ?? `The cumulative change would exceed ${VARIATION_LIMIT_PERCENT}% of the original contract amount.`}
          </Alert>
        ) : null}
      </div>
    </Modal>
  );
}
