"use client";

import { useMemo, useState } from "react";
import { Archive, FilePlus2, FileText, ScrollText } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DescriptionList } from "@/components/ui/data-display";
import { TH_CLASS, THEAD_CLASS } from "@/components/ui/data-table";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Drawer } from "@/components/ui/modal";
import { Segmented, Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { HistoryTimeline } from "@/components/workflow/history";
import { WorkflowActions, WorkflowStatusBadge } from "@/components/workflow/workflow-actions";
import { activatePolicyDraft, PLATFORM_FROM_API } from "@/lib/api/admin-platform-sync";
import { runTransition } from "@/mock/actions";
import { formatDate, formatDateTime } from "@/lib/format";
import { newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { useCollection, useRecord } from "@/mock/hooks";
import { SAMPLE_VALUE_LABEL } from "@/mock/modules/admin/constants";
import type { Policy, PolicyDraft, PolicyRule, PolicyValidation, PolicyVersion } from "@/mock/modules/admin/types";
import { policyDraftWorkflow } from "@/mock/modules/admin/workflows";
import { officeName } from "@/mock/people";
import { actorOf, useSession } from "@/mock/session";
import type { HistoryEntry } from "@/mock/types";
import { formatRuleValue, scheduledVersion, VERSION_STATUS_META, versionInForce } from "../lib";
import { updateAdminRecord } from "../store";
import { DecisionNote, DecisionTag, LegalSource, SampleValueMark, ValidationBadge } from "../ui";
import { DraftDetailsEditor, DraftRulesEditor } from "./draft-editor";
import { NewDraftModal } from "./new-draft-modal";
import { effectiveRange, ruleChanges, versionsAfterActivation } from "./policy-helpers";

function RulesTable({ rules, validation }: { rules: PolicyRule[]; validation: PolicyValidation }) {
  if (rules.length === 0) {
    return <EmptyState icon={FileText} title="No rules in this version" compact />;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 scroll-thin">
      <table className="min-w-full divide-y divide-slate-100 text-sm">
        <thead className={THEAD_CLASS}>
          <tr>
            <th scope="col" className={TH_CLASS}>
              Rule
            </th>
            <th scope="col" className={TH_CLASS}>
              Value
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rules.map((rule) => (
            <tr key={rule.parameter} className="align-top">
              <td className="px-4 py-2.5">
                <p className="text-slate-800">{rule.label}</p>
                <code className="text-xs text-slate-500">{rule.parameter}</code>
                {rule.applicability ? <p className="text-xs text-slate-500">Applies to: {rule.applicability}</p> : null}
              </td>
              <td className="px-4 py-2.5">
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span className={rule.value.trim() === "" ? "italic text-red-700" : "font-medium text-slate-900"}>{rule.value.trim() === "" ? "Not defined" : formatRuleValue(rule)}</span>
                  {validation === "mock" && rule.value.trim() !== "" ? <SampleValueMark /> : null}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function VersionCard({ version, previous }: { version: PolicyVersion; previous?: PolicyVersion }) {
  const meta = VERSION_STATUS_META[version.status];
  const changes = previous ? ruleChanges(previous.rules, version.rules) : [];

  return (
    <li className="rounded-lg border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">Version {version.version}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <ValidationBadge validation={version.validation} />
          <StatusBadge label={meta.label} tone={meta.tone} />
        </div>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {effectiveRange(version)} · activated by {version.activatedByName}, {formatDateTime(version.activatedAt)}
      </p>
      <p className="mt-2 text-sm text-slate-700">{version.changeNote}</p>
      <p className="mt-2 text-xs text-slate-600">
        Legal source: <LegalSource text={version.legalSource} validation={version.validation} />
        {version.sectionReference ? <span className="text-slate-500"> · {version.sectionReference}</span> : null}
      </p>
      {version.validationEvidence ? <p className="mt-1 text-xs text-slate-500">Validation evidence: {version.validationEvidence}</p> : null}
      {changes.length > 0 ? (
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
          {changes.map((change) => (
            <li key={change}>{change}</li>
          ))}
        </ul>
      ) : previous ? (
        <p className="mt-2 text-xs text-slate-500">Rule values unchanged from version {previous.version}.</p>
      ) : null}
    </li>
  );
}

function PolicyBody({ policy }: { policy: Policy }) {
  const toast = useToast();
  const { user, can } = useSession();
  const drafts = useCollection<PolicyDraft>("policyDrafts");
  const [tab, setTab] = useState("rules");
  const [rulesView, setRulesView] = useState("in_force");
  const [newDraftOpen, setNewDraftOpen] = useState(false);

  const policyDrafts = useMemo(() => drafts.filter((draft) => draft.policyId === policy.id), [drafts, policy.id]);
  const openDraft = policyDrafts.find((draft) => draft.status === "draft");
  const discarded = policyDrafts.filter((draft) => draft.status === "discarded");

  const timeline = useMemo<HistoryEntry[]>(
    () =>
      [...policy.history, ...policyDrafts.flatMap((draft) => draft.history.map((entry) => ({ ...entry, id: `${draft.id}-${entry.id}`, action: `${entry.action} — version ${draft.version}` })))].sort(
        (a, b) => a.at.localeCompare(b.at),
      ),
    [policy.history, policyDrafts],
  );

  if (!user) {
    return null;
  }

  const actor = actorOf(user);
  const inForce = versionInForce(policy);
  const scheduled = scheduledVersion(policy);
  const shownVersion = rulesView === "draft" && openDraft ? null : rulesView === "scheduled" && scheduled ? scheduled : inForce;
  const versions = [...policy.versions].sort((a, b) => b.version - a.version);
  const canPrepare = can("policy.policy.manage") && policy.status === "in_force" && !openDraft;

  function activated(draft: PolicyDraft) {
    if (!user) return;

    const created: PolicyVersion = {
      id: newId("polv"),
      version: draft.version,
      status: draft.effectiveFrom > DEMO_TODAY ? "scheduled" : "active",
      legalSource: draft.legalSource,
      sectionReference: draft.sectionReference,
      validation: draft.validation,
      validationEvidence: draft.validationEvidence,
      effectiveFrom: draft.effectiveFrom,
      effectiveTo: null,
      activatedById: user.id,
      activatedByName: user.name,
      activatedAt: nowIso(),
      changeNote: draft.changeNote,
      rules: draft.rules,
      draftId: draft.id,
    };
    const future = created.status === "scheduled";
    const previous = inForce ? `version ${inForce.version}` : "the previous version";

    updateAdminRecord<Policy>(
      "policies",
      policy.id,
      (current) => ({ status: "in_force", versions: versionsAfterActivation(current.versions, created) }),
      actor,
      `Activated ${policy.code} v${draft.version}${future ? ` — takes effect ${formatDate(draft.effectiveFrom)}; ${previous} applies until then` : `; ${previous} superseded`}`,
      {
        historyAction: future ? `Version ${draft.version} activated — takes effect ${formatDate(draft.effectiveFrom)}` : `Version ${draft.version} activated — ${previous} superseded`,
        auditAction: "policy.version.activated",
      },
    );

    if (future) {
      toast.info(`Version ${draft.version} is scheduled`, `It takes effect on ${formatDate(draft.effectiveFrom)}. ${inForce ? `Version ${inForce.version}` : "The current version"} stays in force until then.`);
    }

    setRulesView(future ? "scheduled" : "in_force");
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">{policy.code}</code>
          <StatusBadge label={policy.status === "in_force" ? "In force" : "Retired"} tone={policy.status === "in_force" ? "success" : "neutral"} />
          {inForce ? <ValidationBadge validation={inForce.validation} /> : null}
          <DecisionTag code={policy.openDecision} />
        </div>
        <p className="text-sm text-slate-600">{policy.description}</p>
        <DecisionNote code={policy.openDecision} />
      </div>

      {policy.status === "retired" ? (
        <Alert tone="neutral" icon={Archive} title={`Retired ${formatDate(policy.retiredAt)}`}>
          {policy.retiredReason}
        </Alert>
      ) : null}

      <DescriptionList
        columns={2}
        items={[
          { label: "Version in force", value: inForce ? `Version ${inForce.version} — ${effectiveRange(inForce)}` : "None" },
          { label: "Owner office", value: officeName(policy.ownerOfficeId) },
          { label: "Legal source", value: inForce ? <LegalSource text={inForce.legalSource} validation={inForce.validation} /> : "—", span: 2 },
          { label: "Section reference", value: inForce?.sectionReference ?? "—" },
          { label: "Scheduled change", value: scheduled ? `Version ${scheduled.version} from ${formatDate(scheduled.effectiveFrom)}` : "None" },
          { label: "Used by", value: policy.usedBy.join(" · "), span: 2 },
        ]}
      />

      {inForce?.validation === "mock" ? (
        <p className="flex items-center gap-2 text-xs text-slate-500">
          <SampleValueMark /> {SAMPLE_VALUE_LABEL}. Replacing a value means a new version, never an edit.
        </p>
      ) : null}

      {openDraft ? (
        <section className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-slate-900">Draft version {openDraft.version} — not in force</p>
              <p className="text-xs text-slate-500">
                Prepared by {openDraft.preparedByName}, {formatDateTime(openDraft.createdAt)} · effective from {formatDate(openDraft.effectiveFrom)} once activated
              </p>
            </div>
            <WorkflowStatusBadge workflow={policyDraftWorkflow} status={openDraft.status} />
          </div>
          <p className="text-sm text-slate-700">{openDraft.changeNote}</p>
          <p className="text-xs text-slate-600">
            Legal source: <LegalSource text={openDraft.legalSource} validation={openDraft.validation} /> · <ValidationBadge validation={openDraft.validation} />
          </p>
          {inForce ? (
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600">
              {ruleChanges(inForce.rules, openDraft.rules).map((change) => (
                <li key={change}>{change}</li>
              ))}
              {ruleChanges(inForce.rules, openDraft.rules).length === 0 ? <li>No rule values differ from version {inForce.version} yet.</li> : null}
            </ul>
          ) : null}
          <WorkflowActions
            workflow={policyDraftWorkflow}
            record={openDraft}
            onDone={(toStatus) => (toStatus === "activated" ? activated(openDraft) : setRulesView("in_force"))}
            runAction={
              PLATFORM_FROM_API
                ? async (actionCode, reason) => {
                    // Activation goes to the server; the draft itself lives on this screen until then.
                    if (actionCode === "activate") {
                      const outcome = await activatePolicyDraft(policy.code, { legalSource: openDraft.legalSource, sectionReference: openDraft.sectionReference, effectiveFrom: openDraft.effectiveFrom, rules: openDraft.rules });

                      if (!outcome.ok) return outcome.error;
                    }

                    const local = runTransition(policyDraftWorkflow, openDraft.id, actionCode, actor, reason);

                    if (!local.ok) return local.reasons.join(" ");
                  }
                : undefined
            }
          />
        </section>
      ) : canPrepare ? (
        <Button variant="secondary" icon={FilePlus2} onClick={() => setNewDraftOpen(true)}>
          New draft version
        </Button>
      ) : null}

      <Tabs
        tabs={[
          { id: "rules", label: "Rules", count: (inForce ?? versions[0])?.rules.length },
          { id: "versions", label: "Version history", count: policy.versions.length + discarded.length },
          ...(openDraft && (can("policy.rule.manage") || can("policy.policy.manage")) ? [{ id: "edit", label: `Edit draft v${openDraft.version}` }] : []),
          { id: "history", label: "History", count: timeline.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "rules" ? (
        <div className="space-y-3">
          {openDraft || scheduled ? (
            <Segmented
              options={[
                ...(inForce ? [{ id: "in_force", label: `In force (v${inForce.version})` }] : []),
                ...(scheduled ? [{ id: "scheduled", label: `Scheduled (v${scheduled.version})` }] : []),
                ...(openDraft ? [{ id: "draft", label: `Draft (v${openDraft.version})` }] : []),
              ]}
              value={rulesView}
              onChange={setRulesView}
            />
          ) : null}
          {rulesView === "draft" && openDraft ? (
            <RulesTable rules={openDraft.rules} validation={openDraft.validation} />
          ) : shownVersion ? (
            <RulesTable rules={shownVersion.rules} validation={shownVersion.validation} />
          ) : versions[0] ? (
            <RulesTable rules={versions[0].rules} validation={versions[0].validation} />
          ) : (
            <EmptyState icon={ScrollText} title="No version recorded" compact />
          )}
        </div>
      ) : null}

      {tab === "versions" ? (
        <ul className="space-y-3">
          {versions.map((version) => (
            <VersionCard key={version.id} version={version} previous={policy.versions.find((item) => item.version === version.version - 1)} />
          ))}
          {discarded.map((draft) => (
            <li key={draft.id} className="rounded-lg border border-dashed border-slate-300 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-700">Draft version {draft.version}</p>
                <WorkflowStatusBadge workflow={policyDraftWorkflow} status={draft.status} />
              </div>
              <p className="mt-1 text-xs text-slate-500">Prepared {formatDateTime(draft.createdAt)} by {draft.preparedByName} — never took effect.</p>
              <p className="mt-2 text-sm text-slate-600">{draft.changeNote}</p>
              {draft.discardedReason ? <p className="mt-1 text-xs text-slate-500">Discarded: “{draft.discardedReason}”</p> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {tab === "edit" && openDraft ? (
        <div className="space-y-6">
          {can("policy.rule.manage") ? (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Rule values</h3>
              <DraftRulesEditor key={`${openDraft.id}-${openDraft.updatedAt}`} draft={openDraft} />
            </section>
          ) : null}
          {can("policy.policy.manage") ? (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Draft details</h3>
              <DraftDetailsEditor key={`${openDraft.id}-${openDraft.updatedAt}`} draft={openDraft} />
            </section>
          ) : null}
        </div>
      ) : null}

      {tab === "history" ? <HistoryTimeline history={timeline} workflow={policyDraftWorkflow} /> : null}

      <p className="text-xs text-slate-500">Records keep the policy version that applied when they were decided. A new version never rewrites history (FR-PLT-006).</p>

      <NewDraftModal policy={policy} open={newDraftOpen} onClose={() => setNewDraftOpen(false)} />
    </div>
  );
}

export function PolicyDrawer({ policyId, onClose }: { policyId: string | null; onClose: () => void }) {
  const policy = useRecord<Policy>("policies", policyId);

  return (
    <Drawer open={policyId !== null} onClose={onClose} width="lg" title={policy?.title ?? "Policy"} description={policy ? `${policy.category} · ${policy.versions.length} version${policy.versions.length === 1 ? "" : "s"}` : undefined}>
      {policy ? (
        <PolicyBody key={policy.id} policy={policy} />
      ) : (
        <EmptyState icon={ScrollText} title="Policy not found" description="The link may be out of date. Close this panel and choose a policy from the list." />
      )}
    </Drawer>
  );
}
