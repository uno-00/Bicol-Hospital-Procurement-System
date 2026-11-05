import { BadgeCheck, CalendarClock, FileText, Pencil, UserCog, UserMinus, UserPlus } from "lucide-react";
import { Timeline, type TimelineItem } from "@/components/ui/data-display";
import { formatDate } from "@/lib/format";
import { DEMO_TODAY } from "@/mock/clock";
import { MEMBER_ROLE_META } from "@/mock/modules/bac/labels";
import { diffMembers, previousVersion, versionOn, type CompositionChange } from "@/mock/modules/bac/selectors";
import type { BacCommittee } from "@/mock/modules/bac/types";

function ChangeLine({ change }: { change: CompositionChange }) {
  const role = MEMBER_ROLE_META[change.member.role].label;
  const name = <span className="font-medium text-slate-800">{change.member.name}</span>;

  if (change.kind === "added") {
    return (
      <li className="flex items-start gap-2">
        <UserPlus className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
        <span>
          {name} designated as {role}
        </span>
      </li>
    );
  }

  if (change.kind === "removed") {
    return (
      <li className="flex items-start gap-2">
        <UserMinus className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
        <span>
          {name} ceased as {role}
        </span>
      </li>
    );
  }

  if (change.kind === "role_changed") {
    return (
      <li className="flex items-start gap-2">
        <UserCog className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
        <span>
          {name}: {change.previous ? MEMBER_ROLE_META[change.previous.role].label : "—"} → {role}
        </span>
      </li>
    );
  }

  return (
    <li className="flex items-start gap-2">
      <Pencil className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
      <span>
        {name}: position now “{change.member.position}”
      </span>
    </li>
  );
}

/** Bulleted list of composition changes. */
export function CompositionChangeList({ changes }: { changes: CompositionChange[] }) {
  if (changes.length === 0) {
    return <p className="text-sm text-slate-500">No change to the members.</p>;
  }

  return (
    <ul className="space-y-1 text-sm text-slate-600">
      {changes.map((change) => (
        <ChangeLine key={`${change.kind}-${change.member.key}`} change={change} />
      ))}
    </ul>
  );
}

/** Effective-dated composition versions, newest first. Earlier versions are never overwritten. */
export function CompositionHistory({ committee }: { committee: BacCommittee }) {
  const inForce = versionOn(committee, DEMO_TODAY).version;

  const items: TimelineItem[] = [...committee.versions].reverse().map((version) => {
    const previous = previousVersion(committee, version);
    const scheduled = version.effectiveFrom > DEMO_TODAY;
    const current = version.version === inForce;

    return {
      id: `${committee.id}-v${version.version}`,
      title: (
        <span>
          Office Order No. {version.officeOrderNo}
          {current ? <span className="ml-2 text-xs font-medium text-brand-700">In force</span> : null}
          {scheduled ? <span className="ml-2 text-xs font-medium text-slate-500">Scheduled</span> : null}
        </span>
      ),
      at: version.recordedAt,
      tone: current ? "success" : scheduled ? "info" : "neutral",
      icon: current ? BadgeCheck : scheduled ? CalendarClock : FileText,
      meta: (
        <>
          Effective {formatDate(version.effectiveFrom)} – {version.effectiveTo ? formatDate(version.effectiveTo) : "until replaced"}{version.recordedByName ? ` · recorded by ${version.recordedByName}` : ""}
        </>
      ),
      description: (
        <div className="space-y-2">
          {previous ? <CompositionChangeList changes={diffMembers(previous.members, version.members)} /> : <p>Committee constituted with {version.members.length} members.</p>}
          {version.reason ? <p className="rounded-lg border-l-2 border-slate-300 bg-slate-50 px-3 py-2 text-slate-700">{version.reason}</p> : null}
        </div>
      ),
    };
  });

  return <Timeline items={items} emptyText="No composition recorded yet." />;
}
