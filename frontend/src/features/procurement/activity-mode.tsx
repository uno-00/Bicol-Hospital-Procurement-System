"use client";

import { useState } from "react";
import { CircleDashed, Gavel } from "lucide-react";
import { Badge, MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DescriptionList } from "@/components/ui/data-display";
import { THEAD_CLASS, TH_CLASS } from "@/components/ui/data-table";
import { Alert, HelpDisclosure } from "@/components/ui/feedback";
import { Field, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDateTime, formatMoney } from "@/lib/format";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { decideMode } from "@/lib/api/procurement-commands";
import { runTransition } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import { MODE_OPTIONS, SMALL_VALUE_CEILING, modeOption } from "@/mock/modules/procurement/mode-rules";
import type { ProcurementActivity } from "@/mock/modules/procurement/types";
import { activityDetailWorkflow } from "@/mock/modules/procurement/workflows";
import { actorOf, useSession } from "@/mock/session";
import { evaluateActions, isOutOfReach } from "@/mock/workflow";
import { patchActivity } from "./store-ops";

const MIN_JUSTIFICATION = 30;

function DecisionForm({ activity }: { activity: ProcurementActivity }) {
  const { user } = useSession();
  const toast = useToast();
  const [code, setCode] = useState(activity.mode.selectedCode ?? activity.mode.recommendation.code);
  const [justification, setJustification] = useState(activity.mode.justification ?? "");
  const [attempted, setAttempted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // On the backend the choices are the configured legal reference list, not the sample list.
  const configured = useCollection<{ id: string; code: string; label: string }>("procurementModes");

  if (!user) {
    return null;
  }

  const sessionUser = user;
  const options = PROCUREMENT_FROM_API ? configured.map((mode) => ({ code: mode.code, label: mode.label, condition: "Configured procurement mode. Cite its legal basis in the justification." })) : MODE_OPTIONS;
  const option = PROCUREMENT_FROM_API ? options.find((entry) => entry.code === code) : modeOption(code);
  // Only when the system made a recommendation: with none, there is nothing to differ from.
  const differs = Boolean(activity.mode.recommendation.code) && code !== activity.mode.recommendation.code;
  const error = justification.trim().length < MIN_JUSTIFICATION ? `Write a justification of at least ${MIN_JUSTIFICATION} characters, citing the condition that applies.` : null;

  async function decide(): Promise<string | void> {
    if (PROCUREMENT_FROM_API) {
      const outcome = await decideMode(activity, code, justification.trim());

      if (!outcome.ok) {
        return outcome.error;
      }

      toast.success("Procurement mode approved and recorded.", `${option?.label ?? code} recorded for ${activity.referenceNo}.`);

      return;
    }

    patchActivity(activity.id, (record) => ({ mode: { ...record.mode, selectedCode: code } }), actorOf(sessionUser), `Selected ${option?.label ?? code} for ${activity.referenceNo}`);

    const result = runTransition(activityDetailWorkflow, activity.id, "approve_mode", actorOf(sessionUser), justification.trim());

    if (!result.ok) {
      return result.reasons.join(" ");
    }

    toast.success(result.message, `${option?.label ?? code} recorded for ${activity.referenceNo}.`);
  }

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Procurement mode</legend>
        <div className="mt-2 space-y-2" role="radiogroup">
          {PROCUREMENT_FROM_API && options.length === 0 ? (
            <Alert tone="warning" title="No procurement modes are configured">
              The modes and their legal conditions are reference data BRHMC has not loaded yet. A mode cannot be decided until they are.
            </Alert>
          ) : null}
          {options.map((entry) => {
            const selected = entry.code === code;

            return (
              <button
                key={entry.code}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setCode(entry.code)}
                className={cn("block w-full rounded-lg border px-4 py-3 text-left transition", selected ? "border-brand-500 bg-brand-50/40 ring-1 ring-brand-500" : "border-slate-200 hover:border-slate-300")}
              >
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                  {entry.label}
                  {entry.code === activity.mode.recommendation.code ? <Badge tone="neutral">System recommendation</Badge> : null}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">{entry.condition}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {differs ? (
        <Alert tone="info" title="Your decision differs from the system recommendation">
          That is allowed — the recommendation is advisory. Explain in the justification why {option?.label ?? "this mode"} applies.
        </Alert>
      ) : null}

      <Field label="Written justification" htmlFor="mode-justification" required hint="Recorded permanently with your decision and shown in the history." error={attempted ? error : null}>
        <Textarea id="mode-justification" rows={5} value={justification} invalid={attempted && Boolean(error)} onChange={(event) => setJustification(event.target.value)} />
      </Field>

      <Button
        icon={Gavel}
        onClick={() => {
          setAttempted(true);

          if (!error) {
            setConfirming(true);
          }
        }}
      >
        Approve procurement mode
      </Button>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Approve the procurement mode?"
        message={
          <span>
            You are approving <span className="font-medium text-slate-800">{option?.label}</span> for {activity.referenceNo}. The decision and your justification are recorded permanently; the BAC Secretariat is then asked to set the Calendar of Activities.
          </span>
        }
        confirmLabel="Approve mode"
        onConfirm={() => decide()}
      />
    </div>
  );
}

export function ModeDecisionTab({ activity }: { activity: ProcurementActivity }) {
  const { user } = useSession();

  if (!user) {
    return null;
  }

  const mode = activity.mode;
  const approve = evaluateActions(activityDetailWorkflow, activity, actorOf(user)).find((item) => item.action.code === "approve_mode");
  const decided = Boolean(mode.decidedCode);
  const differs = decided && Boolean(mode.recommendation.code) && mode.decidedCode !== mode.recommendation.code;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="System recommendation" actions={<Badge tone="neutral">Recommendation only</Badge>}>
          <div className="space-y-4">
            <div>
              <p className="text-lg font-semibold text-slate-900">{mode.recommendation.label}</p>
              <p className="text-xs text-slate-500">
                Generated {formatDateTime(mode.recommendation.generatedAt)} · {mode.recommendation.ruleSet} <MockBadge />
              </p>
            </div>
            <div>
              <p className="text-[13px] text-slate-500">Basis</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {mode.recommendation.basis.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
            <p className="text-xs text-slate-500">The system suggests; an authorised person decides. The recommendation never changes the mode by itself.</p>
          </div>
        </Card>

        <Card title="Decision" actions={decided ? <Badge tone="neutral">{differs ? "Differs from the recommendation" : "Follows the recommendation"}</Badge> : undefined}>
          {decided ? (
            <div className="space-y-4">
              <p className="text-lg font-semibold text-slate-900">{mode.decidedLabel}</p>
              <DescriptionList
                columns={2}
                items={[
                  { label: "Decided by", value: mode.decidedByName ?? "—" },
                  { label: "Decided on", value: formatDateTime(mode.decidedAt) },
                ]}
              />
              <div>
                <p className="text-[13px] text-slate-500">Written justification</p>
                <blockquote className="mt-1.5 border-l-2 border-slate-300 pl-3 text-sm text-slate-700">{mode.justification}</blockquote>
              </div>
            </div>
          ) : activity.status === "method_pending" && approve?.permitted ? (
            <DecisionForm activity={activity} />
          ) : (
            <div className="space-y-3 text-sm text-slate-600">
              <p className="flex items-center gap-2 font-medium text-slate-800">
                <CircleDashed className="size-4 text-slate-400" aria-hidden />
                {activity.status === "method_pending" ? "Awaiting the decision of the BAC Chairperson" : "No decision recorded"}
              </p>
              <p>
                Requested by {mode.requestedByName} on {formatDateTime(mode.requestedAt)}.
              </p>
              {approve && !approve.permitted && !isOutOfReach(approve) ? <p className="text-xs text-slate-500">{approve.reasons.join(" ")}</p> : null}
            </div>
          )}
        </Card>
      </div>

      <HelpDisclosure title="Modes and conditions">
        <div className="space-y-3">
          <p className="flex flex-wrap items-center gap-1.5">
            The conditions the decision maker weighs. Thresholds are shown as configured. <MockBadge />
          </p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 scroll-thin">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className={THEAD_CLASS}>
                <tr>
                  <th scope="col" className={`${TH_CLASS} text-left`}>
                    Mode
                  </th>
                  <th scope="col" className={`${TH_CLASS} text-left`}>
                    Reference prefix
                  </th>
                  <th scope="col" className={`${TH_CLASS} text-left`}>
                    Condition
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MODE_OPTIONS.map((entry) => (
                  <tr key={entry.code} className={entry.code === (mode.decidedCode ?? mode.recommendation.code) ? "bg-brand-50/40" : undefined}>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">{entry.label}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-slate-600">BRHMC-{entry.prefix}</td>
                    <td className="min-w-72 px-4 py-3 text-slate-600">{entry.condition}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            Small value ceiling for goods: <span className="font-medium tabular-nums text-slate-800">{formatMoney(SMALL_VALUE_CEILING)}</span> <MockBadge />
            <span className="text-slate-400" aria-hidden>
              ·
            </span>
            ABC of this activity: <span className="font-medium tabular-nums text-slate-800">{formatMoney(activity.abc)}</span>
          </p>
        </div>
      </HelpDisclosure>
    </div>
  );
}
