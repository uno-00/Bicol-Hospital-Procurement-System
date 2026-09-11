"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Building, Building2, ChevronDown, ChevronRight, Landmark, Network, UserRound, Users } from "lucide-react";
import { Badge, MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar, DescriptionList } from "@/components/ui/data-display";
import { Alert } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { SCOPE_LABELS } from "@/mock/access/roles";
import { useCollection } from "@/mock/hooks";
import { SAMPLE_STRUCTURE_LABEL } from "@/mock/modules/admin/constants";
import type { UserAccount } from "@/mock/modules/admin/types";
import { canSeeOffice, descendantOfficeIds, officeById, officeChain, OFFICES } from "@/mock/people";
import { useSession } from "@/mock/session";
import type { Office, OfficeType, Tone } from "@/mock/types";
import { adminCrumbs } from "../lib";

const TYPE_META: Record<OfficeType, { label: string; tone: Tone }> = {
  agency: { label: "Agency", tone: "brand" },
  office: { label: "Office", tone: "violet" },
  service: { label: "Service (division)", tone: "info" },
  department: { label: "Department", tone: "success" },
  section: { label: "Section", tone: "neutral" },
  unit: { label: "Unit", tone: "neutral" },
  committee: { label: "Committee", tone: "warning" },
};

function childrenOf(id: string): Office[] {
  return OFFICES.filter((office) => office.parentId === id);
}

interface NodeProps {
  office: Office;
  depth: number;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  selectedId: string;
  onSelect: (id: string) => void;
  direct: Map<string, number>;
  total: Map<string, number>;
}

function OfficeNode({ office, depth, expanded, onToggle, selectedId, onSelect, direct, total }: NodeProps) {
  const children = childrenOf(office.id);
  const open = expanded.has(office.id);
  const selected = selectedId === office.id;
  const meta = TYPE_META[office.type];

  return (
    <li>
      <div className={cn("flex items-center gap-2 rounded-lg pr-3", selected ? "bg-brand-50 ring-1 ring-inset ring-brand-200" : "hover:bg-slate-50")} style={{ paddingLeft: `${depth * 20 + 8}px` }}>
        {children.length > 0 ? (
          <button
            type="button"
            onClick={() => onToggle(office.id)}
            className="flex size-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
            aria-label={open ? `Collapse ${office.name}` : `Expand ${office.name}`}
            aria-expanded={open}
          >
            {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </button>
        ) : (
          <span className="size-6 shrink-0" aria-hidden />
        )}
        <button type="button" onClick={() => onSelect(office.id)} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left focus-visible:outline-none">
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate text-sm", selected ? "font-semibold text-brand-900" : "font-medium text-slate-800")}>{office.name}</span>
            <span className="block truncate text-xs text-slate-500">
              {office.code}
              {office.headName ? ` · Head: ${office.headName}` : ""}
            </span>
          </span>
          <Badge tone={meta.tone}>{meta.label}</Badge>
          <span className="w-16 text-right text-xs tabular-nums text-slate-500" title={`${direct.get(office.id) ?? 0} in this office · ${total.get(office.id) ?? 0} including units below`}>
            <Users className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
            {direct.get(office.id) ?? 0}
            {children.length > 0 ? <span className="text-slate-400"> / {total.get(office.id) ?? 0}</span> : null}
          </span>
        </button>
      </div>
      {children.length > 0 && open ? (
        <ul className="mt-0.5 space-y-0.5">
          {children.map((child) => (
            <OfficeNode key={child.id} office={child} depth={depth + 1} expanded={expanded} onToggle={onToggle} selectedId={selectedId} onSelect={onSelect} direct={direct} total={total} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function OfficesView() {
  const { can } = useSession();
  const accounts = useCollection<UserAccount>("userAccounts");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(OFFICES.filter((office) => ["agency", "office", "service"].includes(office.type)).map((office) => office.id)));
  const [selectedId, setSelectedId] = useState("off-medsvc");

  const active = useMemo(() => accounts.filter((account) => account.status !== "disabled"), [accounts]);

  const { direct, total } = useMemo(() => {
    const directCounts = new Map<string, number>();

    for (const account of active) {
      directCounts.set(account.officeId, (directCounts.get(account.officeId) ?? 0) + 1);
    }

    const totalCounts = new Map(OFFICES.map((office) => [office.id, descendantOfficeIds(office.id).reduce((sum, id) => sum + (directCounts.get(id) ?? 0), 0)]));

    return { direct: directCounts, total: totalCounts };
  }, [active]);

  const office = officeById(selectedId) ?? OFFICES[0];
  const chain = officeChain(office.id);
  const people = active.filter((account) => account.officeId === office.id);
  const viewers = active.filter((account) => canSeeOffice(account, office.id));
  const viewersBy = (scope: UserAccount["scope"]) => viewers.filter((account) => account.scope === scope);
  const root = OFFICES.find((item) => item.parentId === null) ?? OFFICES[0];

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Offices"
        description="The office hierarchy used for office scope: who can see and act on which records. Division heads see their division and every unit below it."
        breadcrumbs={adminCrumbs({ label: "Offices" })}
        badges={<MockBadge />}
      />

      <Alert tone="warning" title={SAMPLE_STRUCTURE_LABEL}>
        The final list of divisions, units and reporting lines, and who may see across offices, is still to be confirmed by BRHMC (question C4, decision register item 10). The approved structure is
        loaded as a whole; offices are not edited one by one.
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Offices" value={OFFICES.length} icon={Network} tone="brand" hint="Agency, services, departments, sections, units" />
        <StatCard label="Services (divisions)" value={OFFICES.filter((item) => item.type === "service").length} icon={Landmark} tone="info" hint="Allocations are made per service" />
        <StatCard label="Heads recorded" value={OFFICES.filter((item) => item.headName).length} icon={UserRound} tone="success" hint={`of ${OFFICES.length} offices`} />
        <StatCard label="People with accounts" value={active.length} icon={Users} tone="violet" hint="Excluding disabled accounts" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card
          className="lg:col-span-3"
          title="Office hierarchy"
          description="People in the office / including every unit below it."
          icon={Building2}
          padded={false}
          actions={
            <div className="flex gap-1">
              <Button size="xs" variant="ghost" onClick={() => setExpanded(new Set(OFFICES.map((item) => item.id)))}>
                Expand all
              </Button>
              <Button size="xs" variant="ghost" onClick={() => setExpanded(new Set([root.id]))}>
                Collapse
              </Button>
            </div>
          }
        >
          <ul className="space-y-0.5 p-3" aria-label="Office hierarchy">
            <OfficeNode office={root} depth={0} expanded={expanded} onToggle={toggle} selectedId={office.id} onSelect={setSelectedId} direct={direct} total={total} />
          </ul>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card title={office.name} description={chain.length > 1 ? chain.slice(1).map((item) => item.shortName).join(" › ") : "Top of the hierarchy"} icon={Building}>
            <DescriptionList
              columns={2}
              items={[
                { label: "Code", value: <code className="text-sm">{office.code}</code> },
                { label: "Type", value: <Badge tone={TYPE_META[office.type].tone}>{TYPE_META[office.type].label}</Badge> },
                { label: "Head", value: office.headName ?? "Not recorded" },
                { label: "Units below", value: String(descendantOfficeIds(office.id).length - 1) },
              ]}
            />
            {childrenOf(office.id).length > 0 ? (
              <div className="mt-5">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Reporting units</p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {childrenOf(office.id).map((child) => (
                    <li key={child.id}>
                      <button type="button" onClick={() => setSelectedId(child.id)} className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700 hover:bg-brand-50 hover:text-brand-800">
                        {child.shortName}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>

          <Card title="People in this office" padded={false}>
            {people.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">No active accounts belong directly to this office.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {people.map((account) => {
                  const content = (
                    <>
                      <Avatar name={account.name} size="xs" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-800">{account.name}</span>
                        <span className="block truncate text-xs text-slate-500">{account.position}</span>
                      </span>
                      <span className="text-xs text-slate-500">{SCOPE_LABELS[account.scope]}</span>
                    </>
                  );

                  return (
                    <li key={account.id}>
                      {can("identity.user.view") ? (
                        <Link href={routes.adminUser(account.id)} className="flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50">
                          {content}
                        </Link>
                      ) : (
                        <div className="flex items-center gap-3 px-5 py-2.5">{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="Who can see this office’s records" description="Derived from each person’s office and scope (docs/10 §2).">
            <ul className="space-y-3 text-sm">
              <li>
                <p className="font-medium text-slate-800">Agency-wide ({viewersBy("agency_wide").length})</p>
                <p className="text-xs text-slate-500">Planning, Budget, BAC, Procurement, Legal, Accounting, HoPE, COA and administrators — granted explicitly.</p>
              </li>
              <li>
                <p className="font-medium text-slate-800">Division heads above this office ({viewersBy("own_and_descendants").length})</p>
                <p className="text-xs text-slate-500">{viewersBy("own_and_descendants").map((account) => account.name).join(", ") || "None"}</p>
              </li>
              <li>
                <p className="font-medium text-slate-800">Staff of this office only ({viewersBy("own_office").length})</p>
                <p className="text-xs text-slate-500">{viewersBy("own_office").map((account) => account.name).join(", ") || "None"}</p>
              </li>
              <li>
                <p className="font-medium text-slate-800">Assigned records only ({viewersBy("assigned").length})</p>
                <p className="text-xs text-slate-500">TWG evaluators, inspectors and observers see the records they are assigned to.</p>
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
