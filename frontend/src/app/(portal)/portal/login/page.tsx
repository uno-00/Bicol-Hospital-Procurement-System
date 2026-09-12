import { SupplierLogin } from "@/components/auth/supplier-login";
import { routes, safeInternalPath } from "@/config/routes";

/** Rendered per request (it reads the query), so the sign-in form is in the server HTML. */
export default async function PortalLoginPage(props: PageProps<"/portal/login">) {
  const query = await props.searchParams;
  const requested = safeInternalPath(typeof query.next === "string" ? query.next : null, routes.portal);
  const next = requested.startsWith("/portal") ? requested : routes.portal;

  return <SupplierLogin next={next} account={typeof query.account === "string" ? query.account : null} />;
}
