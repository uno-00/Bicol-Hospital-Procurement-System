"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { FullPageLoader } from "@/components/access/guards";
import { resetSampleData } from "@/mock/actions";
import { signOut } from "@/mock/session";
import { supplierSignOut } from "@/mock/supplier-session";

/** Unlisted maintenance URL: restores the original records and signs everyone out. */
export default function ResetPage() {
  const router = useRouter();

  useEffect(() => {
    resetSampleData();
    signOut();
    supplierSignOut();
    router.replace("/");
  }, [router]);

  return <FullPageLoader label="Restoring records…" />;
}
