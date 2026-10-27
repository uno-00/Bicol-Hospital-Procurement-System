/**
 * The permission catalogue from docs/10-permission-catalog.md. Permissions are
 * capabilities, never screens; roles are bundles of these codes.
 */

export type ModuleCode =
  | "identity"
  | "admin"
  | "workflow"
  | "policy"
  | "document"
  | "audit"
  | "notification"
  | "planning"
  | "budget"
  | "procurement"
  | "bidding"
  | "award"
  | "supplier"
  | "portal"
  | "bac"
  | "myca"
  | "contract"
  | "reporting";

export const MODULE_LABELS: Record<ModuleCode, string> = {
  identity: "Identity & Access",
  admin: "Platform Administration",
  workflow: "Workflow & Gates",
  policy: "Policy & Reference Data",
  document: "Documents",
  audit: "Audit",
  notification: "Notifications",
  planning: "Planning & Indicative APP",
  budget: "Budget & Final APP",
  procurement: "Procurement Activity",
  bidding: "Bidding & Evaluation",
  award: "Award",
  supplier: "Supplier Management",
  portal: "Supplier Portal",
  bac: "BAC Administration",
  myca: "Multi-Year Contract Authority",
  contract: "Contract & Post-Award",
  reporting: "Reports & Dashboards",
};

export interface PermissionDef {
  code: string;
  label: string;
  module: ModuleCode;
  stepUp: boolean;
  adminForbidden: boolean;
}

/** docs/10 §3 — re-confirm identity at the moment of acting. */
export const STEP_UP_PERMISSIONS = new Set([
  "bidding.opening.execute",
  "bidding.submission.access_after_opening",
  "workflow.gate.override",
  "award.decision.approve",
  "contract.ntp.issue",
  "budget.caf.issue",
  "identity.role.assign",
  "policy.version.activate",
  "audit.trail.export",
]);

/** docs/10 §4 — never exercisable by a platform administrator. */
export const ADMIN_FORBIDDEN_PERMISSIONS = new Set([
  "planning.selection.record",
  "planning.app.approve",
  "budget.caf.issue",
  "budget.allocation.confirm",
  "procurement.mode.approve",
  "bidding.opening.execute",
  "bidding.postqual.decide",
  "award.decision.approve",
  "award.noa.issue",
  "contract.sign",
  "contract.ntp.issue",
  "workflow.gate.override",
]);

const RAW: Array<[string, string]> = [
  ["identity.user.view", "View user accounts"],
  ["identity.user.create", "Create a user account"],
  ["identity.user.update", "Change user details"],
  ["identity.user.disable", "Disable or lock an account"],
  ["identity.role.view", "View roles and their permissions"],
  ["identity.role.manage", "Create and modify roles"],
  ["identity.role.assign", "Assign a role to a user"],
  ["identity.permission.view", "View the permission catalogue"],
  ["identity.office.view", "View the office hierarchy"],
  ["identity.office.manage", "Create and modify offices"],
  ["identity.scope.assign", "Assign office scope to a user"],
  ["identity.session.view", "View active sessions and security events"],
  ["identity.supplier_account.view", "View supplier account status"],
  ["identity.supplier_account.approve", "Approve a supplier account"],
  ["identity.supplier_account.suspend", "Suspend a supplier account"],
  ["admin.module.view", "View module enable state"],
  ["admin.module.toggle", "Enable or disable a module"],
  ["workflow.instance.view", "View workflow state and transition history"],
  ["workflow.assignment.view", "View work assignments"],
  ["workflow.assignment.reassign", "Reassign a work item"],
  ["workflow.gate.view", "View gate results and why something is blocked"],
  ["workflow.gate.override", "Override an overridable gate, with reason"],
  ["workflow.definition.view", "View workflow definitions and versions"],
  ["policy.policy.view", "View policies and rules"],
  ["policy.policy.manage", "Create and edit policy drafts"],
  ["policy.version.activate", "Activate a policy version with its effective date"],
  ["policy.rule.manage", "Maintain rule parameters"],
  ["policy.mode_rule.manage", "Maintain procurement mode conditions"],
  ["policy.document_rule.manage", "Maintain document requirement checklists"],
  ["policy.approval_rule.manage", "Maintain approval chains"],
  ["policy.timeline_rule.manage", "Maintain deadline and SLA rules"],
  ["policy.numbering.manage", "Maintain numbering schemes"],
  ["policy.calendar.manage", "Maintain working days and holidays"],
  ["policy.form_version.manage", "Maintain official form templates and versions"],
  ["policy.reference.manage", "Maintain controlled lists"],
  ["document.artifact.view", "View document metadata"],
  ["document.version.upload", "Upload a document version"],
  ["document.version.download", "Download or preview a document"],
  ["document.version.approve", "Approve a document version"],
  ["document.version.supersede", "Supersede an approved version, with reason"],
  ["document.access_log.view", "View who accessed a sensitive document"],
  ["document.retention.manage", "Maintain retention metadata"],
  ["document.quarantine.view", "View quarantined uploads"],
  ["document.quarantine.release", "Release a quarantined file after review"],
  ["audit.trail.view", "Search and read the audit trail"],
  ["audit.trail.export", "Export an audit trail"],
  ["audit.chain.verify", "Run integrity verification on the audit chain"],
  ["notification.own.view", "View own notifications"],
  ["notification.delivery.view", "View delivery status and failures"],
  ["notification.template.manage", "Maintain notification templates"],
  ["planning.budget_call.view", "View Budget Calls"],
  ["planning.budget_call.create", "Create a Budget Call"],
  ["planning.budget_call.open", "Open a Budget Call for submissions"],
  ["planning.budget_call.close", "Close a Budget Call"],
  ["planning.proposal.view", "View project proposals"],
  ["planning.proposal.create", "Create a project proposal"],
  ["planning.proposal.update", "Edit a draft or returned proposal"],
  ["planning.proposal.submit", "Submit a proposal for review"],
  ["planning.proposal.endorse", "Endorse a proposal — division level"],
  ["planning.proposal.review", "Review a proposal — planning or budget level"],
  ["planning.proposal.approve", "Approve a proposal"],
  ["planning.proposal.return", "Return a proposal with reason"],
  ["planning.proposal.reject", "Reject a proposal with reason"],
  ["planning.hgdg.manage", "Maintain HGDG information"],
  ["planning.market_scoping.manage", "Maintain market scoping information"],
  ["planning.tor.manage", "Create or attach Terms of Reference"],
  ["planning.wfp.manage", "Maintain the Work and Financial Plan"],
  ["planning.ranking.view", "View rankings and ranking history"],
  ["planning.ranking.create", "Create a ranking round"],
  ["planning.ranking.record", "Record rankings"],
  ["planning.ranking.complete", "Complete a ranking round"],
  ["planning.selection.view", "View selection decisions"],
  ["planning.selection.record", "Record HoPE selection of projects"],
  ["planning.ppmp.view", "View PPMP versions and items"],
  ["planning.ppmp.prepare_own", "Generate the Indicative PPMP of own office"],
  ["planning.ppmp.consolidate", "Consolidate an Indicative PPMP"],
  ["planning.ppmp.revise", "Create a controlled PPMP revision"],
  ["planning.bp202.view", "View consolidated BP202 and WFP"],
  ["planning.bp202.generate", "Generate consolidated BP202 and WFP"],
  ["planning.app.view", "View APP versions"],
  ["planning.app.generate", "Generate an APP from the approved source set"],
  ["planning.app.approve", "Approve an APP"],
  ["planning.app.lock", "Lock an approved APP version"],
  ["planning.dbm_package.prepare", "Prepare the DBM submission package"],
  ["planning.dbm_package.record_submission", "Record an external submission reference"],
  ["budget.fund.view", "View funds and GAA records"],
  ["budget.fund.record", "Record a fund or GAA"],
  ["budget.fund.update", "Amend fund details before allocation"],
  ["budget.allocation.view", "View allocations and remaining balance"],
  ["budget.allocation.create", "Create a division allocation"],
  ["budget.allocation.confirm", "Confirm an allocation"],
  ["budget.allocation.revise", "Revise a confirmed allocation, subject to policy"],
  ["budget.balance.view", "View balances and utilisation"],
  ["budget.validation.run", "Run a funding availability check"],
  ["budget.validation.view", "View funding validation evidence"],
  ["budget.final_ppmp.manage", "Prepare a Final PPMP and WFP"],
  ["budget.final_ppmp.approve", "Approve a Final PPMP and WFP"],
  ["budget.caf.view", "View CAF records"],
  ["budget.caf.prepare", "Prepare a CAF"],
  ["budget.caf.issue", "Issue a numbered CAF and lock its amount"],
  ["budget.caf.print", "Produce the printable CAF"],
  ["budget.caf.supersede", "Supersede an issued CAF through the authorised process"],
  ["budget.supplemental_app.initiate", "Start a Supplemental APP process"],
  ["procurement.pr.view", "View Purchase Requests"],
  ["procurement.pr.create", "Create a PR from an approved PPMP item"],
  ["procurement.pr.update", "Edit a draft or returned PR"],
  ["procurement.pr.submit", "Submit a PR"],
  ["procurement.pr.review", "Review a PR"],
  ["procurement.pr.approve", "Approve a PR"],
  ["procurement.pr.return", "Return a PR with reason"],
  ["procurement.pr.reject", "Reject a PR with reason"],
  ["procurement.market_study.manage", "Record a market study"],
  ["procurement.tor.manage", "Create or attach TOR and specifications"],
  ["procurement.activity.view", "View procurement activities"],
  ["procurement.activity.open", "Open a procurement activity record"],
  ["procurement.activity.close", "Record procurement closure or end of activity"],
  ["procurement.activity.cancel", "Cancel a procurement activity with reason"],
  ["procurement.activity.suspend", "Suspend a procurement activity"],
  ["procurement.activity.resume", "Resume a suspended procurement activity"],
  ["procurement.mode.view", "View mode recommendation and decision"],
  ["procurement.mode.request", "Request a mode decision"],
  ["procurement.mode.approve", "Decide and approve the procurement mode"],
  ["procurement.calendar.view", "View the Calendar of Activities"],
  ["procurement.calendar.manage", "Create and maintain calendar events"],
  ["procurement.bulletin.view", "View bid bulletins"],
  ["procurement.bulletin.issue", "Issue a bid bulletin"],
  ["procurement.bulletin.extend_deadline", "Extend a deadline via material amendment"],
  ["procurement.posting.publish", "Publish an opportunity"],
  ["procurement.clarification.respond", "Answer supplier clarifications"],
  ["bidding.opportunity.view", "View bid opportunities"],
  ["bidding.opportunity.manage", "Maintain opportunity details"],
  ["bidding.submission.view_metadata", "See that a bid was submitted and when — not its contents"],
  ["bidding.submission.access_after_opening", "Read bid contents after an authorised opening"],
  ["bidding.intake.close", "Close bid intake"],
  ["bidding.opening.prepare", "Prepare an opening: time, authorisers, quorum, observers"],
  ["bidding.opening.execute", "Perform the authorised bid opening"],
  ["bidding.opening.record_observer", "Record observer attendance"],
  ["bidding.opening.supersede_record", "Correct an opening record by supersession, with reason"],
  ["bidding.completeness.record", "Record completeness findings"],
  ["bidding.eligibility.confirm", "Confirm bidder eligibility — a human decision"],
  ["bidding.evaluation.view", "View evaluations"],
  ["bidding.evaluation.record", "Record technical or financial evaluation results"],
  ["bidding.evaluation.complete", "Complete an evaluation"],
  ["bidding.evaluation.correct", "Correct an evaluation entry, with reason and version"],
  ["bidding.abstract.generate", "Produce the Bid Abstract"],
  ["bidding.ranking.record", "Record ranking"],
  ["bidding.postqual.conduct", "Conduct post-qualification and record findings"],
  ["bidding.postqual.decide", "Record the post-qualification pass or fail decision"],
  ["bidding.protest.record", "Record a protest or motion for reconsideration"],
  ["bidding.protest.resolve", "Resolve a protest and lift the suspension"],
  ["bidding.bid_security.manage", "Record and validate bid security"],
  ["bidding.failed.declare", "Declare a failed procurement"],
  ["award.recommendation.prepare", "Prepare an award recommendation"],
  ["award.resolution.record", "Record a BAC resolution"],
  ["award.conflict_check.record", "Record conflict-of-interest and beneficial-ownership checks"],
  ["award.decision.view", "View award decisions"],
  ["award.decision.approve", "Approve an award"],
  ["award.noa.issue", "Issue the Notice of Award"],
  ["award.decision.decline", "Record that an award was not approved"],
  ["supplier.record.view", "View the supplier directory"],
  ["supplier.registration.review", "Review a supplier registration"],
  ["supplier.registration.approve", "Approve a supplier registration"],
  ["supplier.registration.return", "Return a registration with reason"],
  ["supplier.registration.reject", "Reject a registration with reason"],
  ["supplier.document.view", "View supplier documents"],
  ["supplier.document.validate", "Validate supplier documents"],
  ["supplier.eligibility.manage", "Set eligibility, suspension, or blacklist status"],
  ["supplier.participation.view", "View participation records"],
  ["supplier.beneficial_ownership.view", "View beneficial ownership information — restricted"],
  ["portal.profile.manage", "Maintain own company profile"],
  ["portal.document.upload", "Upload own documents"],
  ["portal.document.view", "View own documents"],
  ["portal.opportunity.view", "View opportunities available to them"],
  ["portal.participation.join", "Join an opportunity"],
  ["portal.bid.submit", "Submit a sealed bid"],
  ["portal.bid.view_own_receipt", "View own submission receipt"],
  ["portal.clarification.ask", "Ask a clarification question"],
  ["portal.notice.view", "View own notices"],
  ["bac.committee.view", "View committees"],
  ["bac.committee.manage", "Maintain committee composition and effective dates"],
  ["bac.member.manage", "Maintain members and assignments"],
  ["bac.twg.assign", "Assign TWG members and evaluators"],
  ["bac.activity.view", "View BAC activities"],
  ["bac.activity.record", "Record meetings, attendance, and minutes"],
  ["bac.resolution.draft", "Draft a resolution"],
  ["bac.resolution.approve", "Approve a resolution"],
  ["myca.request.view", "View MYCA requests"],
  ["myca.request.create", "Create a MYCA request"],
  ["myca.request.endorse", "Endorse, return, or reject a MYCA request"],
  ["myca.record.manage", "Record MYCA issuance details and evidence"],
  ["contract.record.view", "View contracts"],
  ["contract.record.create", "Create a contract linked to an award"],
  ["contract.version.manage", "Maintain contract versions"],
  ["contract.review.legal", "Record legal review"],
  ["contract.sign", "Record a signature in the signature ladder"],
  ["contract.performance_security.manage", "Record and validate performance security"],
  ["contract.ntp.issue", "Issue the Notice to Proceed"],
  ["contract.milestone.manage", "Maintain implementation milestones"],
  ["contract.delivery.record", "Record a delivery"],
  ["contract.inspection.record", "Record an inspection"],
  ["contract.acceptance.decide", "Accept or reject a deliverable"],
  ["contract.variation.record", "Record a controlled contract variation"],
  ["contract.payment.track", "Record payment status — not a disbursement claim"],
  ["contract.closeout.record", "Record contract close-out"],
  ["contract.performance.rate", "Record supplier performance"],
  ["report.catalog.view", "See which reports are available"],
  ["report.operational.run", "Run operational reports"],
  ["report.budget.run", "Run budget and utilisation reports"],
  ["report.compliance.run", "Run compliance and red-flag reports"],
  ["report.audit.run", "Run audit trail reports"],
  ["report.export.pdf", "Export to PDF"],
  ["report.export.data", "Export to CSV or XLSX"],
  ["report.run_history.view", "See who ran which reports"],
  ["dashboard.own.view", "View own role dashboard"],
  ["dashboard.management.view", "View management dashboards"],
];

function moduleOf(code: string): ModuleCode {
  const prefix = code.split(".")[0];

  if (prefix === "report" || prefix === "dashboard") {
    return "reporting";
  }

  return prefix as ModuleCode;
}

export const PERMISSIONS: PermissionDef[] = RAW.map(([code, label]) => ({
  code,
  label,
  module: moduleOf(code),
  stepUp: STEP_UP_PERMISSIONS.has(code),
  adminForbidden: ADMIN_FORBIDDEN_PERMISSIONS.has(code),
}));

export const PERMISSIONS_BY_CODE = new Map(PERMISSIONS.map((permission) => [permission.code, permission]));

export function permissionLabel(code: string): string {
  return PERMISSIONS_BY_CODE.get(code)?.label ?? code;
}
