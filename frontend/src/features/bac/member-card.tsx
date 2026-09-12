import { Avatar } from "@/components/ui/data-display";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { MEMBER_ROLE_META } from "@/mock/modules/bac/labels";
import type { CommitteeMember } from "@/mock/modules/bac/types";

/** One committee member as a list row: name and position, committee role, and when the designation took effect. */
export function MemberRow({ member, className }: { member: CommitteeMember; className?: string }) {
  return (
    <li className={cn("flex flex-wrap items-start gap-x-3 gap-y-1 py-3", className)}>
      <Avatar name={member.name} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">{member.name}</p>
        <p className="text-xs text-slate-500">{member.position}</p>
      </div>
      <div className="w-full pl-11 sm:w-auto sm:pl-0 sm:text-right">
        <p className="text-sm text-slate-700">{MEMBER_ROLE_META[member.role].label}</p>
        <p className="text-xs text-slate-500">
          Since {formatDate(member.since)}
          {member.userId ? " · BPMS account" : ""}
        </p>
      </div>
    </li>
  );
}
