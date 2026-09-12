import { StaffLogin } from "@/components/auth/staff-login";
import { safeInternalPath } from "@/config/routes";

/**
 * Rendered per request (it reads the query), so the sign-in form — including the
 * account dropdown's no-JavaScript fallback — is in the server HTML.
 */
export default async function HomePage(props: PageProps<"/">) {
  const query = await props.searchParams;

  return <StaffLogin next={safeInternalPath(typeof query.next === "string" ? query.next : null)} />;
}
