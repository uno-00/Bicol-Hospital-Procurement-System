import Link from "next/link";
import { AlertOctagon, ChevronRight } from "lucide-react";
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

function chainFor(project: SpineProject): ChainNode[] {
  return [
    { label: "Project proposal", reference: project.proposalNo, href: routes.proposal(project.proposalId), done: true },
    { label: "Final PPMP item", reference: project.ppmpItemId.toUpperCase(), href: routes.finalPpmp, done: true },
    { label: "Final APP item", reference: project.appItemId.toUpperCase(), href: routes.finalApp, done: true },
    { label: "Purchase request", reference: project.prNo, href: routes.purchaseRequest(project.prId), done: reached(project, "submitted"), current: ["draft_pr", "submitted", "returned"].includes(project.stage) },
    { label: "CAF", reference: project.cafNo, href: project.cafId ? routes.caf(project.cafId) : undefined, done: reached(project, "caf_issued"), current: project.stage === "caf_pending" },
    { label: "Procurement activity", reference: project.activityRef, href: project.activityId ? routes.activity(project.activityId) : undefined, done: reached(project, "posted"), current: ["method_pending", "method_approved", "preparation", "posted", "receiving", "opened", "evaluating", "post_qualifying"].includes(project.stage) },
    { label: "Award / NOA", reference: project.noaNo, href: project.awardId ? routes.award(project.awardId) : undefined, done: reached(project, "noa_issued"), current: ["recommended", "hope_approved"].includes(project.stage) },
    { label: "Contract & NTP", reference: project.contractNo, href: project.contractId ? routes.contract(project.contractId) : undefined, done: reached(project, "ntp_issued"), current: ["noa_issued", "contracted"].includes(project.stage) },
  ];
}

function NodeReference({ node }: { node: ChainNode }) {
  if (!node.reference) {
    return <span className="text-slate-400">Not yet</span>;
  }

  const tone = node.current ? "font-medium text-brand-700" : "font-medium text-slate-900";

  return node.href ? (
    <Link href={node.href} className={cn("rounded tabular-nums underline-offset-4 hover:underline", tone)}>
      {node.reference}
    </Link>
  ) : (
    <span className={cn("tabular-nums", tone)}>{node.reference}</span>
  );
}

/**
 * The traceability spine for one project: every upstream and downstream record, linked.
 * "inline" is a compact breadcrumb-like row; "list" is a label/reference list for a side card.
 */
export function TraceabilityChain({ projectKey, className, variant = "inline" }: { projectKey: string; className?: string; variant?: "inline" | "list" }) {
  const project = SPINE_BY_KEY.get(projectKey);

  if (!project) {
    return null;
  }

  const nodes = chainFor(project);

  if (variant === "list") {
    return (
      <ul className={cn("divide-y divide-slate-100 text-sm", className)} aria-label="Linked records">
        {nodes.map((node) => (
          <li key={node.label} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
            <span className="text-slate-500">{node.label}</span>
            <NodeReference node={node} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ol className={cn("flex flex-wrap items-center gap-x-1.5 gap-y-2 text-sm", className)} aria-label="Traceability chain">
      {nodes.map((node, index) => (
        <li key={node.label} className="flex items-center gap-1.5">
          <span className="text-slate-500">{node.label}</span>
          <NodeReference node={node} />
          {index < nodes.length - 1 ? <ChevronRight className="size-3.5 shrink-0 text-slate-300" aria-hidden /> : null}
        </li>
      ))}
    </ol>
  );
}
