import type { ReactNode } from "react";
import { RequireSession } from "@/components/access/guards";
import { AppShell } from "@/components/shell/app-shell";

export default function InternalAppLayout({ children }: { children: ReactNode }) {
  return (
    <RequireSession>
      <AppShell>{children}</AppShell>
    </RequireSession>
  );
}
