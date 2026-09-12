"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, Play, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextLink } from "@/components/ui/text-link";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/format";
import type { ProcurementActivity } from "@/mock/modules/procurement/types";
import { FRONT_HALF_STAGES, activityDetailWorkflow, activityPanelWorkflow } from "@/mock/modules/procurement/workflows";
import { actorOf, useSession } from "@/mock/session";
import { STAGES } from "@/mock/spine";
import { evaluateActions, isOutOfReach } from "@/mock/workflow";
import { isExceptional, type DownstreamLink } from "./activity-logic";
import { NextStepActions, type NextStepItem } from "./next-step";
import { resumeActivity } from "./store-ops";

function sentenceCase(label: string): string {
  return `${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

/**
 * The "Next step" card of a procurement activity. Generic transitions come from
 * the workflow; the mode decision points to its tab, and resuming restores the
 * exact stage the activity was suspended from.
 */
export function ActivityStatusCard({ activity, links, onShowMode }: { activity: ProcurementActivity; links: DownstreamLink[]; onShowMode?: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [resuming, setResuming] = useState(false);

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const availability = evaluateActions(activityDetailWorkflow, activity, actor);
  const resume = availability.find((item) => item.action.code === "resume");
  const approve = availability.find((item) => item.action.code === "approve_mode");
  const resumeTarget = activity.suspendedFrom ?? "receiving";
  const status = activity.status;
  const before: NextStepItem[] = [];
  let lead: { title?: string; text: ReactNode } | null = null;

  if (status === "method_pending") {
    lead = {
      text: approve?.permitted
        ? "Choose the mode and write your justification in the Mode decision tab. The system recommendation is advisory only."
        : "The BAC Chairperson records the decision and written justification in the Mode decision tab.",
    };

    if (approve?.permitted) {
      before.push({
        key: "decide-mode",
        button: (
          <Button icon={Scale} onClick={onShowMode}>
            Decide the procurement mode
          </Button>
        ),
      });
    }
  } else if (status === "suspended") {
    lead = {
      title: `Suspended${activity.suspendedAt ? ` ${formatDateTime(activity.suspendedAt)}` : ""}`,
      text: `${activity.suspendReason ?? "No reason recorded."} Resuming returns the activity to ${STAGES[resumeTarget].label}.`,
    };
  } else if (status === "cancelled") {
    lead = { title: `Cancelled${activity.cancelledAt ? ` ${formatDateTime(activity.cancelledAt)}` : ""}`, text: activity.cancelReason ?? "No reason recorded." };
  } else if (!FRONT_HALF_STAGES.includes(status) && !isExceptional(status) && status !== "closed") {
    lead = { text: "Later stages are recorded in Bidding & Evaluation, Award and Contracts." };
  }

  if (resume) {
    if (resume.permitted) {
      before.push({
        key: "resume",
        button: (
          <Button icon={Play} onClick={() => setResuming(true)}>
            Resume activity
          </Button>
        ),
      });
    } else if (!isOutOfReach(resume)) {
      before.push({ key: "resume", waiting: { label: resume.action.label, reason: resume.reasons.join(" ") } });
    }
  }

  const onward = !isExceptional(status) && status !== "closed" ? links[links.length - 1] : undefined;
  const viewMode = status === "method_pending" && !approve?.permitted && onShowMode;

  return (
    <Card title="Next step">
      <div className="space-y-4">
        {lead ? (
          <div className="text-sm">
            {lead.title ? <p className="font-medium text-slate-900">{lead.title}</p> : null}
            <p className={lead.title ? "mt-0.5 text-slate-600" : "text-slate-600"}>{lead.text}</p>
            {viewMode ? (
              <button type="button" onClick={onShowMode} className="group/link mt-2 inline-flex items-center gap-1 rounded text-sm font-medium text-slate-600 hover:text-slate-900">
                View mode decision
                <ArrowRight className="size-3.5 text-slate-400 transition-transform duration-150 group-hover/link:translate-x-0.5 group-hover/link:text-slate-600" aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}

        <NextStepActions workflow={activityPanelWorkflow} record={activity} before={before} />

        {onward ? (
          <TextLink href={onward.href} arrow>
            Open {sentenceCase(onward.label)}
          </TextLink>
        ) : null}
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
