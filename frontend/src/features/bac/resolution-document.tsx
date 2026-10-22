import { MockBadge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { toDate } from "@/mock/clock";
import { BRHMC_CITY, HOPE_USER_ID, MEMBER_ROLE_META } from "@/mock/modules/bac/labels";
import { versionOn } from "@/mock/modules/bac/selectors";
import type { BacCommittee, BacResolution } from "@/mock/modules/bac/types";
import { userById } from "@/mock/people";

const MONTH = new Intl.DateTimeFormat("en-PH", { month: "long", timeZone: "Asia/Manila" });

function ordinal(day: number): string {
  const tens = day % 100;

  if (tens >= 11 && tens <= 13) return `${day}th`;
  if (day % 10 === 1) return `${day}st`;
  if (day % 10 === 2) return `${day}nd`;
  if (day % 10 === 3) return `${day}rd`;

  return `${day}th`;
}

function dayPhrase(date: string): string {
  const [year, , day] = date.slice(0, 10).split("-");

  return `this ${ordinal(Number(day))} day of ${MONTH.format(toDate(date.slice(0, 10)))} ${year}`;
}

/**
 * The formal resolution text, as printed for the members' signatures. The
 * signatories are the voting members in force on the resolution date.
 */
export function ResolutionDocument({ resolution, committee, className }: { resolution: BacResolution; committee?: BacCommittee; className?: string }) {
  const signatories = committee ? versionOn(committee, resolution.resolvedOn).members.filter((member) => member.voting) : [];
  const hope = userById(HOPE_USER_ID);
  const draft = resolution.status !== "approved";

  return (
    <article className={cn("relative mx-auto max-w-3xl bg-white font-serif text-[15px] leading-relaxed text-slate-900", className)}>
      {draft ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden" aria-hidden>
          <span className="-rotate-12 select-none text-6xl font-bold uppercase tracking-widest text-slate-200/70 sm:text-7xl">Draft</span>
        </div>
      ) : null}
      <div className="relative">
        <header className="text-center">
          <p className="text-sm">Republic of the Philippines</p>
          <p className="text-sm">Department of Health</p>
          <p className="mt-1 text-base font-bold uppercase tracking-wide">Bicol Regional Hospital and Medical Center</p>
          <p className="text-sm">{BRHMC_CITY}</p>
          <p className="mt-3 text-sm font-semibold uppercase tracking-widest">Bids and Awards Committee</p>
          <div className="mx-auto mt-4 h-px w-40 bg-slate-400" />
          <h2 className="mt-4 text-lg font-bold uppercase">BAC Resolution No. {resolution.seq}</h2>
          <p className="text-sm">Series of {resolution.seq.match(/\d{4}/)?.[0] ?? resolution.seq.slice(0, 4)}</p>
          <p className="mx-auto mt-4 max-w-2xl font-semibold uppercase">{resolution.title}</p>
        </header>

        <div className="mt-6 space-y-4 text-justify">
          {resolution.whereas.filter((clause) => clause.trim()).map((clause) => (
            <p key={clause} className="indent-10">
              <span className="font-bold">WHEREAS,</span> {clause.trim()}
            </p>
          ))}
          <p className="indent-10">
            <span className="font-bold">NOW, THEREFORE,</span> we, the members of the Bids and Awards Committee, hereby <span className="font-bold">RESOLVE</span>, as it is hereby{" "}
            <span className="font-bold">RESOLVED</span>, to:
          </p>
          <ol className="list-decimal space-y-2 pl-14">
            {resolution.resolved.filter((clause) => clause.trim()).map((clause) => (
              <li key={clause}>{clause.trim()}</li>
            ))}
          </ol>
          <p className="indent-10">
            <span className="font-bold">RESOLVED</span> at the Bicol Regional Hospital and Medical Center, {BRHMC_CITY}, {dayPhrase(resolution.resolvedOn)}.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2">
          {signatories.map((member) => (
            <div key={member.key} className="text-center">
              <div className="mx-auto h-8 w-56 border-b border-slate-500" />
              <p className="mt-1 text-sm font-bold uppercase">{member.name}</p>
              <p className="text-xs">BAC {MEMBER_ROLE_META[member.role].label}</p>
            </div>
          ))}
        </div>

        {resolution.type === "recommend_award" ? (
          <div className="mt-12 border-t border-slate-300 pt-6">
            <p className="text-sm font-bold">APPROVED / DISAPPROVED:</p>
            <div className="mt-8 w-72 text-center">
              <div className="h-px w-full bg-slate-500" />
              <p className="mt-1 text-sm font-bold uppercase">{hope?.name ?? "Head of the Procuring Entity"}</p>
              <p className="text-xs">{hope?.title ?? "Medical Center Chief"}, Head of the Procuring Entity</p>
              <p className="mt-3 text-left text-xs">Date: ____________________</p>
            </div>
            <p className="mt-3 font-sans text-xs text-slate-500">The HoPE decision on the award is recorded in the Award module of BPMS.</p>
          </div>
        ) : null}

        <footer className="mt-10 space-y-2 border-t border-dashed border-slate-300 pt-4 font-sans text-xs text-slate-500">
          {draft ? (
            <p>Draft — not for signature. This text may still change until the BAC Chairperson approves it.</p>
          ) : (
            <p>
              Approved in BPMS by {resolution.approvedByName ?? "the BAC Chairperson"}
              {resolution.approvedAt ? ` on ${formatDateTime(resolution.approvedAt)}` : ""}. Signatures are affixed on the printed copy; approval in BPMS is not a digital signature.
            </p>
          )}
          <p className="flex flex-wrap items-center gap-2">
            <MockBadge />
            Standard resolution wording is awaiting BRHMC review.
          </p>
        </footer>
      </div>
    </article>
  );
}
