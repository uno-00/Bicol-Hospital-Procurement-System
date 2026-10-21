"use client";

import { useState } from "react";
import { UserCheck, UserX } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/data-display";
import { ProgressBar } from "@/components/ui/feedback";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { recordAttendance, recordVideoReference } from "@/lib/api/procurement-commands";
import { SAMPLE_QUORUM } from "@/mock/modules/bidding/constants";
import { openingRoster, presentCount, quorumOf } from "@/mock/modules/bidding/rules";
import type { BidOpening } from "@/mock/modules/bidding/types";
import { actorOf, useSession } from "@/mock/session";
import { patchBiddingRecord } from "../store-ops";
import { SampleValueNote } from "../ui";

function AttendanceForm({ opening, onClose }: { opening: BidOpening; onClose: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const roster = openingRoster(opening);
  const quorum = quorumOf(opening);
  const [rows, setRows] = useState(() => roster.map((member) => opening.attendance.find((entry) => entry.memberId === member.id) ?? { memberId: member.id, present: false }));
  const [saving, setSaving] = useState(false);
  const present = rows.filter((row) => row.present).length;

  async function save() {
    if (!user) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      const changed = rows.filter((row) => {
        const before = opening.attendance.find((entry) => entry.memberId === row.memberId);

        return before === undefined ? row.present || Boolean(row.note?.trim()) : before.present !== row.present || (before.note ?? "") !== (row.note?.trim() ?? "");
      });

      setSaving(true);
      const outcome = await recordAttendance(opening.activityId, changed.map((row) => ({ ...row, note: row.note?.trim() || undefined })));
      setSaving(false);

      if (!outcome.ok) {
        toast.error("Attendance not saved", outcome.error);
        return;
      }

      toast.success("Attendance recorded", quorum.required === null ? "No quorum rule is configured yet." : present >= quorum.required ? "Quorum is met for the opening." : `Quorum not yet met: ${quorum.required} members are needed.`);
      onClose();
      return;
    }

    patchBiddingRecord<BidOpening>(
      "bidOpenings",
      opening.id,
      { attendance: rows.map((row) => ({ memberId: row.memberId, present: row.present, note: row.note?.trim() || undefined })) },
      actorOf(user),
      `Recorded BAC attendance for ${opening.activityRef}: ${present} of ${roster.length} present`,
      { historyAction: `Recorded BAC attendance (${present} of ${roster.length} present)` },
    );
    toast.success("Attendance recorded", present >= SAMPLE_QUORUM.required ? "Quorum is met for the opening." : `Quorum not yet met: ${SAMPLE_QUORUM.required} members are needed.`);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record BAC attendance"
      description={quorum.required === null ? "Mark the regular members present at the opening venue. No quorum rule is configured yet (open item 7)." : `Mark the regular members present at the opening venue. ${quorum.required} of ${quorum.of} constitute a quorum.`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving}>
            Save attendance
          </Button>
        </>
      }
    >
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {rows.map((row, index) => {
          const member = roster.find((candidate) => candidate.id === row.memberId);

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
        <span className="font-semibold tabular-nums">{present}</span> of {quorum.of} present ·{" "}
        {quorum.required !== null && present >= quorum.required ? <span className="font-medium text-slate-900">quorum met</span> : <span className="font-medium text-amber-700">no quorum yet</span>}
      </p>
    </Modal>
  );
}

export function AttendancePanel({ opening, editable }: { opening: BidOpening; editable: boolean }) {
  const [editing, setEditing] = useState(false);
  const present = presentCount(opening);
  const recorded = opening.attendance.some((entry) => entry.present);
  const roster = openingRoster(opening);
  const quorum = quorumOf(opening);
  const met = quorum.required !== null && present >= quorum.required;

  return (
    <Card
      title="BAC attendance and quorum"
      padded={false}
      actions={
        editable ? (
          <Button size="sm" variant="secondary" icon={UserCheck} onClick={() => setEditing(true)}>
            Record attendance
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-3 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ProgressBar value={present} max={Math.max(quorum.of, 1)} tone={!recorded ? "neutral" : met ? "brand" : "warning"} label={`${present} of ${quorum.of} present`} className="min-w-56 flex-1" />
          {recorded ? <StatusBadge label={met ? "Quorum met" : "No quorum"} tone={met ? "success" : "warning"} /> : <Badge tone="neutral">Not yet recorded</Badge>}
        </div>
        {opening.roster ? (
          quorum.required === null ? <SampleValueNote decision="the quorum rule, DR-7 — not configured, so the opening stays blocked" /> : <p className="text-xs text-slate-500">Configured quorum: {quorum.required} BAC members present.</p>
        ) : (
          <SampleValueNote decision={`quorum of ${SAMPLE_QUORUM.required} of ${SAMPLE_QUORUM.of} BAC members, DR-7`} />
        )}
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {roster.map((member) => {
          const entry = opening.attendance.find((item) => item.memberId === member.id);
          const isPresent = entry?.present ?? false;

          return (
            <li key={member.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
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
                <span className="text-xs text-slate-500">—</span>
              )}
            </li>
          );
        })}
      </ul>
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

  async function save() {
    const trimmed = reference.trim();

    if (trimmed !== "" && trimmed.length < 6) {
      setError("Enter the full recording reference (at least 6 characters), e.g. BAC-VID-2026-0922-01.");
      return;
    }

    if (!user) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      // Whether video is required is the configured rule (open item 6); only the reference is recorded here.
      if (trimmed === "" || trimmed === (opening.video.reference ?? "")) {
        onClose();
        return;
      }

      const outcome = await recordVideoReference(opening.activityId, trimmed);

      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }

      toast.success("Video evidence recorded");
      onClose();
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
          <Button onClick={() => void save()}>Save</Button>
        </>
      }
    >
      <div className="space-y-4">
        {opening.roster ? (
          <p className="text-sm text-slate-600">{opening.video.required ? "The configured rule requires this reference before the bids can be opened." : "The configured rule does not require video before the opening."}</p>
        ) : (
          <Checkbox
            label="Require a video evidence reference before the bids can be opened"
            description="Configurable setting — whether video is a blocking requirement is pending BRHMC (DR-6)."
            checked={required}
            onChange={(event) => setRequired(event.target.checked)}
          />
        )}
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
          <Badge tone="neutral">{opening.video.required ? "Required before opening" : "Optional"}</Badge>
          {opening.video.reference ? <StatusBadge label="Reference recorded" tone="success" /> : <StatusBadge label="No reference yet" tone={opening.video.required ? "warning" : "neutral"} />}
        </div>
        <p className="text-slate-700">{opening.video.reference ?? "No recording reference has been recorded."}</p>
        {opening.roster ? null : <SampleValueNote decision="video as blocking requirement or recorded evidence, DR-6" />}
      </div>
      {editing ? <VideoForm opening={opening} onClose={() => setEditing(false)} /> : null}
    </Card>
  );
}
