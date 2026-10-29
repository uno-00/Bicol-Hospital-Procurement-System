"use client";

import { useParams } from "next/navigation";
import { ArrowLeft, ClipboardCheck, Printer } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { FINAL_PPMP_VIEW_PERMISSIONS } from "@/features/budget/permissions";
import { useBudgetData } from "@/features/budget/use-budget";
import { PpmpPrintForm, type PpmpPrintLine } from "@/features/planning/ppmp-form";
import { sumAmounts } from "@/lib/decimal";
import { canSeeOffice, USERS_BY_ID } from "@/mock/people";
import { useSession } from "@/mock/session";

function FinalPpmpPrintContent() {
  const { id } = useParams<{ id: string }>();
  const { user } = useSession();
  const { funds, finalPpmps } = useBudgetData();
  const ppmp = finalPpmps.find((candidate) => candidate.id === id);

  if (!user) {
    return null;
  }

  if (!ppmp) {
    return (
      <EmptyState
        icon={ClipboardCheck}
        title="Final PPMP not found"
        description="The version may have been removed, or the link is incorrect."
        action={
          <LinkButton href={routes.finalPpmp} variant="secondary" icon={ArrowLeft}>
            Back to Final PPMP
          </LinkButton>
        }
      />
    );
  }

  if (!canSeeOffice(user, ppmp.officeId)) {
    return <AccessDenied title="This Final PPMP is outside your office scope" />;
  }

  const fundTitle = new Map(funds.map((fund) => [fund.id, fund.title]));
  const lines: PpmpPrintLine[] = ppmp.items.map((item, index) => ({
    id: item.id,
    lineNo: index + 1,
    proposalId: "",
    proposalNo: "",
    description: item.description,
    officeId: item.officeId,
    category: item.category,
    // Only used with a linked proposal, which a Final PPMP line does not carry.
    expenseClass: "MOOE",
    quantity: item.quantity,
    unit: item.unit,
    amount: item.amount,
    schedule: item.quarter,
    requiresMyca: false,
    fundSource: fundTitle.get(item.fundId) ?? "",
    modeLabel: item.modeLabel,
  }));
  const preparer = ppmp.preparedById ? USERS_BY_ID.get(ppmp.preparedById) : undefined;

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <PageHeader
          title={`Print ${ppmp.number}`}
          description="The Final PPMP in the GPPB standard PPMP form, ready to print or save as PDF."
          breadcrumbs={[{ label: "Budget" }, { label: "Final PPMP / WFP", href: routes.finalPpmp }, { label: ppmp.number, href: routes.finalPpmpDetail(ppmp.id) }, { label: "Print" }]}
          actions={
            <>
              <LinkButton href={routes.finalPpmpDetail(ppmp.id)} variant="secondary" icon={ArrowLeft}>
                Back to the plan
              </LinkButton>
              <Button icon={Printer} onClick={() => window.print()}>
                Print
              </Button>
            </>
          }
        />
        {ppmp.status !== "approved" ? (
          <Alert tone="info" title="Not yet approved">
            This version has not been approved. Print it for review; the signed copy is printed after approval.
          </Alert>
        ) : null}
        <p className="text-xs text-slate-500">Choose landscape orientation in the print dialog so every column fits.</p>
      </div>

      <style>{`@media print { @page { size: A4 landscape; margin: 12mm; } }`}</style>
      <PpmpPrintForm
        final
        ppmp={{
          scope: "division",
          officeId: ppmp.officeId,
          divisionId: ppmp.officeId,
          fiscalYear: ppmp.fiscalYear,
          version: ppmp.version,
          totalAmount: sumAmounts(ppmp.items.map((item) => item.amount)),
          revisionReason: ppmp.revisionNote,
          lines,
        }}
        proposals={new Map()}
        preparedBy={preparer?.name ?? ppmp.preparedByName}
        preparedPosition={preparer?.title ?? "End-User or Implementing Unit"}
        preparedOn={ppmp.createdAt}
      />
    </div>
  );
}

export default function FinalPpmpPrintPage() {
  return (
    <RequirePermission anyOf={FINAL_PPMP_VIEW_PERMISSIONS}>
      <FinalPpmpPrintContent />
    </RequirePermission>
  );
}
