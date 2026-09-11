import Link from "next/link";
import { AlertOctagon, ArrowRight, Check, CircleDot } from "lucide-react";
import { Alert } from "@/components/ui/feedback";
import { Stepper } from "@/components/ui/data-display";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { LIFECYCLE_PHASES, phaseIndexOf, SPINE_BY_KEY, STAGES, type ActivityStage, type SpineProject } from "@/mock/spine";

/** Where a procurement sits in the RA 12009 lifecycle (docs/diagrams/07). */
export function LifecycleStepper({ stage, interruptedAt }: { stage: ActivityStage; interruptedAt?: ActivityStage }) {
  const exceptional = stage === "failed" || stage === "cancelled" || stage === "suspended";
  const current = stage === "closed" ? LIFECYCLE_PHASES.length : phaseIndexOf(exceptional ? (interruptedAt ?? "receiving") : stage);

  return (
    <div className="space-y-4">
      <Stepper
        steps={LIFECYCLE_PHASES.map((phase) => ({ id: phase.id, label: phase.label }))}
        current={Math.max(0, current)}
        failed={exceptional}
      />
      {exceptional ? (
        <Alert tone="danger" icon={AlertOctagon} title={STAGES[stage].label}>
          {STAGES[stage].description}
        </Alert>
      ) : null}
    </div>
  );
}

const ORDER: ActivityStage[] = LIFECYCLE_PHASES.flatMap((phase) => phase.stages);

function reached(project: SpineProject, stage: ActivityStage): boolean {
  if (project.stage === "closed") {
    return true;
  }

  const target = ORDER.indexOf(stage);
  const currentStage = project.stage === "failed" || project.stage === "cancelled" || project.stage === "suspended" ? "receiving" : project.stage;

  return ORDER.indexOf(currentStage) >= target;
}

interface ChainNode {
  label: string;
  reference?: string;
  href?: string;
  done: boolean;
  current?: boolean;
}

/** The traceability spine for one project: every upstream and downstream record, linked. */
export function TraceabilityChain({ projectKey, className }: { projectKey: string; className?: string }) {
  const project = SPINE_BY_KEY.get(projectKey);

  if (!project) {
    return null;
  }

  const nodes: ChainNode[] = [
    { label: "Project proposal", reference: project.proposalNo, href: routes.proposal(project.proposalId), done: true },
    { label: "Final PPMP item", reference: project.ppmpItemId.toUpperCase(), href: routes.finalPpmp, done: true },
    { label: "Final APP item", reference: project.appItemId.toUpperCase(), href: routes.finalApp, done: true },
    { label: "Purchase request", reference: project.prNo, href: routes.purchaseRequest(project.prId), done: reached(project, "submitted"), current: ["draft_pr", "submitted", "returned"].includes(project.stage) },
    { label: "CAF", reference: project.cafNo, href: project.cafId ? routes.caf(project.cafId) : undefined, done: reached(project, "caf_issued"), current: project.stage === "caf_pending" },
    { label: "Procurement activity", reference: project.activityRef, href: project.activityId ? routes.activity(project.activityId) : undefined, done: reached(project, "posted"), current: ["method_pending", "method_approved", "preparation", "posted", "receiving", "opened", "evaluating", "post_qualifying"].includes(project.stage) },
    { label: "Award / NOA", reference: project.noaNo, href: project.awardId ? routes.award(project.awardId) : undefined, done: reached(project, "noa_issued"), current: ["recommended", "hope_approved"].includes(project.stage) },
    { label: "Contract & NTP", reference: project.contractNo, href: project.contractId ? routes.contract(project.contractId) : undefined, done: reached(project, "ntp_issued"), current: ["noa_issued", "contracted"].includes(project.stage) },
  ];

  return (
    <ol className={cn("flex flex-wrap items-stretch gap-2", className)} aria-label="Traceability chain">
      {nodes.map((node, index) => {
        const body = (
          <span
            className={cn(
              "flex h-full min-w-36 flex-col rounded-lg border px-3 py-2 text-left transition",
              node.current ? "border-brand-400 bg-brand-50" : node.done ? "border-slate-200 bg-white" : "border-dashed border-slate-300 bg-slate-50/60",
              node.href && "hover:border-brand-400 hover:shadow-sm",
            )}
          >
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {node.done && !node.current ? <Check className="size-3.5 text-emerald-600" aria-hidden /> : node.current ? <CircleDot className="size-3.5 text-brand-600" aria-hidden /> : null}
              {node.label}
            </span>
            <span className={cn("mt-0.5 text-sm font-medium", node.reference ? "text-slate-900" : "text-slate-400")}>{node.reference ?? "Not yet"}</span>
          </span>
        );

        return (
          <li key={node.label} className="flex items-center gap-2">
            {node.href && node.reference ? (
              <Link href={node.href} className="h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50">
                {body}
              </Link>
            ) : (
              body
            )}
            {index < nodes.length - 1 ? <ArrowRight className="size-4 shrink-0 text-slate-300" aria-hidden /> : null}
          </li>
        );
      })}
    </ol>
  );
}
