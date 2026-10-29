"use client";

import { useParams } from "next/navigation";
import { ArrowLeft, BookOpenCheck, Printer } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { AppPrintForm, type AppFormRow } from "@/features/planning/app-form";
import { userWithRole } from "@/features/planning/official-forms";
import { APP_VIEW } from "@/features/planning/permissions";
import { NotFoundCard } from "@/features/planning/ui";
import { richTextToPlain } from "@/components/ui/rich-text";
import { useCollection, useRecord } from "@/mock/hooks";
import { appLabel, fundLabel } from "@/mock/modules/planning/logic";
import type { IndicativeApp, Proposal } from "@/mock/modules/planning/types";
import { officeName, USERS } from "@/mock/people";

function IndicativeAppPrintContent() {
  const params = useParams<{ id: string }>();
  const app = useRecord<IndicativeApp>("indicativeApps", params.id);
  const proposals = useCollection<Proposal>("proposals");

  if (!app) {
    return <NotFoundCard title="Indicative APP not found" description="There is no Indicative APP version with this reference." href={routes.indicativeApp} label="Back to Indicative APP" icon={BookOpenCheck} />;
  }

  const byId = new Map(proposals.map((proposal) => [proposal.id, proposal]));
  const rows: AppFormRow[] = [...app.items]
    .sort((a, b) => a.itemNo - b.itemNo)
    .map((item) => {
      const proposal = byId.get(item.proposalId);

      return {
        key: item.id,
        title: item.title,
        endUser: officeName(item.officeId),
        description: proposal ? richTextToPlain(proposal.objective) : item.category,
        mode: item.modeLabel,
        start: item.schedule.posting,
        end: item.schedule.signing,
        fundSource: fundLabel(item.fundSource, app.fiscalYear),
        budget: item.abc,
        strategy: item.requiresMyca ? "Multi-year contracting" : undefined,
        remarks: [item.proposalNo, item.rank ? `Rank ${item.rank}` : null].filter(Boolean).join(" · "),
      };
    });
  const chair = userWithRole("bac_chair");
  const hope = userWithRole("hope");
  const preparer = app.generatedByName ?? app.createdByName;

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title={`Print ${appLabel(app)}`}
          description="The Indicative APP in the GPPB standard APP form, ready to print or save as PDF."
          breadcrumbs={[{ label: "Planning" }, { label: "Indicative APP", href: routes.indicativeApp }, { label: appLabel(app), href: routes.indicativeAppDetail(app.id) }, { label: "Print" }]}
          actions={
            <>
              <LinkButton href={routes.indicativeAppDetail(app.id)} variant="secondary" icon={ArrowLeft}>
                Back to the APP
              </LinkButton>
              <Button icon={Printer} onClick={() => window.print()}>
                Print
              </Button>
            </>
          }
        />
        {app.status !== "approved" && app.status !== "locked" ? (
          <Alert tone="info" title="Not yet approved">
            This version has not been approved by the HoPE. Print it for review; the signed copy is printed after approval.
          </Alert>
        ) : null}
        <p className="text-xs text-slate-500">Columns 5 and 6 (Early Procurement Activity, criteria for bid evaluation) are not recorded in BPMS yet and print blank. Choose landscape orientation in the print dialog.</p>
      </div>

      <style>{`@media print { @page { size: A4 landscape; margin: 12mm; } }`}</style>
      <AppPrintForm
        fiscalYear={app.fiscalYear}
        kind="indicative"
        version={app.version}
        rows={rows}
        total={app.totalAbc}
        preparedBy={{ name: preparer, position: USERS.find((candidate) => candidate.name === preparer)?.title, date: app.generatedAt ?? app.createdAt }}
        recommendedBy={chair ? { name: chair.name, position: chair.title } : undefined}
        approvedBy={app.approvedByName ? { name: app.approvedByName, position: hope?.name === app.approvedByName ? hope.title : undefined, date: app.approvedAt } : hope ? { name: hope.name, position: hope.title } : undefined}
      />
    </div>
  );
}

export default function IndicativeAppPrintPage() {
  return (
    <RequirePermission anyOf={APP_VIEW}>
      <IndicativeAppPrintContent />
    </RequirePermission>
  );
}
