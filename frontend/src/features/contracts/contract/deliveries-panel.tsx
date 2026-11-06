"use client";

import { useState } from "react";
import { CheckCircle2, ClipboardCheck, FileText, PackagePlus, Truck, XCircle } from "lucide-react";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { KeyFigure } from "@/components/ui/data-display";
import { Alert, EmptyState, HelpDisclosure } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/format";
import { addNotification, newId, nowIso } from "@/mock/actions";
import { DEMO_TODAY, manilaDate } from "@/mock/clock";
import { useCollection } from "@/mock/hooks";
import { deliveryState, milestoneProgress, milestoneState, nextIarNumber, type DeliveryState } from "@/mock/modules/contracts/logic";
import type { Acceptance, Contract, Delivery, Inspection } from "@/mock/modules/contracts/types";
import { useSession } from "@/mock/session";
import { IarDocument } from "../letters";
import { PrintableSheet, PrintButton } from "../print";
import { DELIVERY_STATE, notFuture } from "../shared";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { decideAcceptance, recordDelivery, recordInspection } from "@/lib/api/procurement-commands";
import { changeContract, newDocument, withDocument } from "./contract-ops";

/** Milestones that can take a new delivery: nothing accepted and nothing waiting on inspection or a decision. */
const OPEN_FOR_DELIVERY = new Set(["replacement_due", "overdue", "due_soon", "upcoming"]);

const BEFORE_IMPLEMENTATION = new Set(["draft", "legal_review", "for_signature", "signed", "ntp_issued"]);

type Decision = "accepted" | "rejected";

function milestoneTitleOf(contract: Contract, delivery: Delivery): string {
  return contract.milestones.find((milestone) => milestone.id === delivery.milestoneId)?.title ?? "Deliverable";
}

function DeliveryItem({
  contract,
  delivery,
  canInspect,
  canDecide,
  onInspect,
  onDecide,
  onView,
}: {
  contract: Contract;
  delivery: Delivery;
  canInspect: boolean;
  canDecide: boolean;
  onInspect: () => void;
  onDecide: (decision: Decision) => void;
  onView: () => void;
}) {
  const state = deliveryState(delivery);
  const meta = DELIVERY_STATE[state];
  const replaced = delivery.replacesDeliveryId ? contract.deliveries.find((item) => item.id === delivery.replacesDeliveryId) : undefined;
  const inspection = delivery.inspection;
  const acceptance = delivery.acceptance;
  const conforming = inspection?.result === "conforming";
  const inspectNow = state === "for_inspection" && canInspect;
  const decideNow = state === "awaiting_decision" && canDecide;

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-slate-500">{milestoneTitleOf(contract, delivery)}</p>
          <p className="font-medium text-slate-900">{delivery.description}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            DR <span className="tabular-nums">{delivery.drNo}</span>
            {[delivery.quantity, `delivered ${formatDate(delivery.deliveredAt)}`, delivery.receivedByName ? `received by ${delivery.receivedByName}` : ""].filter(Boolean).map((part) => ` · ${part}`).join("")}
          </p>
          {replaced ? <p className="mt-0.5 text-xs text-slate-600">Replacement for rejected delivery DR {replaced.drNo}</p> : null}
        </div>
        <StatusBadge label={meta.label} tone={meta.tone} />
      </div>

      {inspection || acceptance ? (
        <div className="mt-3 space-y-1.5 border-l-2 border-slate-200 pl-3">
          {inspection ? (
            <>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="font-medium text-slate-800">
                  {inspection.iarNo ? <><span className="tabular-nums">{inspection.iarNo}</span> · </> : null}inspected {formatDate(inspection.inspectedAt)}{inspection.inspectorName ? ` by ${inspection.inspectorName}` : ""}
                </span>
                <StatusBadge label={conforming ? "Conforming" : "Deficient"} tone={conforming ? "success" : "danger"} />
              </div>
              <p className="text-xs text-slate-600">{inspection.findings}</p>
            </>
          ) : null}
          {acceptance ? (
            <p className={cn("text-xs", acceptance.decision === "accepted" ? "text-slate-600" : "text-red-700")}>
              {acceptance.decision === "accepted" ? "Accepted" : "Rejected"} {formatDateTime(acceptance.decidedAt)} by {acceptance.decidedByName}.
              {acceptance.reason ? <span className="mt-0.5 block">“{acceptance.reason}”</span> : null}
            </p>
          ) : null}
        </div>
      ) : null}

      {inspectNow || decideNow || inspection ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {inspectNow ? (
            <Button size="sm" icon={ClipboardCheck} onClick={onInspect}>
              Record inspection
            </Button>
          ) : null}
          {decideNow ? (
            <>
              <Button size="sm" icon={CheckCircle2} disabled={!conforming} title={conforming ? undefined : "A deficient deliverable cannot be accepted"} onClick={() => onDecide("accepted")}>
                Accept
              </Button>
              <Button size="sm" variant="danger-outline" icon={XCircle} onClick={() => onDecide("rejected")}>
                Reject
              </Button>
            </>
          ) : null}
          {inspection ? (
            <Button size="sm" variant="ghost" icon={FileText} onClick={onView}>
              View IAR
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function DeliveriesPanel({ contract }: { contract: Contract }) {
  const toast = useToast();
  const { user, can } = useSession();
  const contracts = useCollection<Contract>("contracts");
  const [recordOpen, setRecordOpen] = useState(false);
  const [inspecting, setInspecting] = useState<Delivery | null>(null);
  const [deciding, setDeciding] = useState<{ delivery: Delivery; decision: Decision } | null>(null);
  const [viewing, setViewing] = useState<Delivery | null>(null);

  const open = PROCUREMENT_FROM_API ? contract.status === "ntp_issued" || contract.status === "implementing" : contract.status === "implementing";
  const deliveries = [...contract.deliveries].sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt));
  const states = contract.deliveries.map(deliveryState);
  const count = (state: DeliveryState) => states.filter((item) => item === state).length;
  const usedIars = contracts.flatMap((item) => item.deliveries.map((delivery) => delivery.inspection?.iarNo).filter((value): value is string => Boolean(value)));

  async function decide(delivery: Delivery, decision: Decision, reason: string): Promise<string | void> {
    if (!user) return;

    if (decision === "accepted" && delivery.inspection?.result !== "conforming") {
      return "Only a deliverable with a conforming inspection can be accepted.";
    }

    if (PROCUREMENT_FROM_API) {
      const outcome = await decideAcceptance(delivery.id, decision, decision === "rejected" ? reason : undefined);

      if (!outcome.ok) {
        return outcome.error;
      }

      toast.success(decision === "accepted" ? "Delivery accepted" : "Delivery rejected", decision === "accepted" ? "Accounting can record the billing." : "The rejection and its reason stay on file.");
      return;
    }

    const title = milestoneTitleOf(contract, delivery);
    const acceptance: Acceptance = { decision, decidedAt: nowIso(), decidedByName: user.name, reason: decision === "rejected" ? reason : undefined };

    changeContract(
      contract,
      user,
      (record) => ({ deliveries: record.deliveries.map((item) => (item.id === delivery.id ? { ...item, acceptance } : item)) }),
      `${decision === "accepted" ? "Accepted" : "Rejected"} delivery ${delivery.drNo} on ${contract.number}`,
      {
        action: `${decision === "accepted" ? "Accepted" : "Rejected"} delivery ${delivery.drNo}`,
        note: decision === "accepted" ? `${delivery.inspection?.iarNo ?? "IAR"} — ${title}.` : undefined,
        reason: decision === "rejected" ? reason : undefined,
        auditAction: `contracts.acceptance.${decision}`,
      },
    );

    if (decision === "rejected") {
      addNotification({
        title: "Deliverable rejected — replacement due",
        body: `${contract.number} · ${title} (DR ${delivery.drNo}) was rejected: ${reason}`,
        href: `${routes.contract(contract.id)}?tab=deliveries`,
        module: "contracts",
        recipientRoleCodes: ["procurement_officer"],
        tone: "danger",
      });
      toast.success("Delivery rejected", "The supplier must replace the deliverable. The rejection and its reason stay on file.");
      return;
    }

    addNotification({
      title: "Deliverable accepted — record the billing",
      body: `${contract.number} · ${title} (DR ${delivery.drNo}, ${delivery.inspection?.iarNo ?? "IAR"}) was accepted.`,
      href: `${routes.contract(contract.id)}?tab=payments`,
      module: "contracts",
      recipientRoleCodes: ["accountant"],
      tone: "info",
    });

    const after = milestoneProgress({ ...contract, deliveries: contract.deliveries.map((item) => (item.id === delivery.id ? { ...item, acceptance } : item)) });

    if (after.total > 0 && after.accepted === after.total) {
      addNotification({
        title: "Every milestone accepted — record completion",
        body: `${contract.number} — ${contract.title}. Every deliverable is accepted; completion can now be recorded.`,
        href: routes.contract(contract.id),
        module: "contracts",
        recipientRoleCodes: ["procurement_officer"],
        tone: "success",
      });
      toast.success("Delivery accepted", "Every milestone is now accepted. The Procurement Unit can record completion.");
    } else {
      toast.success("Delivery accepted", "Accounting has been notified to record the billing.");
    }
  }

  return (
    <Card
      title="Deliveries and inspection"
      actions={
        open && can("contract.delivery.record") ? (
          <Button size="sm" variant="secondary" icon={PackagePlus} onClick={() => setRecordOpen(true)}>
            Record delivery
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KeyFigure label="For inspection" value={count("for_inspection")} />
          <KeyFigure label="Decision pending" value={count("awaiting_decision")} />
          <KeyFigure label="Accepted" value={count("accepted")} />
          <KeyFigure label="Rejected" value={count("rejected")} tone={count("rejected") > 0 ? "danger" : "neutral"} />
        </div>

        {PROCUREMENT_FROM_API ? (
          !open && BEFORE_IMPLEMENTATION.has(contract.status) ? (
            <Alert tone="info" title="Deliveries open when the Notice to Proceed is issued">
              The first delivery recorded after the Notice to Proceed starts implementation.
            </Alert>
          ) : null
        ) : BEFORE_IMPLEMENTATION.has(contract.status) ? (
          <Alert tone="info" title="Deliveries open when implementation starts">
            Implementation starts after the supplier&apos;s receipt of the Notice to Proceed is recorded.
          </Alert>
        ) : null}

        {deliveries.length === 0 ? (
          <EmptyState icon={Truck} title="No deliveries recorded yet" description="Deliveries received against the milestones appear here with their inspection and acceptance." compact />
        ) : (
          <ul className="divide-y divide-slate-100">
            {deliveries.map((delivery) => (
              <DeliveryItem
                key={delivery.id}
                contract={contract}
                delivery={delivery}
                canInspect={open && can("contract.inspection.record")}
                canDecide={open && can("contract.acceptance.decide")}
                onInspect={() => setInspecting(delivery)}
                onDecide={(decision) => setDeciding({ delivery, decision })}
                onView={() => setViewing(delivery)}
              />
            ))}
          </ul>
        )}

        <HelpDisclosure title="How deliveries are inspected and accepted">
          Every delivery is inspected and recorded on an Inspection and Acceptance Report (IAR) before it is accepted or rejected. A rejected delivery is replaced by a new delivery; the rejection
          is never overwritten.
        </HelpDisclosure>
      </div>

      {recordOpen ? <RecordDeliveryModal contract={contract} onClose={() => setRecordOpen(false)} /> : null}
      {inspecting ? (
        <InspectionModal contract={contract} delivery={inspecting} suggestedIar={nextIarNumber(contracts)} usedIars={usedIars} onClose={() => setInspecting(null)} />
      ) : null}
      {viewing ? <IarModal contract={contract} delivery={viewing} onClose={() => setViewing(null)} /> : null}

      <ConfirmDialog
        open={deciding !== null}
        onClose={() => setDeciding(null)}
        title={deciding?.decision === "rejected" ? "Reject this deliverable?" : "Accept this deliverable?"}
        message={
          deciding
            ? deciding.decision === "accepted"
              ? `You accept DR ${deciding.delivery.drNo} for “${milestoneTitleOf(contract, deciding.delivery)}” on the basis of ${deciding.delivery.inspection?.iarNo ?? "the IAR"}. Accounting is notified to record the billing.`
              : `DR ${deciding.delivery.drNo} is rejected and the supplier must replace it. Your reason is recorded permanently.`
            : undefined
        }
        confirmLabel={deciding?.decision === "rejected" ? "Reject deliverable" : "Accept deliverable"}
        tone={deciding?.decision === "rejected" ? "danger" : "primary"}
        requireReason={deciding?.decision === "rejected"}
        reasonLabel="Reason for rejection"
        onConfirm={({ reason }) => (deciding ? decide(deciding.delivery, deciding.decision, reason) : undefined)}
      />
    </Card>
  );
}

type DeliveryErrors = Partial<Record<"milestone" | "drNo" | "date" | "description" | "quantity" | "receivedBy", string>>;

function RecordDeliveryModal({ contract, onClose }: { contract: Contract; onClose: () => void }) {
  const toast = useToast();
  const { user } = useSession();
  const options = contract.milestones.filter((milestone) => OPEN_FOR_DELIVERY.has(milestoneState(contract, milestone))).sort((a, b) => a.sequence - b.sequence);
  const [milestoneId, setMilestoneId] = useState(options[0]?.id ?? "");
  const [drNo, setDrNo] = useState("");
  const [date, setDate] = useState(DEMO_TODAY);
  const [description, setDescription] = useState(options[0]?.deliverable ?? "");
  const [quantity, setQuantity] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [errors, setErrors] = useState<DeliveryErrors>({});

  const selected = contract.milestones.find((milestone) => milestone.id === milestoneId);
  const rejected = contract.deliveries
    .filter((delivery) => delivery.milestoneId === milestoneId && deliveryState(delivery) === "rejected")
    .sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt))[0];
  const earliest = (contract.startDate ?? contract.ntp?.receivedAt ?? "").slice(0, 10);

  function chooseMilestone(id: string) {
    setMilestoneId(id);
    setDescription(contract.milestones.find((milestone) => milestone.id === id)?.deliverable ?? "");
  }

  async function submit() {
    if (!user || !selected) return;

    const next: DeliveryErrors = {};

    if (drNo.trim().length < 4) next.drNo = "Enter the supplier's delivery receipt number.";
    if (!notFuture(date) || (earliest && date < earliest)) next.date = earliest ? `Enter a date from ${formatDate(earliest)} up to today.` : "Enter the delivery date (not in the future).";
    if (description.trim().length < 10) next.description = "Describe what was delivered (at least 10 characters).";
    if (quantity.trim().length < 2) next.quantity = "Enter the quantity received, e.g. 120 cylinders.";
    if (receivedBy.trim().length < 3) next.receivedBy = "Enter who received the delivery.";

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      // The backend keeps the receipt, date and description; quantity and receiver are part of the description.
      const outcome = await recordDelivery(contract.id, {
        milestoneId,
        reference: drNo.trim(),
        deliveredOn: date,
        description: `${description.trim()} · Quantity: ${quantity.trim()} · Received by ${receivedBy.trim()}`,
      });

      if (!outcome.ok) {
        toast.error("Delivery not recorded", outcome.error);
        return;
      }

      toast.success("Delivery recorded", "It waits for inspection.");
      onClose();
      return;
    }

    const delivery: Delivery = {
      id: newId("dl"),
      milestoneId,
      drNo: drNo.trim(),
      deliveredAt: date,
      description: description.trim(),
      quantity: quantity.trim(),
      receivedByName: receivedBy.trim(),
      recordedByName: user.name,
      replacesDeliveryId: rejected?.id,
      inspection: null,
      acceptance: null,
    };

    changeContract(contract, user, (record) => ({ deliveries: [...record.deliveries, delivery] }), `Recorded delivery ${delivery.drNo} under ${contract.number}`, {
      action: `Recorded delivery ${delivery.drNo}`,
      note: `${selected.title}${rejected ? ` — replacement for rejected delivery ${rejected.drNo}` : ""}; awaiting inspection.`,
      auditAction: "contracts.delivery.recorded",
    });
    addNotification({
      title: "Delivery awaiting inspection",
      body: `${contract.number} · ${selected.title} (DR ${delivery.drNo}) was received and is waiting for inspection.`,
      href: `${routes.contract(contract.id)}?tab=deliveries`,
      module: "contracts",
      recipientRoleCodes: ["inspection_officer"],
      tone: "info",
    });
    toast.success("Delivery recorded", "The inspection officer has been notified.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Record delivery"
      description={`${contract.number} · deliveries are inspected before acceptance`}
      footer={
        options.length > 0 ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button icon={PackagePlus} onClick={() => void submit()}>
              Record delivery
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      {options.length === 0 ? (
        <EmptyState icon={Truck} title="No milestone is open for delivery" description="Every milestone already has an accepted deliverable or one waiting for inspection." compact />
      ) : (
        <div className="space-y-4">
          <Field label="Milestone" htmlFor="dl-milestone" required error={errors.milestone}>
            <Select
              id="dl-milestone"
              value={milestoneId}
              onChange={(event) => chooseMilestone(event.target.value)}
              options={options.map((milestone) => ({ value: milestone.id, label: `${milestone.sequence}. ${milestone.title} — due ${formatDate(milestone.dueDate)}` }))}
            />
          </Field>
          {rejected ? (
            <Alert tone="warning" title="Replacement delivery">
              This delivery replaces DR {rejected.drNo}, which was rejected on {formatDate(rejected.acceptance?.decidedAt)}.
            </Alert>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Delivery receipt no." htmlFor="dl-dr" required error={errors.drNo}>
              <Input id="dl-dr" value={drNo} invalid={Boolean(errors.drNo)} placeholder="e.g. AOX-DR-26-1180" onChange={(event) => setDrNo(event.target.value)} />
            </Field>
            <Field label="Date delivered" htmlFor="dl-date" required error={errors.date}>
              <Input id="dl-date" type="date" value={date} invalid={Boolean(errors.date)} onChange={(event) => setDate(event.target.value)} />
            </Field>
            <Field label="Quantity received" htmlFor="dl-qty" required error={errors.quantity}>
              <Input id="dl-qty" value={quantity} invalid={Boolean(errors.quantity)} placeholder="e.g. 8,300 L liquid oxygen · 120 cylinders" onChange={(event) => setQuantity(event.target.value)} />
            </Field>
            <Field label="Received by" htmlFor="dl-by" required error={errors.receivedBy}>
              <Input id="dl-by" value={receivedBy} invalid={Boolean(errors.receivedBy)} placeholder="Name of the receiving staff" onChange={(event) => setReceivedBy(event.target.value)} />
            </Field>
          </div>
          <Field label="Description" htmlFor="dl-desc" required error={errors.description}>
            <Textarea id="dl-desc" rows={2} value={description} invalid={Boolean(errors.description)} onChange={(event) => setDescription(event.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  );
}

type InspectionErrors = Partial<Record<"iar" | "date" | "findings", string>>;

function InspectionModal({
  contract,
  delivery,
  suggestedIar,
  usedIars,
  onClose,
}: {
  contract: Contract;
  delivery: Delivery;
  suggestedIar: string;
  usedIars: string[];
  onClose: () => void;
}) {
  const toast = useToast();
  const { user } = useSession();
  const [iarNo, setIarNo] = useState(suggestedIar);
  const [date, setDate] = useState(DEMO_TODAY);
  const [result, setResult] = useState<Inspection["result"]>("conforming");
  const [findings, setFindings] = useState("");
  const [errors, setErrors] = useState<InspectionErrors>({});
  const title = milestoneTitleOf(contract, delivery);
  const deliveredOn = manilaDate(delivery.deliveredAt);

  async function submit() {
    if (!user) return;

    const next: InspectionErrors = {};
    const iar = iarNo.trim().toUpperCase();

    // Connected mode: the IAR number is part of the recorded findings; its series is not configured.
    if (PROCUREMENT_FROM_API) {
      if (iar.length < 3) next.iar = "Enter the Inspection and Acceptance Report number.";
    } else if (!/^IAR-\d{4}-\d{3,5}$/.test(iar)) next.iar = "Use the IAR series, e.g. IAR-2026-0230.";
    else if (usedIars.includes(iar)) next.iar = "This IAR number is already used.";
    if (!notFuture(date) || date < deliveredOn) next.date = `Enter a date from ${formatDate(deliveredOn)} up to today.`;
    if (findings.trim().length < 15) next.findings = "Record what was checked and found (at least 15 characters).";

    setErrors(next);

    if (Object.keys(next).length > 0) return;

    if (PROCUREMENT_FROM_API) {
      const outcome = await recordInspection(delivery.id, { result: result === "conforming" ? "passed" : "failed", findings: `${iar}: ${findings.trim()}`, inspectedOn: date });

      if (!outcome.ok) {
        toast.error("Inspection not recorded", outcome.error);
        return;
      }

      toast.success("Inspection recorded", result === "conforming" ? "Record the acceptance decision next." : "The deliverable is deficient: reject it with a reason so the supplier replaces it.");
      onClose();
      return;
    }

    const inspection: Inspection = { iarNo: iar, inspectedAt: date, inspectorName: user.name, result, findings: findings.trim() };
    const document = newDocument(`${iar} — ${title}.pdf`, "Inspection and Acceptance Report", user);

    changeContract(
      contract,
      user,
      (record) => ({
        deliveries: record.deliveries.map((item) => (item.id === delivery.id ? { ...item, inspection } : item)),
        documents: withDocument(record.documents, document),
      }),
      `Recorded inspection ${iar} for delivery ${delivery.drNo} on ${contract.number}`,
      { action: `Recorded inspection ${iar} (${result === "conforming" ? "conforming" : "deficient"})`, note: inspection.findings, auditAction: "contracts.inspection.recorded" },
    );
    toast.success("Inspection recorded", result === "conforming" ? "Record the acceptance decision next." : "The deliverable is deficient: reject it with a reason so the supplier replaces it.");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Record inspection"
      description={`DR ${delivery.drNo} · ${title}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={ClipboardCheck} onClick={() => void submit()}>
            Record inspection
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {[delivery.description, delivery.quantity, `delivered ${formatDate(delivery.deliveredAt)}`, delivery.receivedByName ? `received by ${delivery.receivedByName}` : ""].filter(Boolean).join(" · ")}
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="IAR no." htmlFor="iar-no" required error={errors.iar}>
            <Input id="iar-no" value={iarNo} invalid={Boolean(errors.iar)} onChange={(event) => setIarNo(event.target.value)} />
          </Field>
          <Field label="Date inspected" htmlFor="iar-date" required error={errors.date}>
            <Input id="iar-date" type="date" value={date} invalid={Boolean(errors.date)} onChange={(event) => setDate(event.target.value)} />
          </Field>
          <Field label="Result" htmlFor="iar-result" required>
            <Select
              id="iar-result"
              value={result}
              onChange={(event) => setResult(event.target.value as Inspection["result"])}
              options={[
                { value: "conforming", label: "Conforming" },
                { value: "deficient", label: "Deficient" },
              ]}
            />
          </Field>
        </div>
        <Field label="Findings" htmlFor="iar-findings" required error={errors.findings}>
          <Textarea
            id="iar-findings"
            rows={3}
            value={findings}
            invalid={Boolean(errors.findings)}
            placeholder="Quantities, specifications, certificates and lot numbers checked, and what was found."
            onChange={(event) => setFindings(event.target.value)}
          />
        </Field>
      </div>
    </Modal>
  );
}

function IarModal({ contract, delivery, onClose }: { contract: Contract; delivery: Delivery; onClose: () => void }) {
  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={`Inspection and Acceptance Report ${delivery.inspection?.iarNo ?? ""}`}
      description={`DR ${delivery.drNo} · ${milestoneTitleOf(contract, delivery)}`}
      footer={
        <>
          <PrintButton label="Print IAR" />
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <PrintableSheet>
        <IarDocument contract={contract} delivery={delivery} milestoneTitle={milestoneTitleOf(contract, delivery)} />
      </PrintableSheet>
    </Modal>
  );
}
