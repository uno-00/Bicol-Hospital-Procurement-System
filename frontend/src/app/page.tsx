import { Suspense } from "react";
import { StaffLogin } from "@/components/auth/staff-login";

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <StaffLogin />
    </Suspense>
  );
}
