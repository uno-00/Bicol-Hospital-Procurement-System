"use client";

import { useParams } from "next/navigation";
import { ArrowLeft, BookCheck, Printer } from "lucide-react";
import { RequirePermission } from "@/components/access/guards";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { FINAL_APP_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { useBudgetData } from "@/features/budget/use-budget";
import { AppPrintForm, type AppFormRow, type AppFormSigner } from "@/features/planning/app-form";
import { userWithRole } from "@/features/planning/official-forms";
import { sumAmounts } from "@/lib/decimal";
import { scheduleFor } from "@/mock/modules/planning/logic";
import { officeName, USERS_BY_ID } from "@/mock/people";

function signerOf(userId: string | undefined, date?: string): AppFormSigner | undefined {
  const user = userId ? USERS_BY_ID.get(userId) : undefined;

  return user ? { name: user.name, position: user.title, date } : undefined;
}

function FinalAppPrintContent() {
  const { id } = useParams<{ id: string }>();
  const { funds, finalApps } = useBudgetData();
  const app = finalApps.find((candidate) => candidate.id === id);

  if (!app) {
    return (
      <EmptyState
        icon={BookCheck}
        title="Final APP version not found"
        description="The version may have been removed, or the link is incorrect."
        action={
          <LinkButton href={routes.finalApp} variant="secondary" icon={ArrowLeft}>
            Back to Final APP
          </LinkButton>
        }
      />
    );
  }

  const fundTitle = new Map(funds.map((fund) => [fund.id, fund.title]));
  const rows: AppFormRow[] = app.items.map((item) => {
    const schedule = scheduleFor(app.fiscalYear, item.quarter);

    return {
      key: item.id,
      title: item.description,
      endUser: officeName(item.officeId),
      description: item.category,
      mode: item.modeLabel,
      start: schedule.posting,
      end: schedule.signing,
      fundSource: fundTitle.get(item.fundId) ?? "",
      budget: item.abc,
      remarks: `${officeName(item.divisionId, true)} Final PPMP`,
    };
  });
  const total = sumAmounts(rows.map((row) => row.budget));
  const chair = userWithRole("bac_chair");
  const hope = userWithRole("hope");

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title={`Print ${app.number} · v${app.version}`}
          description="The Final APP in the GPPB standard APP form, ready to print or save as PDF."
          breadcrumbs={[{ label: "Budget" }, { label: "Final APP", href: routes.finalApp }, { label: app.number, href: routes.finalAppDetail(app.id) }, { label: "Print" }]}
          actions={
            <>
              <LinkButton href={routes.finalAppDetail(app.id)} variant="secondary" icon={ArrowLeft}>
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
        <p className="text-xs text-slate-500">Columns 5, 6 and 11 (Early Procurement Activity, criteria for bid evaluation, strategy) are not recorded in BPMS yet and print blank. Choose landscape orientation in the print dialog.</p>
      </div>

      <style>{`@media print { @page { size: A4 landscape; margin: 12mm; } }`}</style>
      <AppPrintForm
        fiscalYear={app.fiscalYear}
        kind="final"
        version={app.version}
        rows={rows}
        total={total}
        preparedBy={signerOf(app.preparedById, app.createdAt)}
        recommendedBy={chair ? { name: chair.name, position: chair.title } : undefined}
        approvedBy={signerOf(app.approvedById, app.approvedAt) ?? (hope ? { name: hope.name, position: hope.title } : undefined)}
      />
    </div>
  );
}

export default function FinalAppPrintPage() {
  return (
    <RequirePermission anyOf={FINAL_APP_VIEW_PERMISSIONS}>
      <FinalAppPrintContent />
    </RequirePermission>
  );
}
