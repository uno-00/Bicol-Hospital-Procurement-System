import { Suspense } from "react";
import { StaffLogin } from "@/components/auth/staff-login";

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <StaffLogin />
    </Suspense>
  );
}
