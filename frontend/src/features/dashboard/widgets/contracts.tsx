"use client";

import Link from "next/link";
import { Banknote, ClipboardCheck, Truck } from "lucide-react";
import { MockBadge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, ProgressBar } from "@/components/ui/feedback";
import { TextLink } from "@/components/ui/text-link";
import { routes } from "@/config/routes";
import { DELIVERY_STATE, MILESTONE_STATE } from "@/features/contracts/shared";
import type { DashboardWidget } from "@/features/dashboard/types";
import { CardSummary, ROW_LINK } from "@/features/dashboard/ui";
import { sumAmounts } from "@/lib/decimal";
import { formatDate, formatMoney, formatMoneyCompact } from "@/lib/format";
import { daysFromToday } from "@/mock/clock";
import { supplierName } from "@/mock/directory";
import { useCollection } from "@/mock/hooks";
import { PAYMENT_STATUS } from "@/mock/modules/contracts/config";
import { acceptedDeliveriesWithoutPayment, deliveriesToInspect, deliveryState, milestoneProgress, milestoneState, nextMilestone, paymentsPending } from "@/mock/modules/contracts/logic";
import type { Contract } from "@/mock/modules/contracts/types";
import { canSeeOffice } from "@/mock/people";
import { useSession } from "@/mock/session";
import type { Tone } from "@/mock/types";

/**
 * Dashboard cards contributed by the Award & Contracts module. Awards, signatures
 * and Notices to Proceed waiting on the HoPE are in the work queue.
 */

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
    <Card
      title="Deliveries to inspect"
      padded={false}
      actions={
        <TextLink href={routes.contracts} arrow>
          All contracts
        </TextLink>
      }
    >
      {rows.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="No delivery waiting" description="Deliveries recorded against contract milestones appear here until they are accepted or rejected." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map(({ contract, delivery, milestone }) => {
            const meta = DELIVERY_STATE[deliveryState(delivery)];
            const waiting = -daysFromToday(delivery.deliveredAt);

            return (
              <li key={delivery.id}>
                <Link href={`${routes.contract(contract.id)}?tab=deliveries`} className={ROW_LINK}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs tabular-nums text-slate-500">
                      DR {delivery.drNo} · {contract.number}
                    </span>
                    <span className="block truncate text-sm font-medium text-slate-900">{milestone?.title ?? delivery.description}</span>
                    <span className="block text-xs text-slate-500">
                      {supplierName(contract.supplierId)} · delivered {formatDate(delivery.deliveredAt)}
                      {waiting > 0 ? ` · waiting ${waiting} day${waiting === 1 ? "" : "s"}` : " · today"}
                    </span>
                  </span>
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
        tone: "info",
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
    <Card
      title="Payments to record"
      description="The system does not disburse or confirm bank payment."
      padded={false}
      actions={
        <TextLink href={routes.contracts} arrow>
          All contracts
        </TextLink>
      }
    >
      <CardSummary value={rows.length} aside={<MockBadge>Recorded by Accounting</MockBadge>}>
        item{rows.length === 1 ? "" : "s"} · {formatMoneyCompact(total)}
      </CardSummary>
      {rows.length === 0 ? (
        <EmptyState icon={Banknote} title="Nothing to record" description="Accepted deliverables and billings still in process appear here." compact />
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((row) => (
            <li key={row.key}>
              <Link href={`${routes.contract(row.contract.id)}?tab=payments`} className={ROW_LINK}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{row.title}</span>
                  <span className="block text-xs tabular-nums text-slate-500">{row.detail}</span>
                </span>
                <StatusBadge label={row.label} tone={row.tone} />
                <span className="text-sm font-medium tabular-nums text-slate-900">{formatMoney(row.amount)}</span>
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
    <Card
      title="Contracts in implementation"
      padded={false}
      actions={
        <TextLink href={routes.contracts} arrow>
          All contracts
        </TextLink>
      }
    >
      <CardSummary value={rows.length}>
        contract{rows.length === 1 ? "" : "s"} · {formatMoneyCompact(value)} from NTP to close-out
      </CardSummary>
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
                <Link href={routes.contract(contract.id)} className="row-link block px-5 py-3">
                  <span className="flex flex-wrap items-start justify-between gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs tabular-nums text-slate-500">
                        {contract.number} · {supplierName(contract.supplierId)}
                      </span>
                      <span className="block truncate text-sm font-medium text-slate-900">{contract.title}</span>
                    </span>
                    {nextMeta ? <StatusBadge label={nextMeta.label} tone={nextMeta.tone} /> : null}
                  </span>
                  <ProgressBar
                    className="mt-2"
                    value={progress.percent}
                    tone={progress.percent === 100 ? "success" : "brand"}
                    label={`${progress.accepted} of ${progress.total} milestones accepted`}
                  />
                  <span className="mt-1 block text-xs text-slate-500">
                    {next ? `Next: ${next.title} · due ${formatDate(next.dueDate)}` : `Completion ${formatDate(contract.completedAt ?? contract.completionDate)}`}
                  </span>
                  {followUp ? <span className="mt-1 block text-xs font-medium text-slate-700">{followUp}</span> : null}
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
  { id: "contracts-deliveries-to-inspect", title: "Deliveries to inspect", anyPermission: ["contract.inspection.record", "contract.acceptance.decide"], column: "main", order: 51, Component: DeliveriesToInspect },
  { id: "contracts-payments-to-record", title: "Payments to record", anyPermission: ["contract.payment.track"], column: "main", order: 52, Component: PaymentsToRecord },
  { id: "contracts-in-implementation", title: "Contracts in implementation", anyPermission: ["contract.milestone.manage"], column: "main", order: 53, Component: ContractsInImplementation },
];
