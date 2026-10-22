import { notFound } from "next/navigation";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { VerifyEmailForm } from "@/features/suppliers/account-forms";

/** Email verification for a new supplier account; the code is sent by the backend. */
export default async function VerifyEmailPage(props: PageProps<"/portal/verify-email">) {
  if (!PROCUREMENT_FROM_API) {
    notFound();
  }

  const query = await props.searchParams;

  return <VerifyEmailForm email={typeof query.email === "string" ? query.email : null} />;
}
