"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { ShieldX } from "lucide-react";
import { FullPageLoader } from "@/components/access/guards";
import { buttonClasses } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { permissionLabel } from "@/mock/access/permission-catalog";
import { useCollection } from "@/mock/hooks";
import { portalBaseStatus } from "@/mock/modules/suppliers/rules";
import type { SupplierProfile, SupplierStatus } from "@/mock/modules/suppliers/types";
import { portalPermissionsFor, useSupplierSession, type SupplierSessionUser } from "@/mock/supplier-session";
import type { ActorContext } from "@/mock/workflow";
import { supplierStatusMeta } from "./labels";

/**
 * Supplier-portal context (separate from the staff session, docs/07 §4.2).
 * Capabilities follow the company's live standing in the supplier registry,
 * using the same rules as src/mock/supplier-session.ts.
 */

export interface PortalActor extends ActorContext {
  roleName: string;
}

export interface PortalContext {
  status: "loading" | "signed_out" | "signed_in";
  account: SupplierSessionUser | null;
  profile: SupplierProfile | undefined;
  supplierId: string;
  standing: SupplierStatus;
  permissions: string[];
  can: (permission: string) => boolean;
  actor: PortalActor | null;
}

export function usePortal(): PortalContext {
  const session = useSupplierSession();
  const suppliers = useCollection<SupplierProfile>("suppliers");
  const account = session.account;
  const supplierId = account?.supplierId ?? "";
  const profile = useMemo(() => suppliers.find((supplier) => supplier.id === supplierId), [suppliers, supplierId]);

  return useMemo(() => {
    const standing: SupplierStatus = profile?.status ?? account?.supplier.status ?? "pending";
    const permissions = account ? portalPermissionsFor(portalBaseStatus(standing)) : [];
    const granted = new Set(permissions);
    const actor: PortalActor | null = account
      ? {
          id: account.id,
          name: account.name,
          officeId: "",
          scope: "own_office",
          permissions,
          isPlatformAdmin: false,
          roleName: `Supplier representative · ${account.supplier.tradeName ?? account.supplier.name}`,
        }
      : null;

    return { status: session.status, account, profile, supplierId, standing, permissions, can: (permission: string) => granted.has(permission), actor };
  }, [session.status, account, profile, supplierId]);
}

function PortalAccessDenied({ required, standing }: { required: string[]; standing: SupplierStatus }) {
  const meta = supplierStatusMeta(standing);

  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <ShieldX className="size-7" aria-hidden />
      </span>
      <h1 className="mt-4 text-xl font-semibold text-slate-900">Not available for your account right now</h1>
      <p className="mt-2 text-sm text-slate-600">
        Your registration status is <span className="font-medium text-slate-800">{meta.label.toLowerCase()}</span>. This part of the portal opens when your company is approved and in good standing.
      </p>
      <div className="mx-auto mt-5 max-w-md rounded-xl border border-slate-200 bg-white p-4 text-left">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Requires</p>
        <ul className="mt-2 space-y-1 text-sm text-slate-700">
          {required.map((code) => (
            <li key={code}>{permissionLabel(code)}</li>
          ))}
        </ul>
      </div>
      <Link href={routes.portal} className={buttonClasses("secondary", "md", "mt-6")}>
        Back to the portal dashboard
      </Link>
    </div>
  );
}

/** Portal pages: shows a friendly explanation when the account's standing does not allow the page. */
export function RequirePortalPermission({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const portal = usePortal();

  if (portal.status !== "signed_in") {
    return <FullPageLoader />;
  }

  if (!anyOf.some((permission) => portal.can(permission))) {
    return <PortalAccessDenied required={anyOf} standing={portal.standing} />;
  }

  return <>{children}</>;
}
