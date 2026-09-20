import { StaffLogin } from "@/components/auth/staff-login";
import { loginHeroIndexForDate } from "@/config/login-hero";
import { safeInternalPath } from "@/config/routes";

/** Same sign-in as "/", rendered per request so it works without JavaScript. */
export default async function LoginPage(props: PageProps<"/login">) {
  const query = await props.searchParams;
  const heroIndex = loginHeroIndexForDate(new Date().toISOString());

  return <StaffLogin next={safeInternalPath(typeof query.next === "string" ? query.next : null)} heroIndex={heroIndex} />;
}
