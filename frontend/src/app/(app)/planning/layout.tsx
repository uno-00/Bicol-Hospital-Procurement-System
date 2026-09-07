import { RequireAuth } from "@/components/require-auth";

export default function PlanningAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <RequireAuth>{children}</RequireAuth>;
}
