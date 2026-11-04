"use client";

import { usePlatformBackend } from "@/lib/api/admin-platform-sync";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useSession } from "@/mock/session";
import { adminCrumbs } from "../lib";
import { CalendarTab } from "./calendar-tab";
import { ListsTab } from "./lists-tab";
import { NumberingTab } from "./numbering-tab";

/** Reference data: controlled lists, numbering schemes and the working calendar. */
export function ReferenceDataView() {
  usePlatformBackend();
  const searchParams = useSearchParams();
  const { can } = useSession();
  const [chosen, setChosen] = useState<string | null>(null);

  const tabs = [
    ...(can("policy.reference.manage") ? [{ id: "lists", label: "Controlled lists" }] : []),
    ...(can("policy.numbering.manage") ? [{ id: "numbering", label: "Numbering schemes" }] : []),
    ...(can("policy.calendar.manage") ? [{ id: "calendar", label: "Holiday calendar" }] : []),
  ];
  const requested = searchParams.get("tab");
  const tab = chosen ?? tabs.find((item) => item.id === requested)?.id ?? tabs[0]?.id ?? "lists";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reference data"
        description="Controlled lists, numbering schemes and the working calendar. Entries are end-dated, never deleted."
        breadcrumbs={adminCrumbs({ label: "Reference data" })}
      />
      <Tabs tabs={tabs} value={tab} onChange={setChosen} />
      {tab === "lists" && can("policy.reference.manage") ? <ListsTab initialListId={searchParams.get("list")} /> : null}
      {tab === "numbering" && can("policy.numbering.manage") ? <NumberingTab initialSchemeId={searchParams.get("scheme")} /> : null}
      {tab === "calendar" && can("policy.calendar.manage") ? <CalendarTab initialMonth={searchParams.get("month")} /> : null}
    </div>
  );
}
