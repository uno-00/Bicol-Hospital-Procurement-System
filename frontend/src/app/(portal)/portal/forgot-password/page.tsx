import { notFound } from "next/navigation";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { ForgotPasswordForm } from "@/features/suppliers/account-forms";

export default function ForgotPasswordPage() {
  if (!PROCUREMENT_FROM_API) {
    notFound();
  }

  return <ForgotPasswordForm />;
}
