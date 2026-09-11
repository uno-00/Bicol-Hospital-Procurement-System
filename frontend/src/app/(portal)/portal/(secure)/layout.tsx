import type { ReactNode } from "react";
import { PortalShell, RequireSupplierSession } from "@/components/shell/portal-shell";

export default function SupplierPortalLayout({ children }: { children: ReactNode }) {
  return (
    <RequireSupplierSession>
      <PortalShell>{children}</PortalShell>
    </RequireSupplierSession>
  );
}
