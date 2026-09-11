"use client";

import { useState } from "react";
import { AlertOctagon, ArrowRight, CheckCircle2, CircleAlert, CircleDashed, FastForward, KeyRound, LockKeyhole, LockKeyholeOpen, RotateCcw, Users, Video } from "lucide-react";
import { MockBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Alert } from "@/components/ui/feedback";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { SAMPLE_QUORUM } from "@/mock/modules/bidding/constants";
import { deadlinePassed, effectiveNowMs, presentCount, videoSatisfied } from "@/mock/modules/bidding/rules";
import type { BidOpening } from "@/mock/modules/bidding/types";
import type { ActionAvailability } from "@/mock/workflow";
import { countdownTo } from "../ui";

function CountdownBox({ value, unit }: { value: number; unit: string }) {
  return (
    <div className="flex min-w-16 flex-col items-center rounded-lg bg-white/10 px-3 py-2 ring-1 ring-inset ring-white/15">
      <span className="text-2xl font-semibold tabular-nums leading-none text-white">{String(value).padStart(2, "0")}</span>
      <span className="mt-1 text-[11px] uppercase tracking-wide text-brand-100">{unit}</span>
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

  return (
    <li className="flex items-start gap-3 py-2.5">
      <Icon
        className={cn(
          "mt-0.5 size-5 shrink-0",
          item.state === "done" && "text-emerald-600",
          item.state === "pending" && "text-slate-400",
          item.state === "warning" && "text-amber-500",
          item.state === "info" && "text-violet-500",
        )}
        aria-hidden
      />
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-900">{item.label}</p>
        <p className="text-xs text-slate-500">{item.detail}</p>
        {item.sample ? (
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-amber-800">
            <MockBadge />
            {item.sample}
          </p>
        ) : null}
      </div>
    </li>
  );
}

export interface ControlRoomProps {
  opening: BidOpening;
  activeCount: number;
  sealedCount: number;
  openAvailability?: ActionAvailability<BidOpening>;
  onConfirmOpen: () => string | void;
  canSimulate: boolean;
  onSimulate: () => void;
  onResetSimulation: () => void;
  evaluationHref?: string;
  onShowRecord: () => void;
}

/** The opening "control room": deadline, sealed count, readiness checklist and the authorised opening action. */
export function ControlRoom({ opening, activeCount, sealedCount, openAvailability, onConfirmOpen, canSimulate, onSimulate, onResetSimulation, evaluationHref, onShowRecord }: ControlRoomProps) {
  const [confirming, setConfirming] = useState(false);
  const countdown = countdownTo(opening.bidDeadline, effectiveNowMs(opening));
  const present = presentCount(opening);
  const passed = deadlinePassed(opening);
  const preparing = opening.status === "scheduled" || opening.status === "intake_closed";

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
      label: `BAC quorum present (${present} of ${SAMPLE_QUORUM.of})`,
      detail: present >= SAMPLE_QUORUM.required ? "Quorum met." : `At least ${SAMPLE_QUORUM.required} of ${SAMPLE_QUORUM.of} regular members must be recorded present.`,
      state: present >= SAMPLE_QUORUM.required ? "done" : "pending",
      sample: `Quorum of ${SAMPLE_QUORUM.required} of ${SAMPLE_QUORUM.of} — pending BRHMC confirmation (DR-7)`,
    },
    {
      id: "observers",
      label: `Observers recorded (${opening.observers.length})`,
      detail: opening.observers.length > 0 ? opening.observers.map((observer) => observer.name).join(", ") : "Invited observers are recorded as they sign in. Their absence does not block the opening.",
      state: opening.observers.length > 0 ? "done" : "warning",
    },
    {
      id: "video",
      label: opening.video.required ? "Video evidence reference recorded" : "Video evidence (not required by current setting)",
      detail: opening.video.reference ? opening.video.reference : opening.video.required ? "Record the recording reference before opening." : "Recording is optional under the current configuration.",
      state: videoSatisfied(opening) ? "done" : "pending",
      sample: "Blocking requirement or recorded evidence — configurable, pending BRHMC (DR-6)",
    },
    {
      id: "key",
      label: "Decryption key released only by this authorised action",
      detail: "Server-held key. Whether the key is split among BAC members is pending BRHMC decision.",
      state: "info",
      sample: "Key custody model pending BRHMC (DR-3)",
    },
  ];

  const blockedReasons = openAvailability && !openAvailability.permitted ? openAvailability.reasons : [];

  return (
    <Card padded={false} className="overflow-hidden">
      <div className="bg-gradient-to-br from-brand-800 to-brand-950 px-5 py-5 text-white sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-200">Bid submission deadline</p>
            <p className="mt-1 text-sm text-brand-50">{formatDateTime(opening.bidDeadline)}</p>
            {countdown.passed ? (
              <p className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm font-medium ring-1 ring-inset ring-white/15">
                <LockKeyhole className="size-4" aria-hidden />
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
              <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-200">
                <FastForward className="size-3.5" aria-hidden /> Rehearsal clock at {formatDateTime(opening.simulatedNow)}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-200">Sealed submissions</p>
              <p className="mt-1 flex items-center gap-2 text-3xl font-semibold tabular-nums">
                <LockKeyhole className="size-6 text-brand-200" aria-hidden />
                {sealedCount}
              </p>
              <p className="text-xs text-brand-100">{activeCount - sealedCount > 0 ? `${activeCount - sealedCount} opened` : "Contents unreadable"}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-200">Attendance</p>
              <p className="mt-1 flex items-center gap-2 text-3xl font-semibold tabular-nums">
                <Users className="size-6 text-brand-200" aria-hidden />
                {present}
                <span className="text-base font-medium text-brand-200">/ {SAMPLE_QUORUM.of}</span>
              </p>
              <p className="text-xs text-brand-100">{SAMPLE_QUORUM.required} needed for quorum</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-200">Evidence</p>
              <p className="mt-1 flex items-center gap-2 text-3xl font-semibold tabular-nums">
                <Video className="size-6 text-brand-200" aria-hidden />
                {opening.video.reference ? "1" : "0"}
              </p>
              <p className="text-xs text-brand-100">{opening.video.required ? "Video required" : "Video optional"}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Opening readiness</p>
          <ul className="mt-1 divide-y divide-slate-100">
            {checks.map((item) => (
              <CheckRow key={item.id} item={item} />
            ))}
          </ul>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-2">
          {opening.status === "opened" ? (
            <div className="space-y-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-violet-800">
                <LockKeyholeOpen className="size-5" aria-hidden /> Bids opened
              </p>
              <p className="text-sm text-slate-600">
                Opened {formatDateTime(opening.openedAt)} by {opening.openedBy ?? "the BAC"}. {opening.readings?.length ?? 0} bid{(opening.readings?.length ?? 0) === 1 ? " was" : "s were"} read and recorded.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={onShowRecord}>
                  View opening record
                </Button>
                {evaluationHref ? (
                  <LinkButton href={evaluationHref} size="sm" iconRight={ArrowRight}>
                    Go to evaluation
                  </LinkButton>
                ) : null}
              </div>
            </div>
          ) : opening.status === "failed" ? (
            <Alert tone="danger" icon={AlertOctagon} title="Declared a failed procurement">
              {opening.failureReason ?? "No bids were received."}
            </Alert>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Authorised opening</p>
                <p className="mt-1 text-xs text-slate-500">
                  {opening.status === "scheduled"
                    ? "Available once intake is closed at the deadline. Amounts stay sealed for everyone — administrators included — until then."
                    : "Performed by a BAC member in the presence of the quorum. You will be asked to confirm your identity."}
                </p>
              </div>
              <Button
                size="lg"
                icon={LockKeyholeOpen}
                className="w-full"
                disabled={!openAvailability?.permitted}
                onClick={() => setConfirming(true)}
              >
                Open bids
              </Button>
              {blockedReasons.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {blockedReasons.map((reason) => (
                    <li key={reason} className="flex items-start gap-1.5">
                      <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-500" aria-hidden />
                      {reason}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}

          {preparing && (canSimulate || opening.simulatedNow) ? (
            <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="flex items-center gap-1.5 font-semibold">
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
              ) : !passed ? (
                <>
                  <p className="mt-1.5">The bid deadline has not passed yet. Start a rehearsal to walk through intake closure and the authorised opening.</p>
                  <Button variant="secondary" size="xs" icon={FastForward} className="mt-2" onClick={onSimulate}>
                    Start rehearsal
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Open the sealed bids?"
        confirmLabel="Open bids"
        stepUp={openAvailability?.stepUp ?? true}
        onConfirm={() => onConfirmOpen()}
      >
        <div className="space-y-3 text-sm text-slate-700">
          <p>
            You are about to open <span className="font-semibold">{opening.receivedCount ?? activeCount} sealed bid{(opening.receivedCount ?? activeCount) === 1 ? "" : "s"}</span> for {opening.activityRef}.
          </p>
          <ul className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
            <li>
              <span className="font-medium">Quorum:</span> {present} of {SAMPLE_QUORUM.of} BAC members present ({SAMPLE_QUORUM.required} required)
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
    </Card>
  );
}
