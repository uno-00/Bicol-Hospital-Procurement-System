"use client";

import { PLATFORM_FROM_API, toggleModule, usePlatformBackend } from "@/lib/api/admin-platform-sync";
import { useMemo, useState } from "react";
import { History, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { HelpDisclosure } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useToast } from "@/components/ui/toast";
import { HistoryTimeline } from "@/components/workflow/history";
import { formatDateTime } from "@/lib/format";
import { nowIso } from "@/mock/actions";
import { useCollection } from "@/mock/hooks";
import type { ModuleSwitch } from "@/mock/modules/admin/types";
import { actorOf, useSession } from "@/mock/session";
import { adminCrumbs } from "../lib";
import { updateAdminRecord } from "../store";
import { DecisionTag, Switch } from "../ui";

const GROUPS: Array<{ id: ModuleSwitch["group"]; title: string; description: string }> = [
  { id: "core", title: "Core platform", description: "Always on. Sign-in, workflow, documents, audit and notifications underpin every module." },
  { id: "lifecycle", title: "Procurement lifecycle", description: "The modules of the plan-to-contract chain. A module cannot be switched off while an enabled module depends on it." },
  { id: "optional", title: "Optional modules and integrations", description: "Off until BRHMC decides on scope. Integrations that do not exist cannot be switched on." },
];

function blockerFor(target: ModuleSwitch, all: ModuleSwitch[]): string | null {
  if (target.locked) {
    return target.lockedReason ?? "This module cannot be switched.";
  }

  if (target.status === "enabled") {
    const dependents = all.filter((item) => item.status === "enabled" && item.dependsOn.includes(target.code));

    return dependents.length > 0 ? `Needed by ${dependents.map((item) => item.name).join(", ")} — switch ${dependents.length === 1 ? "it" : "those"} off first.` : null;
  }

  const missing = target.dependsOn.map((code) => all.find((item) => item.code === code)).filter((item): item is ModuleSwitch => item !== undefined && item.status !== "enabled");

  return missing.length > 0 ? `Needs ${missing.map((item) => item.name).join(", ")} — switch ${missing.length === 1 ? "it" : "those"} on first.` : null;
}

export function ModulesView() {
  usePlatformBackend();
  const toast = useToast();
  const { user, can } = useSession();
  const switches = useCollection<ModuleSwitch>("moduleSwitches");
  const [pending, setPending] = useState<ModuleSwitch | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  const canToggle = can("admin.module.toggle");
  const enabled = switches.filter((item) => item.status === "enabled").length;
  const byCode = useMemo(() => new Map(switches.map((item) => [item.code, item])), [switches]);
  const historyRecord = switches.find((item) => item.id === historyFor) ?? null;

  if (!user) {
    return null;
  }

  const actor = actorOf(user);

  async function confirmToggle(reason: string): Promise<string | void> {
    if (!pending || !user) return;

    const current = switches.find((item) => item.id === pending.id);

    if (!current) return "The module could not be found.";

    if (PLATFORM_FROM_API) {
      const outcome = await toggleModule(current.code, current.status !== "enabled", reason);

      if (!outcome.ok) return outcome.error;

      toast.success(current.status !== "enabled" ? "Module switched on" : "Module switched off", current.name);
      return;
    }

    const blocker = blockerFor(current, switches);

    if (blocker) return blocker;

    const turningOn = current.status !== "enabled";

    updateAdminRecord<ModuleSwitch>(
      "moduleSwitches",
      current.id,
      { status: turningOn ? "enabled" : "disabled", changedAt: nowIso(), changedByName: user.name, changeReason: reason },
      actor,
      `${turningOn ? "Enabled" : "Disabled"} the ${current.name} module`,
      { historyAction: turningOn ? "Module enabled" : "Module disabled", reason, auditAction: turningOn ? "admin.module.enabled" : "admin.module.disabled" },
    );
    toast.success(turningOn ? "Module switched on" : "Module switched off", current.name);
  }

  const turningOn = pending ? pending.status !== "enabled" : false;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modules"
        description="Which parts of the system are switched on. A disabled module keeps its records for when it returns."
        breadcrumbs={adminCrumbs({ label: "Modules" })}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Switched on" value={enabled} tone="neutral" hint={`of ${switches.length} modules and integrations`} />
        <StatCard label="Switched off" value={switches.length - enabled} tone="neutral" hint="Optional scope and unbuilt integrations" />
        <StatCard label="Locked" value={switches.filter((item) => item.locked).length} tone="neutral" hint="Core services and missing integrations" />
      </div>

      <HelpDisclosure title="How switching works">
        Core platform services are always on, and a module can only be switched off when no enabled module depends on it. A disabled module’s screens and actions are refused on the server. Every
        change needs a reason and is recorded in the module history and the audit trail (FR-PLT-004).
      </HelpDisclosure>

      {GROUPS.map((group) => {
        const items = switches.filter((item) => item.group === group.id);

        return (
          <Card key={group.id} title={group.title} description={group.description} padded={false}>
            <ul className="divide-y divide-slate-100">
              {items.map((item) => {
                const blocker = blockerFor(item, switches);
                const on = item.status === "enabled";

                return (
                  <li key={item.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                        <Badge tone={on ? "success" : "neutral"} dot>
                          {on ? "On" : "Off"}
                        </Badge>
                        <Badge>{item.phase}</Badge>
                        {item.decisionRef ? <DecisionTag code={item.decisionRef} /> : null}
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{item.description}</p>
                      {item.dependsOn.length > 0 ? (
                        <p className="mt-1 text-xs text-slate-500">Depends on: {item.dependsOn.map((code) => byCode.get(code)?.name ?? code).join(", ")}</p>
                      ) : null}
                      <p className="mt-1 text-xs text-slate-500">
                        Last change {formatDateTime(item.changedAt)} by {item.changedByName}
                        {item.changeReason ? ` — “${item.changeReason}”` : ""}
                      </p>
                      {blocker && !item.locked && canToggle ? <p className="mt-1 text-xs text-slate-600">{blocker}</p> : null}
                      {item.locked ? (
                        <p className="mt-1 inline-flex items-start gap-1 text-xs text-slate-500">
                          <Lock className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
                          {item.lockedReason}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button size="xs" variant="ghost" icon={History} onClick={() => setHistoryFor(item.id)}>
                        History
                      </Button>
                      <Switch
                        checked={on}
                        disabled={!canToggle || blocker !== null}
                        label={`${on ? "Switch off" : "Switch on"} ${item.name}`}
                        onChange={() => setPending(item)}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}

      {!canToggle ? <p className="text-xs text-slate-500">You can view module status. Switching modules needs the permission “Enable or disable a module”.</p> : null}

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending ? `${turningOn ? "Switch on" : "Switch off"} ${pending.name}?` : ""}
        confirmLabel={turningOn ? "Switch on" : "Switch off"}
        tone={turningOn ? "primary" : "danger"}
        requireReason
        reasonLabel="Reason for the change"
        message={
          turningOn
            ? "The module’s screens and actions become available to people whose roles allow them."
            : "People will no longer reach this module’s screens or actions — requests are answered “module disabled”. Records already created are kept and reappear when the module is switched on again."
        }
        onConfirm={({ reason }) => confirmToggle(reason)}
      />

      <Drawer open={historyRecord !== null} onClose={() => setHistoryFor(null)} title={historyRecord ? `${historyRecord.name} — history` : ""} description="Every switch change with who made it and why.">
        {historyRecord ? <HistoryTimeline history={historyRecord.history} /> : null}
      </Drawer>
    </div>
  );
}
