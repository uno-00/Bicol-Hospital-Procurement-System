import type { AuditEvent, NotificationItem } from "@/mock/types";
import { OXYGEN_CONTRACT, REAGENTS_CONTRACT } from "./data-contracts-a";
import { CT_CONTRACT, GOWNS_CONTRACT, MONITORS_CONTRACT, PUMPS_CONTRACT, SURGICAL_CONTRACT, UNIFORMS_CONTRACT } from "./data-contracts-b";
import type { Contract } from "./types";

export { AWARDS } from "./data-awards";

export const CONTRACTS: Contract[] = [
  UNIFORMS_CONTRACT,
  SURGICAL_CONTRACT,
  MONITORS_CONTRACT,
  CT_CONTRACT,
  PUMPS_CONTRACT,
  GOWNS_CONTRACT,
  OXYGEN_CONTRACT,
  REAGENTS_CONTRACT,
];

function notification(id: string, at: string, title: string, body: string, href: string, tone: NotificationItem["tone"], recipients: { roles?: string[]; users?: string[] }): NotificationItem {
  return { id, at, title, body, href, tone, module: "contracts", recipientRoleCodes: recipients.roles, recipientUserIds: recipients.users, readBy: [] };
}

export const CONTRACT_NOTIFICATIONS: NotificationItem[] = [
  notification("ntf-awd-031", "2026-09-03T09:35:00+08:00", "Award recommendation awaiting your decision", "BAC Resolution No. 2026-118 recommends award of AWD-2026-031 (Personal Protective Equipment) to Isarog Biomedical Trading at ₱912,500.00.", "/award/awd-2026-031", "warning", { roles: ["hope"] }),
  notification("ntf-awd-029", "2026-09-10T16:25:00+08:00", "Award approved — Notice of Award to issue", "AWD-2026-029 (laboratory glassware and collection containers) was approved; the Notice of Award is ready to issue.", "/award/awd-2026-029", "info", { roles: ["hope", "bac_secretariat"] }),
  notification("ntf-awd-026", "2026-08-20T11:05:00+08:00", "Award recommendation not approved", "The HoPE declined AWD-2026-026 (pharmacy cold-chain boxes). The BAC is asked to re-evaluate the next responsive quotation.", "/award/awd-2026-026", "danger", { roles: ["bac_secretariat", "bac_chair"] }),
  notification("ntf-ctr-019", "2026-09-04T15:05:00+08:00", "Contract signed — Notice to Proceed pending", "CTR-2026-019 (CT scanner maintenance) is fully signed and its performance security is validated. The NTP can be issued.", "/contracts/ctr-2026-019", "brand", { roles: ["hope", "procurement_officer"] }),
  notification("ntf-ctr-021-legal", "2026-09-07T14:05:00+08:00", "Contract submitted for legal review", "CTR-2026-021 (major surgical instrument sets) is waiting for your review.", "/contracts/ctr-2026-021", "info", { roles: ["legal_officer"] }),
  notification("ntf-ctr-021-ps", "2026-09-08T10:35:00+08:00", "Performance security received — validate with the issuer", "Standby letter of credit SBLC-2026-0917 (₱104,370.00) for CTR-2026-021 was received and needs validation.", "/contracts/ctr-2026-021", "warning", { roles: ["procurement_officer"] }),
  notification("ntf-ctr-020", "2026-09-09T14:05:00+08:00", "End-user head signature pending", "The supplier signed CTR-2026-020 (patient monitor maintenance). Record Engr. Dante Robles's signature once the signed copy is received.", "/contracts/ctr-2026-020", "info", { roles: ["procurement_officer"] }),
  notification("ntf-ctr-003-del", "2026-09-09T10:20:00+08:00", "Delivery awaiting inspection", "The September oxygen supply (AOX-DR-26-1069) under CTR-2026-003 was received and is waiting for inspection.", "/contracts/ctr-2026-003", "warning", { roles: ["inspection_officer"] }),
  notification("ntf-ctr-008-pay", "2026-09-08T11:05:00+08:00", "Payment status to update", "Voucher DV-2026-09-1702 for the final gown delivery under CTR-2026-008 is prepared. Update the status once Accounting completes it.", "/contracts/ctr-2026-008", "info", { roles: ["accountant"] }),
  notification("ntf-ctr-008-rate", "2026-09-01T10:05:00+08:00", "Rate the supplier's performance", "CTR-2026-008 (isolation gowns and N95 respirators) is completed. Please rate Isarog Biomedical Trading so the contract can be closed out.", "/contracts/ctr-2026-008", "brand", { users: ["u-umali", "u-banez"] }),
  notification("ntf-ctr-022", "2026-09-10T14:05:00+08:00", "Attach the contract draft", "CTR-2026-022 (duty uniforms) was created. Attach the contract draft before submitting it for legal review.", "/contracts/ctr-2026-022", "neutral", { roles: ["procurement_officer"] }),
];

function audit(id: string, at: string, actorId: string, actorName: string, action: string, entityType: string, entityId: string, entityLabel: string, officeId: string, summary: string, reason?: string): AuditEvent {
  return { id, at, actorId, actorName, action, entityType, entityId, entityLabel, officeId, summary, reason, ipAddress: "10.20.4.31" };
}

export const CONTRACT_AUDIT: AuditEvent[] = [
  audit("aud-awd-029-approve", "2026-09-10T16:20:00+08:00", "u-lim", "Dr. Victoria Lim", "award.decision.approve", "awards", "awd-2026-029", "AWD-2026-029", "off-path", "Approve award: AWD-2026-029"),
  audit("aud-awd-031-coi", "2026-09-09T10:40:00+08:00", "u-cruz", "Atty. Benjamin Cruz", "awards.conflict_check.recorded", "awards", "awd-2026-031", "AWD-2026-031", "off-nursing", "Recorded conflict-of-interest and beneficial-ownership check v1 for AWD-2026-031"),
  audit("aud-ctr-003-del", "2026-09-09T10:15:00+08:00", "u-mendoza", "Rolando Mendoza", "contracts.delivery.recorded", "contracts", "ctr-2026-003", "CTR-2026-003", "off-nursing", "Recorded delivery AOX-DR-26-1069 under CTR-2026-003"),
  audit("aud-awd-024-noa", "2026-09-08T10:00:00+08:00", "u-lim", "Dr. Victoria Lim", "award.decision.issue_noa", "awards", "awd-2026-024", "AWD-2026-024", "off-nursing", "Issue Notice of Award: NOA-2026-015"),
  audit("aud-ctr-018-ntp", "2026-09-08T10:30:00+08:00", "u-lim", "Dr. Victoria Lim", "contract.lifecycle.issue_ntp", "contracts", "ctr-2026-018", "CTR-2026-018", "off-nursing", "Issue Notice to Proceed: NTP-2026-009"),
  audit("aud-ctr-019-sign", "2026-09-04T15:00:00+08:00", "u-lim", "Dr. Victoria Lim", "contract.lifecycle.sign_hope", "contracts", "ctr-2026-019", "CTR-2026-019", "off-rad", "Sign as HoPE: CTR-2026-019"),
  audit("aud-ctr-008-complete", "2026-09-01T10:00:00+08:00", "u-salvador", "Rhea Salvador", "contract.lifecycle.record_completion", "contracts", "ctr-2026-008", "CTR-2026-008", "off-nursing", "Record completion: CTR-2026-008"),
  audit("aud-awd-026-decline", "2026-08-20T11:00:00+08:00", "u-lim", "Dr. Victoria Lim", "award.decision.decline", "awards", "awd-2026-026", "AWD-2026-026", "off-pharm", "Decline award: AWD-2026-026", "Recommended supplier's registration suspended pending verification of its FDA License to Operate."),
  audit("aud-ctr-002-close", "2026-07-31T11:00:00+08:00", "u-salvador", "Rhea Salvador", "contract.lifecycle.close_out", "contracts", "ctr-2026-002", "CTR-2026-002", "off-path", "Record close-out: CTR-2026-002"),
];
