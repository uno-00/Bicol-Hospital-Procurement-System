"use client";

import Link from "next/link";
import { ArrowRight, Banknote, ClipboardCheck, Gavel, Truck } from "lucide-react";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { routes } from "@/config/routes";
import { DELIVERY_STATE, MILESTONE_STATE } from "@/features/contracts/shared";
import type { DashboardWidget } from "@/features/dashboard/types";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatMoneyCompact } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { PAYMENT_STATUS } from "@/mock/modules/contracts/config";
import {
  acceptedDeliveriesWithoutPayment,
  allSignaturesDone,
  counterpartSignaturesDone,
  deliveriesToInspect,
  deliveryState,
  milestoneProgress,
  milestoneState,
  nextMilestone,
  paymentsPending,
  securityValidated,
} from "@/mock/modules/contracts/logic";
import type { Award, Contract } from "@/mock/modules/contracts/types";
import { awardGateBlocker } from "@/mock/modules/contracts/workflows";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";
import type { Tone } from "@/mock/types";

/** Dashboard cards contributed by the Award & Contracts module. */

function ViewAll({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
      {label} <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}

interface DecisionItem {
  key: string;
  kind: string;
  title: string;
  detail: string;
  href: string;
  ready: boolean;
  hint?: string;
}

/** HoPE: awards to decide, Notices of Award to issue, contracts to sign and Notices to Proceed to issue. */
function AwaitingDecision() {
  const { user, can } = useSession();
  const awards = useCollection<Award>("awards");
  const contracts = useCollection<Contract>("contracts");

  if (!user) {
    return null;
  }

  const items: DecisionItem[] = [];

  for (const award of awards) {
    if (!canSeeOffice(user, award.officeId)) continue;

    const detail = `${award.number} · ${supplierName(award.supplierId)} · ${formatMoney(award.amount)}`;

    if (award.status === "recommended" && can("award.decision.approve")) {
      const blocker = awardGateBlocker(award);

      items.push({ key: `approve-${award.id}`, kind: "Award to decide", title: award.title, detail, href: routes.award(award.id), ready: blocker === null, hint: blocker ?? undefined });
    }

    if (award.status === "approved" && can("award.noa.issue")) {
      items.push({ key: `noa-${award.id}`, kind: "Notice of Award to issue", title: award.title, detail, href: routes.award(award.id), ready: true });
    }
  }

  for (const contract of contracts) {
    if (!canSeeOffice(user, contract.officeId)) continue;

    const detail = `${contract.number} · ${supplierName(contract.supplierId)} · ${formatMoney(contract.amount)}`;

    if (contract.status === "for_signature" && can("contract.sign")) {
      const ready = counterpartSignaturesDone(contract);

      items.push({
        key: `sign-${contract.id}`,
        kind: "Contract to sign",
        title: contract.title,
        detail,
        href: `${routes.contract(contract.id)}?tab=signatures`,
        ready,
        hint: ready ? undefined : "Waiting for the supplier's and the end-user head's signatures.",
      });
    }

    if (contract.status === "signed" && can("contract.ntp.issue")) {
      const ready = allSignaturesDone(contract) && securityValidated(contract);

      items.push({
        key: `ntp-${contract.id}`,
        kind: "Notice to Proceed to issue",
        title: contract.title,
        detail,
        href: `${routes.contract(contract.id)}?tab=ntp`,
        ready,
        hint: ready ? undefined : "Waiting for the performance security to be validated.",
      });
    }
  }

  return (
    <Card
      title="Awaiting your decision"
      description="Awards, contract signatures and Notices to Proceed. The system checks the gates; you decide."
      icon={Gavel}
      padded={false}
      actions={<ViewAll href={routes.workQueue} label="Work queue" />}
    >
      {items.length === 0 ? (
        <EmptyState icon={Gavel} title="Nothing awaiting your decision" description="Award recommendations, contracts to sign and Notices to Proceed appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.key}>
              <Link href={item.href} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{item.kind}</p>
                  <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-500">{item.detail}</p>
                  {item.hint ? <p className="mt-0.5 line-clamp-2 text-xs text-amber-700">{item.hint}</p> : null}
                </div>
                <StatusBadge label={item.ready ? "Ready for you" : "Gate pending"} tone={item.ready ? "success" : "warning"} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Inspection & Property: deliveries waiting for inspection or an acceptance decision. */
function DeliveriesToInspect() {
  const { user } = useSession();
  const contracts = useCollection<Contract>("contracts");

  if (!user) {
    return null;
  }

  const rows = contracts
    .filter((contract) => canSeeOffice(user, contract.officeId))
    .flatMap((contract) =>
      deliveriesToInspect(contract).map((delivery) => ({ contract, delivery, milestone: contract.milestones.find((milestone) => milestone.id === delivery.milestoneId) })),
    )
    .sort((a, b) => a.delivery.deliveredAt.localeCompare(b.delivery.deliveredAt));

  return (
    <Card title="Deliveries to inspect" description="Received deliveries waiting for inspection or an acceptance decision." icon={ClipboardCheck} padded={false} actions={<ViewAll href={routes.contracts} label="All contracts" />}>
      {rows.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="No delivery waiting" description="Deliveries recorded against contract milestones appear here until they are accepted or rejected." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map(({ contract, delivery, milestone }) => {
            const meta = DELIVERY_STATE[deliveryState(delivery)];
            const waiting = -daysFromToday(delivery.deliveredAt);

            return (
              <li key={delivery.id}>
                <Link href={`${routes.contract(contract.id)}?tab=deliveries`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs text-slate-500">
                      DR {delivery.drNo} · {contract.number}
                    </p>
                    <p className="truncate text-sm font-medium text-slate-900">{milestone?.title ?? delivery.description}</p>
                    <p className="text-xs text-slate-500">
                      {supplierName(contract.supplierId)} · delivered {formatDate(delivery.deliveredAt)}
                      {waiting > 0 ? ` · waiting ${waiting} day${waiting === 1 ? "" : "s"}` : " · today"}
                    </p>
                  </div>
                  <StatusBadge label={meta.label} tone={meta.tone} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

interface PaymentRow {
  key: string;
  contract: Contract;
  title: string;
  detail: string;
  amount: string;
  label: string;
  tone: Tone;
}

/** Accounting: accepted deliverables to bill and payment statuses to update. */
function PaymentsToRecord() {
  const { user } = useSession();
  const contracts = useCollection<Contract>("contracts");

  if (!user) {
    return null;
  }

  const visible = contracts.filter((contract) => canSeeOffice(user, contract.officeId) && contract.status !== "closed");
  const rows: PaymentRow[] = [];

  for (const contract of visible) {
    for (const delivery of acceptedDeliveriesWithoutPayment(contract)) {
      const milestone = contract.milestones.find((item) => item.id === delivery.milestoneId);

      rows.push({
        key: `bill-${delivery.id}`,
        contract,
        title: milestone?.title ?? delivery.description,
        detail: `${contract.number} · accepted ${formatDate(delivery.acceptance?.decidedAt)} · ${delivery.inspection?.iarNo ?? `DR ${delivery.drNo}`}`,
        amount: milestone?.amount ?? "0.00",
        label: "Billing to record",
        tone: "warning",
      });
    }

    for (const payment of paymentsPending(contract)) {
      const delivery = contract.deliveries.find((item) => item.id === payment.deliveryId);
      const milestone = delivery ? contract.milestones.find((item) => item.id === delivery.milestoneId) : undefined;

      rows.push({
        key: `pay-${payment.id}`,
        contract,
        title: milestone?.title ?? `Billing ${payment.billingRef}`,
        detail: `${contract.number} · billing ${payment.billingRef}${payment.dvNo ? ` · ${payment.dvNo}` : ""}`,
        amount: payment.amount,
        label: PAYMENT_STATUS[payment.status].label,
        tone: PAYMENT_STATUS[payment.status].tone,
      });
    }
  }

  const total = sumAmounts(rows.map((row) => row.amount));

  return (
    <Card title="Payments to record" description="Accepted deliverables to bill and payment statuses to update." icon={Banknote} padded={false} actions={<ViewAll href={routes.contracts} label="All contracts" />}>
      <div className="space-y-1 border-b border-slate-100 px-5 py-3">
        <p className="flex items-baseline gap-2">
          <span className="text-2xl font-semibold tabular-nums text-slate-900">{rows.length}</span>
          <span className="text-sm text-slate-500">item{rows.length === 1 ? "" : "s"} · {formatMoneyCompact(total)}</span>
        </p>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <MockBadge>Recorded by Accounting</MockBadge> The system does not disburse or confirm bank payment.
        </p>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Banknote} title="Nothing to record" description="Accepted deliverables and billings still in process appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((row) => (
            <li key={row.key}>
              <Link href={`${routes.contract(row.contract.id)}?tab=payments`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{row.title}</p>
                  <p className="text-xs text-slate-500">{row.detail}</p>
                </div>
                <span className="text-sm font-medium tabular-nums text-slate-900">{formatMoney(row.amount)}</span>
                <StatusBadge label={row.label} tone={row.tone} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const TRACKED_STATES = new Set(["ntp_issued", "implementing", "completed"]);

function followUpOf(contract: Contract): string | null {
  if (contract.status === "ntp_issued") {
    return contract.ntp?.receivedAt ? "Start implementation" : "Record the supplier's receipt of the NTP";
  }

  if (contract.status === "completed") {
    return contract.rating ? "Complete the close-out checklist" : "Awaiting the supplier rating, then close-out";
  }

  return null;
}

/** Procurement Unit: contracts from NTP to close-out, with progress and the next milestone. */
function ContractsInImplementation() {
  const { user } = useSession();
  const contracts = useCollection<Contract>("contracts");

  if (!user) {
    return null;
  }

  const rows = contracts.filter((contract) => canSeeOffice(user, contract.officeId) && TRACKED_STATES.has(contract.status)).sort((a, b) => a.completionDate.localeCompare(b.completionDate));
  const value = sumAmounts(rows.map((contract) => contract.amount));

  return (
    <Card title="Contracts in implementation" description="Progress against the delivery schedule, the next milestone and follow-ups." icon={Truck} padded={false} actions={<ViewAll href={routes.contracts} label="All contracts" />}>
      <div className="flex items-baseline gap-2 border-b border-slate-100 px-5 py-4">
        <span className="text-3xl font-semibold tabular-nums text-slate-900">{rows.length}</span>
        <span className="text-sm text-slate-500">
          contract{rows.length === 1 ? "" : "s"} · {formatMoneyCompact(value)} from NTP to close-out
        </span>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Truck} title="No contract in implementation" description="Contracts appear here once the Notice to Proceed is issued." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((contract) => {
            const progress = milestoneProgress(contract);
            const next = nextMilestone(contract);
            const nextMeta = next ? MILESTONE_STATE[milestoneState(contract, next)] : null;
            const followUp = followUpOf(contract);

            return (
              <li key={contract.id}>
                <Link href={routes.contract(contract.id)} className="block px-5 py-3.5 hover:bg-slate-50">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs text-slate-500">
                        {contract.number} · {supplierName(contract.supplierId)}
                      </p>
                      <p className="truncate text-sm font-medium text-slate-900">{contract.title}</p>
                    </div>
                    {nextMeta ? <StatusBadge label={nextMeta.label} tone={nextMeta.tone} /> : null}
                  </div>
                  <div className="mt-2">
                    <ProgressBar value={progress.percent} tone={progress.percent === 100 ? "success" : "brand"} label={`${contract.number} progress`} />
                  </div>
                  <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {progress.accepted} of {progress.total} milestones accepted
                    </span>
                    <span>{next ? `Next: ${next.title} · due ${formatDate(next.dueDate)}` : `Completion ${formatDate(contract.completedAt ?? contract.completionDate)}`}</span>
                  </div>
                  {followUp ? <p className="mt-1 text-xs font-medium text-brand-700">{followUp}</p> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export const contractsWidgets: DashboardWidget[] = [
  {
    id: "contracts-awaiting-decision",
    title: "Awaiting your decision",
    anyPermission: ["award.decision.approve", "award.noa.issue", "contract.sign", "contract.ntp.issue"],
    size: "half",
    order: 50,
    Component: AwaitingDecision,
  },
  { id: "contracts-deliveries-to-inspect", title: "Deliveries to inspect", anyPermission: ["contract.inspection.record", "contract.acceptance.decide"], size: "half", order: 51, Component: DeliveriesToInspect },
  { id: "contracts-payments-to-record", title: "Payments to record", anyPermission: ["contract.payment.track"], size: "half", order: 52, Component: PaymentsToRecord },
  { id: "contracts-in-implementation", title: "Contracts in implementation", anyPermission: ["contract.milestone.manage"], size: "half", order: 53, Component: ContractsInImplementation },
];
