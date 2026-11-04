"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { routes } from "@/config/routes";
import { fileProtest } from "@/lib/api/procurement-commands";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY } from "@/mock/clock";
import { supplierName } from "@/mock/directory";
import { PROTEST_KIND_LABELS } from "@/mock/modules/bidding/constants";
import type { BidOpening, BidProtest, BidSubmission, ProtestKind } from "@/mock/modules/bidding/types";
import { actorOf, useSession } from "@/mock/session";
import { addBiddingRecord } from "../store-ops";

function nextReference(protests: BidProtest[], kind: ProtestKind): string {
  const prefix = `${kind === "protest" ? "PRT" : "MR"}-${DEMO_TODAY.slice(0, 4)}-`;
  const highest = protests.filter((item) => item.referenceNo.startsWith(prefix)).reduce((max, item) => Math.max(max, Number(item.referenceNo.slice(prefix.length)) || 0), 0);

  return `${prefix}${String(highest + 1).padStart(3, "0")}`;
}

interface Errors {
  activityId?: string;
  supplierId?: string;
  filedDate?: string;
  contested?: string;
  grounds?: string;
}

/** Record a protest or motion for reconsideration received by the BAC Secretariat. */
export function ProtestForm({
  openings,
  submissions,
  protests,
  onClose,
  onCreated,
}: {
  openings: BidOpening[];
  submissions: BidSubmission[];
  protests: BidProtest[];
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { user } = useSession();
  const toast = useToast();
  const eligible = openings.filter((opening) => opening.status === "opened").sort((a, b) => b.openingAt.localeCompare(a.openingAt));
  const [activityId, setActivityId] = useState(eligible[0]?.activityId ?? "");
  const [supplierId, setSupplierId] = useState("");
  const [kind, setKind] = useState<ProtestKind>("motion_for_reconsideration");
  const [filedDate, setFiledDate] = useState(DEMO_TODAY);
  const [filedTime, setFiledTime] = useState("09:00");
  const [contested, setContested] = useState("");
  const [grounds, setGrounds] = useState("");
  /** Connected mode: when the bidder received the decision it contests (IRR Sec. 83 counts from it). */
  const [notifiedOn, setNotifiedOn] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const bidders = submissions.filter((item) => item.activityId === activityId && item.status !== "withdrawn");

  function clear(field: keyof Errors) {
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function save() {
    const nextErrors: Errors = {};

    if (!activityId) nextErrors.activityId = "Choose the procurement the filing concerns.";
    if (!supplierId || !bidders.some((item) => item.supplierId === supplierId)) nextErrors.supplierId = "Choose the bidder who filed it.";
    // Connected mode records the filing as received when it is saved, so no date is entered.
    if (!PROCUREMENT_FROM_API && !/^\d{4}-\d{2}-\d{2}$/.test(filedDate)) nextErrors.filedDate = "Enter the date the filing was received.";
    else if (!PROCUREMENT_FROM_API && filedDate > DEMO_TODAY) nextErrors.filedDate = "The filing date cannot be in the future.";
    if (contested.trim().length < 10) nextErrors.contested = "State the decision being contested (at least 10 characters).";
    if (grounds.trim().length < 30) nextErrors.grounds = "Summarise the bidder's grounds (at least 30 characters).";

    if (Object.values(nextErrors).some(Boolean)) {
      setErrors(nextErrors);
      return;
    }

    const opening = eligible.find((item) => item.activityId === activityId);

    if (!user || !opening) {
      return;
    }

    if (PROCUREMENT_FROM_API) {
      // The backend numbers the filing and records it as received now; the award steps are blocked until it is resolved.
      const outcome = await fileProtest(activityId, { kind, supplierId, contestedDecision: contested.trim(), grounds: grounds.trim(), notifiedOn });

      if (!outcome.ok) {
        toast.error("Filing not recorded", outcome.error);
        return;
      }

      toast.success(`${PROTEST_KIND_LABELS[kind]} recorded`, "The award recommendation is blocked until it is resolved.");
      onClose();
      return;
    }

    const at = nowIso();
    const referenceNo = nextReference(protests, kind);
    const record: BidProtest = {
      id: newId("bpr"),
      status: "filed",
      referenceNo,
      kind,
      activityId,
      activityRef: opening.activityRef,
      title: opening.title,
      officeId: opening.officeId,
      supplierId,
      contestedDecision: contested.trim(),
      grounds: grounds.trim(),
      filedAt: `${filedDate}T${filedTime || "09:00"}:00+08:00`,
      receivedBy: user.name,
      documents: [],
      history: [
        {
          id: newId("his"),
          at,
          actorId: user.id,
          actorName: user.name,
          actorRole: user.primaryRole.name,
          action: `${PROTEST_KIND_LABELS[kind]} recorded`,
          toStatus: "filed",
          note: `Award recommendation for ${opening.activityRef} blocked until resolved.`,
        },
      ],
      createdAt: at,
      updatedAt: at,
    };

    addBiddingRecord("bidProtests", record, actorOf(user), `Recorded ${PROTEST_KIND_LABELS[kind].toLowerCase()} ${referenceNo} (${supplierName(supplierId)})`);
    addNotification({
      title: `${PROTEST_KIND_LABELS[kind]} filed — ${opening.activityRef}`,
      body: `${supplierName(supplierId)} filed ${referenceNo}. The award recommendation for this procurement is blocked until it is resolved.`,
      href: `${routes.protests}?id=${record.id}`,
      tone: "warning",
      module: "bidding",
      recipientRoleCodes: ["bac_chair", "legal_officer"],
    });
    toast.success(`${referenceNo} recorded`, "The BAC Chairperson has been notified.");
    onCreated(record.id);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record a protest or motion"
      description="Record the filing as received. The award recommendation for the procurement is blocked until the BAC resolves it."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Record filing</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Procurement" htmlFor="protest-activity" required error={errors.activityId} className="sm:col-span-2">
          <Select
            id="protest-activity"
            value={activityId}
            invalid={Boolean(errors.activityId)}
            placeholder="Choose a procurement with opened bids"
            onChange={(event) => {
              setActivityId(event.target.value);
              setSupplierId("");
              clear("activityId");
            }}
            options={eligible.map((opening) => ({ value: opening.activityId, label: `${opening.activityRef} — ${opening.title}` }))}
          />
        </Field>
        <Field label="Filed by" htmlFor="protest-supplier" required error={errors.supplierId}>
          <Select
            id="protest-supplier"
            value={supplierId}
            invalid={Boolean(errors.supplierId)}
            placeholder="Choose the bidder"
            onChange={(event) => {
              setSupplierId(event.target.value);
              clear("supplierId");
            }}
            options={bidders.map((item) => ({ value: item.supplierId, label: supplierName(item.supplierId) }))}
          />
        </Field>
        <Field label="Type" htmlFor="protest-kind" required>
          <Select
            id="protest-kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as ProtestKind)}
            options={(Object.keys(PROTEST_KIND_LABELS) as ProtestKind[]).map((value) => ({ value, label: PROTEST_KIND_LABELS[value] }))}
          />
        </Field>
        {PROCUREMENT_FROM_API ? null : (
          <Field label="Date received" htmlFor="protest-date" required error={errors.filedDate}>
            <Input
              id="protest-date"
              type="date"
              max={DEMO_TODAY}
              value={filedDate}
              invalid={Boolean(errors.filedDate)}
              onChange={(event) => {
                setFiledDate(event.target.value);
                clear("filedDate");
              }}
            />
          </Field>
        )}
        {PROCUREMENT_FROM_API ? (
          <Field
            label={kind === "protest" ? "Date the bidder received the BAC's denial" : "Date the bidder received the BAC decision"}
            htmlFor="protest-notified"
            required
            hint={kind === "protest" ? "A protest to the HoPE is filed within 7 calendar days of this date, after a denied request for reconsideration (IRR Sec. 83.2)." : "A request for reconsideration is filed within 3 calendar days of this date (IRR Sec. 83.1)."}
          >
            <Input id="protest-notified" type="date" max={DEMO_TODAY} value={notifiedOn} onChange={(event) => setNotifiedOn(event.target.value)} />
          </Field>
        ) : null}
        {PROCUREMENT_FROM_API ? null : (
          <Field label="Time received" htmlFor="protest-time">
            <Input id="protest-time" type="time" value={filedTime} onChange={(event) => setFiledTime(event.target.value)} />
          </Field>
        )}
        <Field label="Decision being contested" htmlFor="protest-contested" required error={errors.contested} className="sm:col-span-2" hint="For example: post-disqualification notice dated 7 Sep 2026">
          <Input
            id="protest-contested"
            value={contested}
            invalid={Boolean(errors.contested)}
            onChange={(event) => {
              setContested(event.target.value);
              clear("contested");
            }}
          />
        </Field>
        <Field label="Grounds stated by the bidder" htmlFor="protest-grounds" required error={errors.grounds} className="sm:col-span-2">
          <Textarea
            id="protest-grounds"
            rows={4}
            value={grounds}
            invalid={Boolean(errors.grounds)}
            onChange={(event) => {
              setGrounds(event.target.value);
              clear("grounds");
            }}
          />
        </Field>
        <p className="text-xs text-slate-500 sm:col-span-2">The reference number is assigned when you record the filing. Attach the filing itself from the record once saved.</p>
      </div>
    </Modal>
  );
}
