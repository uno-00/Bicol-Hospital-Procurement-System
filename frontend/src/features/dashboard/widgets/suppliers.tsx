"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, CalendarClock, CircleCheck, UserCheck } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { ExpiryBadge } from "@/components/workflow/documents";
import { routes } from "@/config/routes";
import type { DashboardWidget } from "@/features/dashboard/types";
import { supplierStatusMeta } from "@/features/suppliers/labels";
import { cn } from "@/lib/cn";
import { daysFromToday } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { documentReadiness, EXPIRY_WARNING_DAYS, REVIEW_TARGET_DAYS } from "@/mock/modules/suppliers/rules";
import type { SupplierProfile } from "@/mock/modules/suppliers/types";

function RegistrationsAwaitingReview() {
  const suppliers = useCollection<SupplierProfile>("suppliers");

  const queue = useMemo(
    () =>
      suppliers
        .filter((profile) => profile.status === "pending" || profile.status === "under_review")
        .map((profile) => {
          const readiness = documentReadiness(profile);

          return {
            profile,
            validated: readiness.valid.length + readiness.expiring.length,
            total: readiness.total,
            waiting: Math.max(0, -daysFromToday(profile.resubmittedAt ?? profile.submittedAt)),
          };
        })
        .sort((a, b) => b.waiting - a.waiting),
    [suppliers],
  );
  const returned = suppliers.filter((profile) => profile.status === "returned").length;

  return (
    <Card
      title="Registrations awaiting review"
      description="New and resubmitted supplier registrations."
      icon={UserCheck}
      padded={false}
      actions={
        <Link href={routes.supplierRegistrations} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
          Review queue <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
      footer={
        <p className="text-xs text-slate-500">
          {returned} returned to suppliers for correction · review target {REVIEW_TARGET_DAYS} days (pending validation)
        </p>
      }
    >
      {queue.length === 0 ? (
        <EmptyState icon={CircleCheck} title="No registrations waiting" description="New registrations from the supplier portal will appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {queue.slice(0, 5).map((item) => {
            const meta = supplierStatusMeta(item.profile.status);

            return (
              <li key={item.profile.id}>
                <Link href={routes.supplier(item.profile.id)} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{item.profile.name}</span>
                    <span className="block text-xs text-slate-500">
                      {item.profile.number} · {item.validated}/{item.total} documents validated
                    </span>
                  </span>
                  <StatusBadge label={meta.label} tone={meta.tone} />
                  <span className={cn("text-xs font-medium", item.waiting > REVIEW_TARGET_DAYS ? "text-rose-700" : "text-slate-500")}>
                    {item.waiting === 0 ? "Today" : `${item.waiting}d waiting`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function SupplierDocumentsExpiring() {
  const suppliers = useCollection<SupplierProfile>("suppliers");

  const items = useMemo(
    () =>
      suppliers
        .filter((profile) => profile.status === "approved" || profile.status === "suspended")
        .flatMap((profile) =>
          documentReadiness(profile)
            .items.filter((item) => item.current && item.daysToExpiry !== null && item.daysToExpiry <= EXPIRY_WARNING_DAYS)
            .map((item) => ({ profile, item })),
        )
        .sort((a, b) => (a.item.daysToExpiry ?? 0) - (b.item.daysToExpiry ?? 0)),
    [suppliers],
  );

  return (
    <Card
      title="Supplier documents expiring"
      description={`Expired or expiring within ${EXPIRY_WARNING_DAYS} days (warning period pending validation).`}
      icon={CalendarClock}
      padded={false}
      actions={
        <Link href={routes.suppliers} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
          Registry <ArrowRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {items.length === 0 ? (
        <EmptyState icon={CircleCheck} title="All supplier documents are current" compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.slice(0, 6).map(({ profile, item }) => (
            <li key={`${profile.id}-${item.requirement.code}`}>
              <Link href={`${routes.supplier(profile.id)}?tab=documents`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3 hover:bg-slate-50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{item.requirement.shortLabel}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {profile.tradeName ?? profile.name}
                    {profile.status === "suspended" ? " · suspended" : ""}
                    {item.state === "pending" ? " · renewal awaiting validation" : ""}
                  </span>
                </span>
                <ExpiryBadge expiresAt={item.current?.expiresAt ?? undefined} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Dashboard cards contributed by the suppliers module (owned by that module). */
export const suppliersWidgets: DashboardWidget[] = [
  { id: "suppliers-registrations", title: "Registrations awaiting review", anyPermission: ["supplier.registration.review"], size: "half", order: 60, Component: RegistrationsAwaitingReview },
  { id: "suppliers-expiring-documents", title: "Supplier documents expiring", anyPermission: ["supplier.document.validate"], size: "half", order: 61, Component: SupplierDocumentsExpiring },
];
