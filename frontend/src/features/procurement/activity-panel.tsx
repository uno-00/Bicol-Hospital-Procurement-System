"use client";

import { useState } from "react";
import { CircleSlash, Info, Play, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Alert } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { formatDateTime } from "@/lib/format";
import type { ProcurementActivity } from "@/mock/modules/procurement/types";
import { activityDetailWorkflow, activityPanelWorkflow } from "@/mock/modules/procurement/workflows";
import { actorOf, useSession } from "@/mock/session";
import { STAGES } from "@/mock/spine";
import { evaluateActions, stateMeta } from "@/mock/workflow";
import { resumeActivity } from "./store-ops";

/**
 * Status and actions of a procurement activity. Generic transitions come from
 * the workflow; the mode decision points to its tab, and resuming restores the
 * exact stage the activity was suspended from.
 */
export function ActivityStatusCard({ activity, onShowMode }: { activity: ProcurementActivity; onShowMode: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [resuming, setResuming] = useState(false);

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const meta = stateMeta(activityDetailWorkflow, activity.status);
  const availability = evaluateActions(activityDetailWorkflow, activity, actor);
  const resume = availability.find((item) => item.action.code === "resume");
  const approve = availability.find((item) => item.action.code === "approve_mode");
  const resumeTarget = activity.suspendedFrom ?? "receiving";

  return (
    <Card title="Status & actions">
      <div className="space-y-4">
        <div>
          <WorkflowStatusBadge workflow={activityDetailWorkflow} status={activity.status} size="md" />
          {meta.description ? <p className="mt-2 text-sm text-slate-600">{meta.description}</p> : null}
        </div>

        {activity.status === "suspended" ? (
          <Alert tone="danger" title={`Suspended${activity.suspendedAt ? ` ${formatDateTime(activity.suspendedAt)}` : ""}`}>
            {activity.suspendReason ?? "No reason recorded."} Resuming returns the activity to {STAGES[resumeTarget].label}.
          </Alert>
        ) : null}
        {activity.status === "cancelled" ? (
          <Alert tone="danger" title={`Cancelled${activity.cancelledAt ? ` ${formatDateTime(activity.cancelledAt)}` : ""}`}>
            {activity.cancelReason ?? "No reason recorded."}
          </Alert>
        ) : null}

        {activity.status === "method_pending" ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <p className="font-medium text-amber-900">Mode decision pending</p>
            <p className="mt-0.5 text-amber-800">
              {approve?.permitted
                ? "Choose the mode and write your justification in the Mode decision tab. The system recommendation is advisory only."
                : "The BAC Chairperson records the decision and written justification in the Mode decision tab."}
            </p>
            <Button size="sm" variant={approve?.permitted ? "primary" : "secondary"} icon={Scale} className="mt-2.5" onClick={onShowMode}>
              {approve?.permitted ? "Decide the procurement mode" : "View mode decision"}
            </Button>
          </div>
        ) : null}

        {resume ? (
          resume.permitted ? (
            <Button icon={Play} onClick={() => setResuming(true)}>
              Resume activity
            </Button>
          ) : (
            <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <CircleSlash className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
              <span>
                <span className="font-medium text-slate-700">Resume activity</span> — {resume.reasons.join(" ")}
              </span>
            </p>
          )
        ) : null}

        <WorkflowActions workflow={activityPanelWorkflow} record={activity} />

        <p className="flex items-start gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Actions appear according to your role, office scope and the activity&apos;s stage. Later stages are recorded in Bidding &amp; Evaluation, Award and Contracts.
        </p>
      </div>

      <ConfirmDialog
        open={resuming}
        onClose={() => setResuming(false)}
        title="Resume activity?"
        message={`${activity.referenceNo} returns to ${STAGES[resumeTarget].label}. Issue a bid bulletin if the schedule changed while it was suspended.`}
        confirmLabel="Resume activity"
        requireReason
        reasonLabel="Basis for resuming"
        onConfirm={({ reason }) => {
          const label = resumeActivity(activity, reason, actor);

          toast.success("Activity resumed", `${activity.referenceNo} is back at ${label}.`);
        }}
      />
    </Card>
  );
}
