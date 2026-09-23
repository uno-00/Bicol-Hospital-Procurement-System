"use client";

import { useParams } from "next/navigation";
import { ArrowLeft, ClipboardList, Printer } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { PPMP_VIEW } from "@/features/planning/permissions";
import { PpmpPrintForm } from "@/features/planning/ppmp-form";
import { NotFoundCard } from "@/features/planning/ui";
import { useCollection, useRecord } from "@/mock/hooks";
import { ppmpLabel } from "@/mock/modules/planning/logic";
import type { IndicativePpmp, Proposal } from "@/mock/modules/planning/types";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";

function PpmpPrintContent() {
  const params = useParams<{ id: string }>();
  const { user } = useSession();
  const ppmp = useRecord<IndicativePpmp>("indicativePpmps", params.id);
  const proposals = useCollection<Proposal>("proposals");

  if (!user) {
    return null;
  }

  if (!ppmp) {
    return <NotFoundCard title="Indicative PPMP not found" description="There is no Indicative PPMP version with this reference." href={routes.indicativePpmp} label="Back to Indicative PPMP" icon={ClipboardList} />;
  }

  if (!canSeeOffice(user, ppmp.officeId)) {
    return <AccessDenied title="This Indicative PPMP is outside your office scope" />;
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title={`Print ${ppmpLabel(ppmp)}`}
          description="The Indicative PPMP in the official PPMP form, ready to print or save as PDF."
          breadcrumbs={[{ label: "Planning" }, { label: "Indicative PPMP", href: routes.indicativePpmp }, { label: ppmpLabel(ppmp), href: routes.indicativePpmpDetail(ppmp.id) }, { label: "Print" }]}
          actions={
            <>
              <LinkButton href={routes.indicativePpmpDetail(ppmp.id)} variant="secondary" icon={ArrowLeft}>
                Back to the plan
              </LinkButton>
              <Button icon={Printer} onClick={() => window.print()}>
                Print
              </Button>
            </>
          }
        />
        {ppmp.status === "draft" ? (
          <Alert tone="info" title="Draft version">
            This version is still a draft. Consolidate the plan before the printed copy is submitted.
          </Alert>
        ) : null}
        <p className="text-xs text-slate-500">Choose landscape orientation in the print dialog so every column fits.</p>
      </div>

      <style>{`@media print { @page { size: A4 landscape; margin: 12mm; } }`}</style>
      <PpmpPrintForm
        ppmp={ppmp}
        proposals={new Map(proposals.map((proposal) => [proposal.id, proposal]))}
        preparedBy={ppmp.createdByName}
        preparedPosition={ppmp.createdByName === user.name ? user.title : "Proponent / Planning Unit"}
        preparedOn={ppmp.consolidatedAt ?? ppmp.createdAt}
      />
    </div>
  );
}

export default function IndicativePpmpPrintPage() {
  return (
    <RequirePermission anyOf={PPMP_VIEW}>
      <PpmpPrintContent />
    </RequirePermission>
  );
}
