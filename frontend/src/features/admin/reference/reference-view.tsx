"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { CalendarDays, Hash, ListTree } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { useSession } from "@/mock/session";
import { adminCrumbs } from "../lib";
import { CalendarTab } from "./calendar-tab";
import { ListsTab } from "./lists-tab";
import { NumberingTab } from "./numbering-tab";

/** Reference data: controlled lists, numbering schemes and the working calendar. */
export function ReferenceDataView() {
  const searchParams = useSearchParams();
  const { can } = useSession();
  const [chosen, setChosen] = useState<string | null>(null);

  const tabs = [
    ...(can("policy.reference.manage") ? [{ id: "lists", label: "Controlled lists", icon: ListTree }] : []),
    ...(can("policy.numbering.manage") ? [{ id: "numbering", label: "Numbering schemes", icon: Hash }] : []),
    ...(can("policy.calendar.manage") ? [{ id: "calendar", label: "Holiday calendar", icon: CalendarDays }] : []),
  ];
  const requested = searchParams.get("tab");
  const tab = chosen ?? tabs.find((item) => item.id === requested)?.id ?? tabs[0]?.id ?? "lists";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reference data"
        description="Controlled lists, business numbering and the working calendar the workflows rely on. Entries are effective-dated and end-dated — never deleted — so older records keep their meaning."
        breadcrumbs={adminCrumbs({ label: "Reference data" })}
      />
      <Tabs tabs={tabs} value={tab} onChange={setChosen} />
      {tab === "lists" && can("policy.reference.manage") ? <ListsTab initialListId={searchParams.get("list")} /> : null}
      {tab === "numbering" && can("policy.numbering.manage") ? <NumberingTab initialSchemeId={searchParams.get("scheme")} /> : null}
      {tab === "calendar" && can("policy.calendar.manage") ? <CalendarTab initialMonth={searchParams.get("month")} /> : null}
    </div>
  );
}
