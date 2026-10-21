"use client";

import type { ReactNode } from "react";
import { CheckCircle2, CircleAlert, CircleDashed, FastForward, KeyRound, LockKeyhole, RotateCcw, Users, Video, type LucideIcon } from "lucide-react";
import { MockBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { SAMPLE_QUORUM } from "@/mock/modules/bidding/constants";
import { deadlinePassed, effectiveNowMs, presentCount, quorumOf, videoSatisfied } from "@/mock/modules/bidding/rules";
import type { BidOpening } from "@/mock/modules/bidding/types";
import { countdownTo } from "../ui";

function CountdownBox({ value, unit }: { value: number; unit: string }) {
  return (
    <div className="flex min-w-16 flex-col items-center rounded-lg bg-white px-3 py-2 text-slate-900 ring-1 ring-slate-200">
      <span className="text-2xl font-semibold tabular-nums leading-none">{String(value).padStart(2, "0")}</span>
      <span className="mt-1 text-xs text-slate-500">{unit}</span>
    </div>
  );
}

function Figure({ icon: Icon, label, value, suffix, hint }: { icon: LucideIcon; label: string; value: ReactNode; suffix?: string; hint: string }) {
  return (
    <div>
      <p className="text-[13px] text-slate-500">{label}</p>
      <p className="mt-1 flex items-center gap-2 text-2xl font-semibold tabular-nums text-slate-900">
        <Icon className="size-5 text-slate-400" aria-hidden />
        {value}
        {suffix ? <span className="text-base font-medium text-slate-500">{suffix}</span> : null}
      </p>
      <p className="text-xs text-slate-600">{hint}</p>
    </div>
  );
}

interface CheckItem {
  id: string;
  label: string;
  detail: string;
  state: "done" | "pending" | "warning" | "info";
  sample?: string;
}

function CheckRow({ item }: { item: CheckItem }) {
  const Icon = item.state === "done" ? CheckCircle2 : item.state === "warning" ? CircleAlert : item.state === "info" ? KeyRound : CircleDashed;
  const settled = item.state === "done" || item.state === "info";

  return (
    <li className="flex items-start gap-3 py-2.5">
      <Icon className={cn("mt-0.5 size-5 shrink-0", item.state === "warning" ? "text-amber-500" : item.state === "pending" ? "text-slate-300" : "text-slate-400")} aria-hidden />
      <div className="min-w-0">
        <p className={cn("text-sm", settled ? "text-slate-700" : "font-medium text-slate-900")}>{item.label}</p>
        <p className="text-xs text-slate-500">{item.detail}</p>
        {item.sample ? (
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <MockBadge />
            {item.sample}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** The opening "control room": deadline, sealed count and readiness for the authorised opening. */
export function ControlRoom({ opening, activeCount, sealedCount }: { opening: BidOpening; activeCount: number; sealedCount: number }) {
  const countdown = countdownTo(opening.bidDeadline, effectiveNowMs(opening));
  const present = presentCount(opening);
  const passed = deadlinePassed(opening);
  const quorum = quorumOf(opening);
  const connected = Boolean(opening.roster);
  const quorumMet = quorum.required !== null && present >= quorum.required;
  const observersNeeded = connected ? (opening.quorum?.observers ?? null) : null;

  const checks: CheckItem[] = [
    {
      id: "intake",
      label: "Bid intake closed at the deadline",
      detail: opening.intakeClosedAt
        ? `Closed ${formatDateTime(opening.intakeClosedAt)} · ${opening.receivedCount ?? activeCount} submission${(opening.receivedCount ?? activeCount) === 1 ? "" : "s"} frozen`
        : passed
          ? "The deadline has passed — the BAC Secretariat closes intake to freeze the submissions."
          : `Closes at ${formatDateTime(opening.bidDeadline)}`,
      state: opening.intakeClosedAt ? "done" : passed ? "warning" : "pending",
    },
    {
      id: "quorum",
      label: `BAC quorum present (${present} of ${quorum.of})`,
      detail: quorum.required === null
        ? "No quorum rule is configured yet (open item 7). The opening stays blocked until BRHMC sets it."
        : quorumMet
          ? "Quorum met."
          : `At least ${quorum.required} of ${quorum.of} regular members must be recorded present.`,
      state: quorumMet ? "done" : "pending",
      sample: connected ? (quorum.required === null ? "Quorum rule not configured (DR-7)" : undefined) : `Quorum of ${SAMPLE_QUORUM.required} of ${SAMPLE_QUORUM.of} — pending BRHMC confirmation (DR-7)`,
    },
    {
      id: "observers",
      label: `Observers recorded (${opening.observers.length})`,
      detail:
        opening.observers.length > 0
          ? opening.observers.map((observer) => observer.name).join(", ")
          : connected
            ? observersNeeded
              ? `The configured rule requires ${observersNeeded} observer${observersNeeded === 1 ? "" : "s"} before the bids can be opened.`
              : "Invited observers are recorded as they sign in."
            : "Invited observers are recorded as they sign in. Their absence does not block the opening.",
      state: opening.observers.length >= (observersNeeded ?? 1) ? "done" : "pending",
    },
    {
      id: "video",
      label: opening.video.required ? "Video evidence reference recorded" : "Video evidence (not required by current setting)",
      detail: opening.video.reference ? opening.video.reference : opening.video.required ? "Record the recording reference before opening." : "Recording is optional under the current configuration.",
      state: videoSatisfied(opening) ? "done" : "pending",
      sample: connected ? undefined : "Blocking requirement or recorded evidence — configurable, pending BRHMC (DR-6)",
    },
    {
      id: "key",
      label: "Decryption key released only by the authorised opening",
      detail: connected
        ? "The sealed bids are decrypted only by the authorised opening. Who holds the key in production is still to be decided by BRHMC."
        : "Server-held key. Whether the key is split among BAC members is pending BRHMC decision.",
      state: "info",
      sample: "Key custody model pending BRHMC (DR-3)",
    },
  ];

  return (
    <Card padded={false} className="overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-5 text-slate-900 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="text-[13px] text-slate-500">Bid submission deadline</p>
            <p className="mt-0.5 text-sm text-slate-600">{formatDateTime(opening.bidDeadline)}</p>
            {countdown.passed ? (
              <p className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-medium text-slate-900 ring-1 ring-slate-200">
                <LockKeyhole className="size-4 text-slate-400" aria-hidden />
                Deadline passed{opening.intakeClosedAt ? " · intake closed" : " · intake still open"}
              </p>
            ) : (
              <div className="mt-3 flex gap-2" aria-label={`Deadline ${countdown.label}`}>
                <CountdownBox value={countdown.days} unit="days" />
                <CountdownBox value={countdown.hours} unit="hours" />
                <CountdownBox value={countdown.minutes} unit="min" />
              </div>
            )}
            {opening.simulatedNow ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700">
                <FastForward className="size-3.5" aria-hidden /> Rehearsal clock at {formatDateTime(opening.simulatedNow)}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-x-8 gap-y-4">
            <Figure icon={LockKeyhole} label="Sealed submissions" value={sealedCount} hint={activeCount - sealedCount > 0 ? `${activeCount - sealedCount} opened` : "Contents unreadable"} />
            <Figure icon={Users} label="Attendance" value={present} suffix={`/ ${quorum.of}`} hint={quorum.required === null ? "Quorum rule not configured" : `${quorum.required} needed for quorum`} />
            <Figure icon={Video} label="Evidence" value={opening.video.reference ? "1" : "0"} hint={opening.video.required ? "Video required" : "Video optional"} />
          </div>
        </div>
      </div>

      <div className="px-5 pb-2 pt-4 sm:px-6">
        <h2 className="text-sm font-semibold text-slate-900">Opening readiness</h2>
        <ul className="mt-1 divide-y divide-slate-100">
          {checks.map((item) => (
            <CheckRow key={item.id} item={item} />
          ))}
        </ul>
      </div>
    </Card>
  );
}

/** Walk-through before the deadline: treat the deadline as reached for this opening only. */
export function RehearsalPanel({ opening, onSimulate, onResetSimulation }: { opening: BidOpening; onSimulate: () => void; onResetSimulation: () => void }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-700">
      <p className="flex flex-wrap items-center gap-1.5 font-medium text-slate-900">
        <MockBadge>Rehearsal</MockBadge> Walk through the opening before the deadline
      </p>
      {opening.simulatedNow ? (
        <>
          <p className="mt-1.5">This opening is running as a rehearsal, so intake closure and the opening can be walked through before the actual deadline.</p>
          {opening.status === "scheduled" ? (
            <Button variant="ghost" size="xs" icon={RotateCcw} className="mt-2" onClick={onResetSimulation}>
              End rehearsal
            </Button>
          ) : null}
        </>
      ) : (
        <>
          <p className="mt-1.5">The bid deadline has not passed yet. Start a rehearsal to walk through intake closure and the authorised opening.</p>
          <Button variant="secondary" size="xs" icon={FastForward} className="mt-2" onClick={onSimulate}>
            Start rehearsal
          </Button>
        </>
      )}
    </div>
  );
}

/** Confirmation for the authorised opening, with the quorum, observers and evidence being relied on. */
export function OpenBidsDialog({
  open,
  onClose,
  opening,
  activeCount,
  stepUp,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  opening: BidOpening;
  activeCount: number;
  stepUp: boolean;
  onConfirm: () => string | void | Promise<string | void>;
}) {
  const present = presentCount(opening);
  const count = opening.receivedCount ?? activeCount;

  return (
    <ConfirmDialog open={open} onClose={onClose} title="Open the sealed bids?" confirmLabel="Open bids" stepUp={stepUp} onConfirm={() => onConfirm()}>
      <div className="space-y-3 text-sm text-slate-700">
        <p>
          You are about to open <span className="font-semibold">{count} sealed bid{count === 1 ? "" : "s"}</span> for {opening.activityRef}.
        </p>
        <ul className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          <li>
            <span className="font-medium">Quorum:</span> {present} of {quorumOf(opening).of} BAC members present ({quorumOf(opening).required ?? "no rule configured"} required)
          </li>
          <li>
            <span className="font-medium">Observers:</span> {opening.observers.length > 0 ? opening.observers.map((observer) => observer.name).join(", ") : "none recorded"}
          </li>
          <li>
            <span className="font-medium">Video evidence:</span> {opening.video.reference ?? "not recorded"}
          </li>
        </ul>
        <p>
          Each amount is decrypted and read aloud, then recorded in the Bid Opening record with the time, the authorisers and the observers. The opening cannot be undone; a correction is made only by a
          superseding record with a reason.
        </p>
        <p className="text-xs text-slate-500">Other bidders&apos; packets stay invisible to suppliers; only the published Bid Abstract is shared.</p>
      </div>
    </ConfirmDialog>
  );
}
