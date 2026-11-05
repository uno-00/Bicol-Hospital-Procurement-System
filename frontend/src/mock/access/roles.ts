import type { ScopeType, Tone } from "@/mock/types";
import { currentRoleEdits, type RoleEdit } from "./role-edit-source";
import { ADMIN_FORBIDDEN_PERMISSIONS, PERMISSIONS } from "./permission-catalog";

/**
 * Provisional role bundles derived from docs/10 §15 — NOT the approved BRHMC
 * approval and delegation matrix (question C2). Roles are permission bundles
 * only; nothing in the UI checks a role name.
 *
 * Phase 1 planning duties follow BRHMC's returned information request
 * (items B3, C2 and C4): the Budget Officer runs the Budget Call, approves
 * endorsed proposals, generates BP202 / WFP and prepares the DBM package; the
 * Division Head consolidates the division PPMP; the BAC Secretariat
 * consolidates the agency-wide PPMP.
 */
export interface RoleDef {
  code: string;
  name: string;
  description: string;
  scope: ScopeType;
  isPlatformAdmin: boolean;
  tone: Tone;
  permissions: string[];
}

const EVERYONE = [
  "dashboard.own.view",
  "notification.own.view",
  "workflow.instance.view",
  "workflow.gate.view",
  "document.artifact.view",
  "document.version.download",
  "report.catalog.view",
];

interface RoleSeed extends Omit<RoleDef, "permissions"> {
  grants: string[];
}

/** Every staff permission in the catalogue. Portal permissions belong to supplier accounts, not staff. */
/** What the System and Super Administrators hold: platform work only, never procurement authority (docs/10 §4, AGENTS rule 9). */
const PLATFORM_ADMIN_GRANTS: string[] = [
      "identity.user.view", "identity.user.create", "identity.user.update", "identity.user.disable", "identity.role.view",
      "identity.role.manage", "identity.role.assign", "identity.permission.view", "identity.office.view",
      "identity.office.manage", "identity.scope.assign", "identity.session.view", "identity.supplier_account.view",
      "admin.module.view", "admin.module.toggle", "workflow.definition.view", "workflow.assignment.view",
      "workflow.assignment.reassign", "policy.policy.view", "policy.policy.manage", "policy.version.activate",
      "policy.rule.manage", "policy.mode_rule.manage", "policy.document_rule.manage", "policy.approval_rule.manage",
      "policy.timeline_rule.manage", "policy.numbering.manage", "policy.calendar.manage", "policy.form_version.manage",
      "policy.reference.manage", "notification.delivery.view", "notification.template.manage", "audit.trail.view",
      "audit.chain.verify", "document.quarantine.view", "document.quarantine.release", "document.retention.manage",
      "report.run_history.view",
    ];


const SEEDS: RoleSeed[] = [
  {
    code: "end_user",
    name: "End User / Proponent",
    description: "Prepares project proposals and planning documents, raises purchase requests from approved plan items, and rates supplier performance.",
    scope: "own_office",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "planning.budget_call.view", "planning.proposal.view", "planning.proposal.create", "planning.proposal.update",
      "planning.proposal.submit", "planning.hgdg.manage", "planning.market_scoping.manage", "planning.tor.manage",
      "planning.wfp.manage", "planning.ppmp.view", "planning.ppmp.prepare_own", "planning.app.view", "budget.allocation.view", "budget.balance.view",
      "procurement.pr.view", "procurement.pr.create", "procurement.pr.update", "procurement.pr.submit",
      "procurement.market_study.manage", "procurement.tor.manage", "procurement.activity.view", "procurement.calendar.view",
      "procurement.bulletin.view", "myca.request.view", "myca.request.create", "contract.record.view",
      "contract.performance.rate", "document.version.upload", "report.operational.run",
    ],
  },
  {
    code: "division_head",
    name: "Division Head",
    description: "Endorses, returns or rejects proposals and purchase requests of the division, consolidates the division's Indicative PPMP and prepares its Final PPMP.",
    scope: "own_and_descendants",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "planning.budget_call.view", "planning.proposal.view", "planning.proposal.endorse", "planning.proposal.return",
      "planning.proposal.reject", "planning.ppmp.view", "planning.ppmp.consolidate", "planning.app.view", "budget.allocation.view",
      "budget.balance.view", "budget.final_ppmp.manage", "procurement.pr.view", "procurement.pr.review", "procurement.pr.return",
      "procurement.activity.view", "procurement.calendar.view", "myca.request.view", "myca.request.endorse",
      "contract.record.view", "report.operational.run", "report.budget.run",
    ],
  },
  {
    code: "planning_officer",
    name: "Planning Officer",
    description: "Supports the planning cycle: follows proposals, makes controlled PPMP revisions, runs project ranking and records funds.",
    scope: "agency_wide",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "planning.budget_call.view", "planning.proposal.view", "planning.ppmp.view", "planning.ppmp.revise",
      "planning.ranking.view", "planning.ranking.create", "planning.ranking.record", "planning.ranking.complete",
      "planning.selection.view", "planning.app.view", "budget.fund.view", "budget.fund.record",
      "budget.fund.update", "budget.allocation.view", "budget.allocation.create", "budget.balance.view",
      "budget.supplemental_app.initiate", "myca.request.view", "report.operational.run", "report.budget.run",
      "report.export.pdf", "report.export.data", "document.version.upload",
    ],
  },
  {
    code: "budget_officer",
    name: "Budget Officer",
    description: "Runs the Budget Call, reviews and approves endorsed proposals, generates BP202 / WFP, prepares the DBM package, confirms allocations, validates funding, approves Final PPMPs and issues the Certificate of Availability of Funds (CAF).",
    scope: "agency_wide",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "planning.budget_call.view", "planning.budget_call.create", "planning.budget_call.open", "planning.budget_call.close",
      "planning.proposal.view", "planning.proposal.review", "planning.proposal.approve", "planning.proposal.return",
      "planning.proposal.reject", "planning.bp202.generate", "planning.dbm_package.prepare", "planning.dbm_package.record_submission",
      "document.version.upload", "budget.fund.view", "budget.allocation.view", "budget.allocation.confirm", "budget.allocation.revise",
      "budget.balance.view", "budget.validation.run", "budget.validation.view", "budget.final_ppmp.approve",
      "budget.caf.view", "budget.caf.prepare", "budget.caf.issue", "budget.caf.print", "budget.caf.supersede",
      "planning.app.view", "planning.ppmp.view", "procurement.pr.view", "procurement.activity.view",
      "myca.request.view", "myca.record.manage", "report.budget.run", "report.export.pdf", "report.export.data",
    ],
  },
  {
    code: "bac_secretariat",
    name: "BAC Secretariat",
    description: "Administers procurement activities: agency-wide PPMP and APP consolidation, calendar, postings, bulletins, bid intake, supplier registration review and BAC records.",
    scope: "agency_wide",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "planning.app.view", "planning.app.generate", "planning.app.lock", "planning.ppmp.view", "planning.ppmp.consolidate", "procurement.pr.view",
      "procurement.activity.view", "procurement.activity.open", "procurement.activity.close", "procurement.activity.suspend",
      "procurement.activity.resume", "procurement.mode.view", "procurement.mode.request", "procurement.calendar.view",
      "procurement.calendar.manage", "procurement.bulletin.view", "procurement.bulletin.issue",
      "procurement.bulletin.extend_deadline", "procurement.posting.publish", "procurement.clarification.respond",
      "bidding.opportunity.view", "bidding.opportunity.manage", "bidding.submission.view_metadata", "bidding.intake.close",
      "bidding.opening.prepare", "bidding.opening.record_observer", "bidding.opening.supersede_record",
      "bidding.completeness.record", "bidding.evaluation.view", "bidding.abstract.generate", "bidding.bid_security.manage",
      "bidding.protest.record", "award.recommendation.prepare", "award.resolution.record", "award.decision.view",
      "supplier.record.view", "supplier.registration.review", "supplier.registration.approve", "supplier.registration.return",
      "supplier.registration.reject", "supplier.document.view", "supplier.document.validate", "supplier.eligibility.manage",
      "supplier.participation.view", "identity.supplier_account.view", "identity.supplier_account.approve",
      "identity.supplier_account.suspend", "bac.committee.view", "bac.committee.manage", "bac.member.manage",
      "bac.twg.assign", "bac.activity.view", "bac.activity.record", "bac.resolution.draft", "myca.request.view", "contract.record.view",
      "document.version.upload", "document.version.approve", "report.operational.run", "report.compliance.run",
      "report.export.pdf", "report.export.data",
    ],
  },
  {
    code: "bac_chair",
    name: "BAC Chairperson",
    description: "Presides over BAC proceedings: approves the procurement mode, authorises bid opening, confirms eligibility, decides post-qualification and approves resolutions.",
    scope: "agency_wide",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "procurement.pr.view", "procurement.activity.view", "procurement.activity.cancel", "procurement.mode.view",
      "procurement.mode.approve", "procurement.calendar.view", "procurement.bulletin.view", "bidding.opportunity.view",
      "bidding.submission.view_metadata", "bidding.opening.execute", "bidding.submission.access_after_opening",
      "bidding.evaluation.view", "bidding.evaluation.complete", "bidding.eligibility.confirm", "bidding.ranking.record",
      "bidding.postqual.decide", "bidding.protest.resolve", "bidding.failed.declare", "award.recommendation.prepare",
      "award.decision.view", "supplier.record.view", "bac.committee.view", "bac.activity.view", "bac.resolution.approve",
      "myca.request.view", "contract.record.view", "report.operational.run", "report.compliance.run",
    ],
  },
  {
    code: "bac_member",
    name: "BAC Member",
    description: "Participates in BAC proceedings, forms the opening quorum, confirms eligibility and drafts resolutions.",
    scope: "agency_wide",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "procurement.activity.view", "procurement.mode.view", "procurement.calendar.view", "bidding.opportunity.view",
      "bidding.submission.view_metadata", "bidding.opening.execute", "bidding.submission.access_after_opening",
      "bidding.evaluation.view", "bidding.eligibility.confirm", "supplier.record.view", "bac.committee.view",
      "bac.activity.view", "bac.resolution.draft", "report.operational.run",
    ],
  },
  {
    code: "twg_evaluator",
    name: "TWG Evaluator",
    description: "Technical Working Group: market studies, completeness checks, technical and financial evaluation and post-qualification on assigned procurements.",
    scope: "assigned",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "procurement.activity.view", "procurement.market_study.manage", "procurement.tor.manage", "bidding.opportunity.view",
      "bidding.submission.view_metadata", "bidding.submission.access_after_opening", "bidding.completeness.record",
      "bidding.evaluation.view", "bidding.evaluation.record", "bidding.evaluation.correct", "bidding.postqual.conduct",
      "supplier.record.view", "supplier.document.view", "bac.activity.view",
    ],
  },
  {
    code: "procurement_officer",
    name: "Procurement Unit",
    description: "Approves purchase requests for procurement, opens activity records, maintains the calendar, and administers contracts and implementation records.",
    scope: "agency_wide",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "procurement.pr.view", "procurement.pr.approve", "procurement.pr.return", "procurement.pr.reject",
      "procurement.market_study.manage", "procurement.tor.manage", "procurement.activity.view", "procurement.activity.open",
      "procurement.calendar.view", "procurement.calendar.manage", "procurement.bulletin.view", "procurement.posting.publish",
      "planning.app.view", "bidding.opportunity.view", "supplier.record.view", "supplier.participation.view",
      "contract.record.view", "contract.record.create", "contract.version.manage", "contract.performance_security.manage",
      "contract.milestone.manage", "contract.variation.record", "contract.closeout.record", "document.version.upload",
      "report.operational.run", "report.export.data",
    ],
  },
  {
    code: "legal_officer",
    name: "Legal Officer",
    description: "Legal review of contracts, conflict-of-interest and beneficial-ownership checks, and protest support.",
    scope: "agency_wide",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "procurement.activity.view", "bidding.protest.record", "award.conflict_check.record", "award.decision.view",
      "contract.record.view", "contract.review.legal", "contract.version.manage", "supplier.record.view",
      "supplier.beneficial_ownership.view", "bac.activity.view", "report.compliance.run",
    ],
  },
  {
    code: "accountant",
    name: "Accounting",
    description: "Tracks payment status of contracts as recorded by staff. Never a disbursement claim.",
    scope: "agency_wide",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "budget.balance.view", "budget.caf.view", "budget.allocation.view", "contract.record.view", "contract.payment.track",
      "report.budget.run", "report.export.data",
    ],
  },
  {
    code: "inspection_officer",
    name: "Inspection & Property",
    description: "Records deliveries and inspections and decides acceptance of deliverables on assigned contracts.",
    scope: "assigned",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "contract.record.view", "contract.delivery.record", "contract.inspection.record", "contract.acceptance.decide",
      "supplier.record.view", "document.version.upload", "report.operational.run",
    ],
  },
  {
    code: "hope",
    name: "Head of Procuring Entity",
    description: "Selects projects, approves the APP, approves awards, issues the Notice of Award, signs contracts and issues the Notice to Proceed.",
    scope: "agency_wide",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "planning.budget_call.view", "planning.proposal.view", "planning.ranking.view", "planning.selection.view",
      "planning.selection.record", "planning.app.view", "planning.app.approve", "planning.ppmp.view", "budget.fund.view",
      "budget.allocation.view", "budget.balance.view", "procurement.pr.view", "procurement.activity.view",
      "procurement.mode.view", "bidding.opportunity.view", "bidding.evaluation.view", "award.decision.view",
      "award.decision.approve", "award.decision.decline", "award.noa.issue", "contract.record.view", "contract.sign",
      "contract.ntp.issue", "supplier.record.view", "bac.committee.view", "bac.activity.view", "myca.request.view",
      "workflow.gate.override", "dashboard.management.view", "report.operational.run", "report.budget.run",
      "report.compliance.run", "report.export.pdf", "report.export.data",
    ],
  },
  {
    code: "auditor",
    name: "COA Auditor",
    description: "Read-only access to every record, the audit trail and reports. Can export audit evidence.",
    scope: "agency_wide",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: [
      "planning.budget_call.view", "planning.proposal.view", "planning.ppmp.view", "planning.ranking.view",
      "planning.selection.view", "planning.app.view", "budget.fund.view", "budget.allocation.view", "budget.balance.view",
      "budget.validation.view", "budget.caf.view", "procurement.pr.view", "procurement.activity.view",
      "procurement.mode.view", "procurement.calendar.view", "procurement.bulletin.view", "bidding.opportunity.view",
      "bidding.submission.view_metadata", "bidding.evaluation.view", "award.decision.view", "supplier.record.view",
      "supplier.participation.view", "supplier.document.view", "bac.committee.view", "bac.activity.view",
      "myca.request.view", "contract.record.view", "audit.trail.view", "audit.trail.export", "audit.chain.verify",
      "document.access_log.view", "report.operational.run", "report.budget.run", "report.compliance.run",
      "report.audit.run", "report.export.pdf", "report.export.data", "report.run_history.view",
      "dashboard.management.view", "workflow.definition.view",
    ],
  },
  {
    code: "observer",
    name: "Observer",
    description: "Attends bid openings and BAC proceedings as an invited observer; attendance is recorded by the Secretariat.",
    scope: "assigned",
    isPlatformAdmin: false,
    tone: "neutral",
    grants: ["procurement.activity.view", "bidding.opportunity.view", "bac.activity.view"],
  },
  {
    code: "system_admin",
    name: "System Administrator",
    description: "Platform configuration and user administration. Holds no procurement authority.",
    scope: "agency_wide",
    isPlatformAdmin: true,
    tone: "neutral",
    grants: PLATFORM_ADMIN_GRANTS,
  },
  {
    code: "super_admin",
    name: "Super Administrator",
    description: "Same platform rights as the System Administrator, for IT oversight. Holds no procurement authority and approves nothing.",
    scope: "agency_wide",
    isPlatformAdmin: true,
    tone: "neutral",
    grants: PLATFORM_ADMIN_GRANTS,
  },
];

/** The seeded bundles from docs/10 §15, before any edit recorded in Administration. */
export const BASE_ROLES: RoleDef[] = SEEDS.map(({ grants, ...role }) => {
  const permissions = Array.from(new Set([...EVERYONE, ...grants]));

  return {
    ...role,
    // docs/10 §4: a platform administrator bundle can never carry procurement authority.
    permissions: role.isPlatformAdmin
      ? permissions.filter((code) => !ADMIN_FORBIDDEN_PERMISSIONS.has(code))
      : permissions,
  };
});

export const BASE_ROLES_BY_CODE = new Map(BASE_ROLES.map((role) => [role.code, role]));

/* ------------------------------------------------------------------ */
/* Edits recorded in Administration                                    */
/* ------------------------------------------------------------------ */

/**
 * A role can be edited in Administration → Roles & permissions. The edit is
 * stored as its own record keyed by the role code, so the bundle is updated
 * in place: the code never changes and every account that already holds the
 * role keeps it. Reading the edits never triggers seeding, so seed data always
 * sees the base bundles.
 */
export type { RoleEdit };

function roleEdits(): RoleEdit[] {
  return currentRoleEdits();
}

/** Changes whenever any role has been edited, so caches keyed on it are dropped. */
export function rolesVersion(): string {
  return roleEdits()
    .map((edit) => `${edit.roleCode}@${edit.updatedAt}`)
    .sort()
    .join("|");
}

function applyEdit(role: RoleDef, edit: RoleEdit | undefined): RoleDef {
  if (!edit) {
    return role;
  }

  const permissions = Array.from(new Set(edit.permissions));

  return {
    ...role,
    name: edit.name,
    description: edit.description,
    scope: edit.scope,
    // docs/10 §4 holds whatever an editor asks for: a platform administrator
    // bundle can never carry procurement authority.
    permissions: role.isPlatformAdmin ? permissions.filter((code) => !ADMIN_FORBIDDEN_PERMISSIONS.has(code)) : permissions,
  };
}

/** Every role bundle in force, with any recorded edit applied. */
/**
 * Adds roles the server has but the built-in list does not (roles BRHMC created on the Roles screen),
 * with the permissions the server gives them. Built-in roles are left as they are.
 */
export function registerServerRoles(rows: Array<{ code: string; name: string; isPlatformAdmin: boolean; permissions: string[] }>): void {
  for (const row of rows) {
    if (BASE_ROLES_BY_CODE.has(row.code)) {
      continue;
    }

    const role: RoleDef = {
      code: row.code,
      name: row.name,
      description: "Role created by BRHMC in BPMS.",
      scope: "own_office",
      isPlatformAdmin: row.isPlatformAdmin,
      tone: "neutral",
      permissions: [...row.permissions],
    };
    BASE_ROLES.push(role);
    BASE_ROLES_BY_CODE.set(role.code, role);
  }
}

export function allRoles(): RoleDef[] {
  const edits = new Map(roleEdits().map((edit) => [edit.roleCode, edit]));

  return BASE_ROLES.map((role) => applyEdit(role, edits.get(role.code)));
}

export function roleByCode(code: string): RoleDef | undefined {
  const role = BASE_ROLES_BY_CODE.get(code);

  return role ? applyEdit(role, roleEdits().find((edit) => edit.roleCode === code)) : undefined;
}

/** True when the role differs from the bundle seeded from docs/10 §15. */
export function isRoleEdited(code: string): boolean {
  return roleEdits().some((edit) => edit.roleCode === code);
}

export function roleName(code: string): string {
  return roleByCode(code)?.name ?? code;
}

export function permissionsForRoles(codes: string[]): string[] {
  return Array.from(new Set(codes.flatMap((code) => roleByCode(code)?.permissions ?? [])));
}

export const SCOPE_LABELS: Record<ScopeType, string> = {
  own_office: "Own office",
  own_and_descendants: "Own division and units below",
  agency_wide: "Agency-wide",
  assigned: "Assigned records",
};
