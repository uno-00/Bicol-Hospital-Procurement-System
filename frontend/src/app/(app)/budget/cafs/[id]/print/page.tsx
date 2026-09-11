"use client";

import { useParams } from "next/navigation";
import { ArrowLeft, BadgeCheck, Printer } from "lucide-react";
import { AccessDenied, RequirePermission } from "@/components/access/guards";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { routes } from "@/config/routes";
import { CafCertificate } from "@/features/budget/caf-certificate";
import { CAF_PRINT_PERMISSIONS } from "@/features/budget/permissions";
import { useBudgetData } from "@/features/budget/use-budget";
import { findAppItem } from "@/mock/modules/budget/selectors";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";

function CafPrint() {
  const { id } = useParams<{ id: string }>();
  const { user } = useSession();
  const { funds, finalApps, cafs } = useBudgetData();
  const caf = cafs.find((candidate) => candidate.id === id);

  if (!user) {
    return null;
  }

  if (!caf) {
    return (
      <EmptyState
        icon={BadgeCheck}
        title="CAF not found"
        description="The certificate may have been removed, or the link is incorrect."
        action={
          <LinkButton href={routes.cafs} variant="secondary" icon={ArrowLeft}>
            Back to CAFs
          </LinkButton>
        }
      />
    );
  }

  if (!canSeeOffice(user, caf.officeId)) {
    return <AccessDenied title="This CAF is outside your office scope" />;
  }

  const printable = caf.number !== null && caf.status !== "prepared";
  const fund = funds.find((candidate) => candidate.id === caf.fundId);
  const appLine = findAppItem(finalApps, caf.appItemId);
  const replacement = cafs.find((candidate) => candidate.id === caf.supersededById);

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title={caf.number ? `Certificate ${caf.number}` : "Certificate"}
          description="Printable Certificate of Availability of Funds for signature."
          breadcrumbs={[{ label: "Dashboard", href: routes.dashboard }, { label: "Budget" }, { label: "CAF", href: routes.cafs }, { label: caf.number ?? caf.prNo, href: routes.caf(caf.id) }, { label: "Print" }]}
          actions={
            <>
              <LinkButton href={routes.caf(caf.id)} variant="secondary" icon={ArrowLeft}>
                Back to CAF
              </LinkButton>
              {printable ? (
                <Button icon={Printer} onClick={() => window.print()}>
                  Print
                </Button>
              ) : null}
            </>
          }
        />
      </div>

      {printable ? (
        <CafCertificate caf={caf} fund={fund} appItemRef={appLine ? appLine.item.id.toUpperCase() : caf.appItemId?.toUpperCase()} replacementNo={replacement?.number ?? undefined} />
      ) : (
        <Card>
          <EmptyState
            icon={BadgeCheck}
            title="Not yet issued"
            description="The certificate can be printed once the CAF is issued, numbered and its amount locked."
            action={
              <LinkButton href={routes.caf(caf.id)} variant="secondary" icon={ArrowLeft}>
                Back to CAF
              </LinkButton>
            }
          />
        </Card>
      )}
    </div>
  );
}

export default function CafPrintPage() {
  return (
    <RequirePermission anyOf={CAF_PRINT_PERMISSIONS}>
      <CafPrint />
    </RequirePermission>
  );
}
