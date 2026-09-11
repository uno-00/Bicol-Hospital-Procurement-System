import { BadgeCheck, CalendarDays, Vote } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/data-display";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { MEMBER_ROLE_META } from "@/mock/modules/bac/labels";
import type { CommitteeMember } from "@/mock/modules/bac/types";

/** One committee member: role, position, and the date the designation took effect. */
export function MemberCard({ member, className }: { member: CommitteeMember; className?: string }) {
  const role = MEMBER_ROLE_META[member.role];

  return (
    <div className={cn("flex gap-3 rounded-xl border border-slate-200 bg-white p-4", className)}>
      <Avatar name={member.name} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-semibold text-slate-900">{member.name}</p>
          <Badge tone={role.tone}>{role.label}</Badge>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">{member.position}</p>
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="size-3.5 text-slate-400" aria-hidden />
            Since {formatDate(member.since)}
          </span>
          {member.voting ? (
            <span className="inline-flex items-center gap-1">
              <Vote className="size-3.5 text-slate-400" aria-hidden />
              Voting member
            </span>
          ) : null}
          {member.userId ? (
            <span className="inline-flex items-center gap-1 text-brand-700">
              <BadgeCheck className="size-3.5" aria-hidden />
              BPMS account
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
