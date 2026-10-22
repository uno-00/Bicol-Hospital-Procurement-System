import { notFound } from "next/navigation";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { ResetPasswordForm } from "@/features/suppliers/account-forms";

export default function ResetPasswordPage() {
  if (!PROCUREMENT_FROM_API) {
    notFound();
  }

  return <ResetPasswordForm />;
}
