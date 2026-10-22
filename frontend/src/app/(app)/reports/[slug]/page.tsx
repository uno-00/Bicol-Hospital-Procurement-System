"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, SearchX } from "lucide-react";
import { FullPageLoader, RequirePermission } from "@/components/access/guards";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { ReportWorkspace } from "@/features/reports/report-workspace";
import { ConnectedReportWorkspace } from "@/features/reports/report-workspace-connected";
import { reportDefinition } from "@/mock/modules/reports/definitions";

export default function ReportPage() {
  const { slug } = useParams<{ slug: string }>();
  const definition = reportDefinition(slug);

  if (!definition) {
    return (
      <RequirePermission anyOf={["report.catalog.view"]}>
        <PageHeader title="Report not found" breadcrumbs={[{ label: "Reports", href: routes.reports }, { label: "Not found" }]} />
        <Card>
          <EmptyState
            icon={SearchX}
            title="This report does not exist"
            description="Reports are registered definitions; this address does not match one. Choose a report from the catalogue."
            action={
              <LinkButton href={routes.reports} variant="secondary" icon={ArrowLeft}>
                Back to reports
              </LinkButton>
            }
          />
        </Card>
      </RequirePermission>
    );
  }

  return (
    <RequirePermission anyOf={definition.runPermissions}>
      <Suspense fallback={<FullPageLoader />}>
        {PROCUREMENT_FROM_API ? <ConnectedReportWorkspace key={definition.slug} definition={definition} /> : <ReportWorkspace key={definition.slug} definition={definition} />}
      </Suspense>
    </RequirePermission>
  );
}
