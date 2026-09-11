import type { ContractVersion, Delivery, Milestone, PaymentEntry, PaymentStatus, SignatureStep } from "./types";

/** Small helpers that keep the contract seed data readable. Seed data only. */

export const FUND_MOOE = "GAA 2026 — Maintenance and Other Operating Expenses";
export const FUND_CO = "GAA 2026 — Capital Outlay";
export const FUND_RHI = "Retained Hospital Income 2026";

export const PROCUREMENT_STAFF = { id: "staff-jrivera", name: "Jonas Rivera" };

export function signatureLadder(options: {
  supplier: [string, string];
  head: [string, string];
  supplierAt?: string;
  headAt?: string;
  hopeAt?: string;
}): SignatureStep[] {
  return [
    {
      order: 1,
      role: "supplier",
      signatoryName: options.supplier[0],
      signatoryTitle: options.supplier[1],
      signedAt: options.supplierAt,
      recordedAt: options.supplierAt,
      recordedByName: options.supplierAt ? "Rhea Salvador" : undefined,
      capture: "signed_copy",
      note: options.supplierAt ? "Signed copy received from the supplier and recorded by the Procurement Unit." : undefined,
    },
    {
      order: 2,
      role: "end_user_head",
      signatoryName: options.head[0],
      signatoryTitle: options.head[1],
      signedAt: options.headAt,
      recordedAt: options.headAt,
      recordedByName: options.headAt ? "Rhea Salvador" : undefined,
      capture: "signed_copy",
      note: options.headAt ? "Signed on the printed contract; recorded by the Procurement Unit." : undefined,
    },
    {
      order: 3,
      role: "hope",
      signatoryName: "Dr. Victoria Lim",
      signatoryTitle: "Medical Center Chief and Head of the Procuring Entity",
      signedAt: options.hopeAt,
      recordedAt: options.hopeAt,
      recordedByName: options.hopeAt ? "Dr. Victoria Lim" : undefined,
      capture: "in_system",
    },
  ];
}

export function originalVersion(amount: string, completionDate: string, effectiveAt: string, current = true): ContractVersion {
  return { version: 1, basis: "Original signed contract", amount, completionDate, effectiveAt, recordedByName: "Rhea Salvador", current };
}

export function milestone(id: string, sequence: number, title: string, deliverable: string, dueDate: string, amount: string, responsible: string, dueBasis?: string): Milestone {
  return { id, sequence, title, deliverable, dueDate, amount, responsible, dueBasis };
}

export function acceptedDelivery(options: {
  id: string;
  milestoneId: string;
  drNo: string;
  deliveredAt: string;
  description: string;
  quantity: string;
  receivedByName: string;
  iarNo: string;
  inspectedAt: string;
  acceptedAt: string;
  findings: string;
  replacesDeliveryId?: string;
}): Delivery {
  return {
    id: options.id,
    milestoneId: options.milestoneId,
    drNo: options.drNo,
    deliveredAt: options.deliveredAt,
    description: options.description,
    quantity: options.quantity,
    receivedByName: options.receivedByName,
    recordedByName: "Rolando Mendoza",
    replacesDeliveryId: options.replacesDeliveryId,
    inspection: { iarNo: options.iarNo, inspectedAt: options.inspectedAt, inspectorName: "Rolando Mendoza", result: "conforming", findings: options.findings },
    acceptance: { decision: "accepted", decidedAt: options.acceptedAt, decidedByName: "Rolando Mendoza" },
  };
}

const ACCOUNTANT = "Teresita Aquino, CPA";

/** A payment entry that moved through the recorded statuses up to `status`. */
export function payment(options: {
  id: string;
  deliveryId: string;
  billingRef: string;
  amount: string;
  status: PaymentStatus;
  processingAt: string;
  voucherAt?: string;
  paidAt?: string;
  dvNo?: string;
  paidRef?: string;
}): PaymentEntry {
  const updates: PaymentEntry["updates"] = [{ status: "processing", at: options.processingAt, byName: ACCOUNTANT, note: "Billing received with the accepted IAR; obligation and supporting documents under review." }];

  if (options.voucherAt) {
    updates.push({ status: "voucher_prepared", at: options.voucherAt, byName: ACCOUNTANT, note: `Disbursement voucher ${options.dvNo ?? ""} prepared for approval.`.trim() });
  }

  if (options.paidAt) {
    updates.push({ status: "paid_recorded", at: options.paidAt, byName: ACCOUNTANT, note: `Paid per Accounting records${options.paidRef ? ` (${options.paidRef})` : ""}.` });
  }

  return {
    id: options.id,
    deliveryId: options.deliveryId,
    billingRef: options.billingRef,
    amount: options.amount,
    status: options.status,
    dvNo: options.dvNo,
    paidRef: options.paidRef,
    recordedAt: options.processingAt,
    recordedByName: ACCOUNTANT,
    updates,
  };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Month label for a YYYY-MM-DD date, e.g. "June 2026". */
export function monthLabel(date: string): string {
  const [year, month] = date.split("-");

  return `${MONTHS[Number(month) - 1]} ${year}`;
}
