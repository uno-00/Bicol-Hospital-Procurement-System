"use client";

import { useState } from "react";
import { ClipboardCheck, UserCheck, UserX, Video } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/data-display";
import { ProgressBar } from "@/components/ui/feedback";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { BAC_ROSTER, SAMPLE_QUORUM } from "@/mock/modules/bidding/constants";
import { presentCount } from "@/mock/modules/bidding/rules";
import type { BidOpening } from "@/mock/modules/bidding/types";
import { actorOf, useSession } from "@/mock/session";
import { patchBiddingRecord } from "../store-ops";
import { SampleValueNote } from "../ui";

function AttendanceForm({ opening, onClose }: { opening: BidOpening; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [rows, setRows] = useState(() => BAC_ROSTER.map((member) => opening.attendance.find((entry) => entry.memberId === member.id) ?? { memberId: member.id, present: false }));
  const present = rows.filter((row) => row.present).length;

  function save() {
    if (!user) {
      return;
    }

    patchBiddingRecord<BidOpening>(
      "bidOpenings",
      opening.id,
      { attendance: rows.map((row) => ({ memberId: row.memberId, present: row.present, note: row.note?.trim() || undefined })) },
      actorOf(user),
      `Recorded BAC attendance for ${opening.activityRef}: ${present} of ${BAC_ROSTER.length} present`,
      { historyAction: `Recorded BAC attendance (${present} of ${BAC_ROSTER.length} present)` },
    );
    toast.success("Attendance recorded", present >= SAMPLE_QUORUM.required ? "Quorum is met for the opening." : `Quorum not yet met: ${SAMPLE_QUORUM.required} members are needed.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record BAC attendance"
      description={`Mark the regular members present at the opening venue. ${SAMPLE_QUORUM.required} of ${SAMPLE_QUORUM.of} constitute a quorum.`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save attendance</Button>
        </>
      }
    >
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {rows.map((row, index) => {
          const member = BAC_ROSTER.find((candidate) => candidate.id === row.memberId);

          return (
            <li key={row.memberId} className="grid gap-3 px-4 py-3 sm:grid-cols-2 sm:items-center">
              <Checkbox
                label={member?.name ?? row.memberId}
                description={member?.position}
                checked={row.present}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setRows((current) => current.map((item, position) => (position === index ? { ...item, present: checked } : item)));
                }}
              />
              <Input
                aria-label={`Note for ${member?.name ?? row.memberId}`}
                placeholder={row.present ? "Optional note" : "Reason for absence (optional)"}
                value={row.note ?? ""}
                onChange={(event) => {
                  const note = event.target.value;
                  setRows((current) => current.map((item, position) => (position === index ? { ...item, note } : item)));
                }}
              />
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-slate-600">
        <span className="font-semibold tabular-nums">{present}</span> of {SAMPLE_QUORUM.of} present ·{" "}
        {present >= SAMPLE_QUORUM.required ? <span className="font-medium text-emerald-700">quorum met</span> : <span className="font-medium text-amber-700">no quorum yet</span>}
      </p>
    </Modal>
  );
}

export function AttendancePanel({ opening, editable }: { opening: BidOpening; editable: boolean }) {
  const [editing, setEditing] = useState(false);
  const present = presentCount(opening);
  const recorded = opening.attendance.some((entry) => entry.present);

  return (
    <Card
      title="BAC attendance and quorum"
      description="Regular members recorded present at the opening venue."
      icon={ClipboardCheck}
      actions={
        editable ? (
          <Button size="sm" variant="secondary" icon={UserCheck} onClick={() => setEditing(true)}>
            Record attendance
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ProgressBar value={present} max={SAMPLE_QUORUM.of} tone={present >= SAMPLE_QUORUM.required ? "success" : "warning"} label={`${present} of ${SAMPLE_QUORUM.of} present`} className="min-w-56 flex-1" />
          {recorded ? (
            <Badge tone={present >= SAMPLE_QUORUM.required ? "success" : "warning"}>{present >= SAMPLE_QUORUM.required ? "Quorum met" : "No quorum"}</Badge>
          ) : (
            <Badge tone="neutral">Not yet recorded</Badge>
          )}
        </div>
        <SampleValueNote decision={`quorum of ${SAMPLE_QUORUM.required} of ${SAMPLE_QUORUM.of} BAC members, DR-7`} />
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {BAC_ROSTER.map((member) => {
            const entry = opening.attendance.find((item) => item.memberId === member.id);
            const isPresent = entry?.present ?? false;

            return (
              <li key={member.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Avatar name={member.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">{member.name}</p>
                  <p className="text-xs text-slate-500">
                    {member.position}
                    {entry?.note ? ` · ${entry.note}` : ""}
                  </p>
                </div>
                {recorded ? (
                  isPresent ? (
                    <StatusBadge label="Present" tone="success" />
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                      <UserX className="size-3.5" aria-hidden /> Absent
                    </span>
                  )
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {editing ? <AttendanceForm opening={opening} onClose={() => setEditing(false)} /> : null}
    </Card>
  );
}

function VideoForm({ opening, onClose }: { opening: BidOpening; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [required, setRequired] = useState(opening.video.required);
  const [reference, setReference] = useState(opening.video.reference ?? "");
  const [error, setError] = useState<string | null>(null);

  function save() {
    const trimmed = reference.trim();

    if (trimmed !== "" && trimmed.length < 6) {
      setError("Enter the full recording reference (at least 6 characters), e.g. BAC-VID-2026-0922-01.");
      return;
    }

    if (!user) {
      return;
    }

    const changes: string[] = [];

    if (required !== opening.video.required) {
      changes.push(required ? "video evidence set as required" : "video evidence set as optional");
    }

    if (trimmed !== (opening.video.reference ?? "")) {
      changes.push(trimmed ? `recording reference ${trimmed}` : "recording reference cleared");
    }

    if (changes.length === 0) {
      onClose();
      return;
    }

    patchBiddingRecord<BidOpening>("bidOpenings", opening.id, { video: { required, reference: trimmed || undefined } }, actorOf(user), `Updated video evidence for ${opening.activityRef}`, {
      historyAction: `Updated video evidence: ${changes.join("; ")}`,
    });
    toast.success("Video evidence updated");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Video evidence"
      description="The recording itself is kept in the BAC Secretariat's evidence store; only its reference is recorded here."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Checkbox
          label="Require a video evidence reference before the bids can be opened"
          description="Configurable setting — whether video is a blocking requirement is pending BRHMC (DR-6)."
          checked={required}
          onChange={(event) => setRequired(event.target.checked)}
        />
        <Field label="Recording reference" htmlFor="video-reference" error={error} hint="For example: BAC-VID-2026-0922-01 (BAC Secretariat NAS)">
          <Input
            id="video-reference"
            value={reference}
            invalid={error !== null}
            onChange={(event) => {
              setReference(event.target.value);
              setError(null);
            }}
          />
        </Field>
      </div>
    </Modal>
  );
}

export function VideoEvidenceCard({ opening, editable }: { opening: BidOpening; editable: boolean }) {
  const [editing, setEditing] = useState(false);

  return (
    <Card
      title="Video evidence"
      description="Recording of the opening proceedings."
      icon={Video}
      actions={
        editable ? (
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            Update
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={opening.video.required ? "violet" : "neutral"}>{opening.video.required ? "Required before opening" : "Optional"}</Badge>
          {opening.video.reference ? <StatusBadge label="Reference recorded" tone="success" /> : <StatusBadge label="No reference yet" tone={opening.video.required ? "warning" : "neutral"} />}
        </div>
        <p className="text-slate-700">{opening.video.reference ?? "No recording reference has been recorded."}</p>
        <SampleValueNote decision="video as blocking requirement or recorded evidence, DR-6" />
      </div>
      {editing ? <VideoForm opening={opening} onClose={() => setEditing(false)} /> : null}
    </Card>
  );
}
