import { historyEntry } from "@/mock/seed-helpers";
import type { HistoryEntry } from "@/mock/types";
import { formatDate } from "@/lib/format";
import { MOCK_LEGAL_SOURCE } from "./constants";
import type { Policy, PolicyCategory, PolicyDraft, PolicyRule, PolicyValidation, PolicyVersion, PolicyVersionStatus, RuleUnit } from "./types";

/**
 * Legal policy families with effective-dated versions (docs/workarounds §1).
 * Every version pending validation carries the legal source "To be confirmed
 * by BRHMC and Legal" and its section reference is the workaround id. Its
 * values await BRHMC confirmation — never legal fact.
 */

const ADMIN = { id: "u-dizon", name: "Kevin Dizon" };
const PILOT_START = "2026-06-01";
const LOADED_AT = "2026-06-01T08:40:00+08:00";

function rule(parameter: string, label: string, value: string, unit: RuleUnit, applicability?: string): PolicyRule {
  return applicability ? { parameter, label, value, unit, applicability } : { parameter, label, value, unit };
}

interface VersionSeed {
  version: number;
  status: PolicyVersionStatus;
  effectiveFrom: string;
  effectiveTo?: string | null;
  activatedAt: string;
  changeNote: string;
  rules: PolicyRule[];
  validation?: PolicyValidation;
  legalSource?: string;
  sectionReference?: string | null;
  validationEvidence?: string;
  draftId?: string;
}

function versionOf(policyId: string, workaroundId: string | null, seed: VersionSeed): PolicyVersion {
  return {
    id: `${policyId}-v${seed.version}`,
    version: seed.version,
    status: seed.status,
    legalSource: seed.legalSource ?? MOCK_LEGAL_SOURCE,
    sectionReference: seed.sectionReference === undefined ? workaroundId : seed.sectionReference,
    validation: seed.validation ?? "mock",
    validationEvidence: seed.validationEvidence,
    effectiveFrom: seed.effectiveFrom,
    effectiveTo: seed.effectiveTo ?? null,
    activatedById: ADMIN.id,
    activatedByName: ADMIN.name,
    activatedAt: seed.activatedAt,
    changeNote: seed.changeNote,
    rules: seed.rules,
    draftId: seed.draftId,
  };
}

interface PolicySeed {
  id: string;
  code: string;
  title: string;
  category: PolicyCategory;
  description: string;
  openDecision: string | null;
  ownerOfficeId: string;
  usedBy: string[];
  workaroundId: string | null;
  versions: VersionSeed[];
  retired?: { at: string; reason: string };
}

function policyOf(seed: PolicySeed): Policy {
  const versions = seed.versions.map((version) => versionOf(seed.id, seed.workaroundId, version));
  const history: HistoryEntry[] = versions.map((version) =>
    historyEntry(`his-${seed.id}-v${version.version}`, version.activatedAt, ADMIN.id, `Version ${version.version} activated`, {
      note: `${version.changeNote} Effective ${formatDate(version.effectiveFrom)}.`,
    }),
  );

  if (seed.retired) {
    history.push(historyEntry(`his-${seed.id}-retired`, seed.retired.at, ADMIN.id, "Policy retired", { reason: seed.retired.reason }));
  }

  history.sort((a, b) => a.at.localeCompare(b.at));

  return {
    id: seed.id,
    status: seed.retired ? "retired" : "in_force",
    officeId: null,
    code: seed.code,
    title: seed.title,
    category: seed.category,
    description: seed.description,
    openDecision: seed.openDecision,
    ownerOfficeId: seed.ownerOfficeId,
    usedBy: seed.usedBy,
    versions,
    retiredAt: seed.retired?.at,
    retiredReason: seed.retired?.reason,
    history,
    createdAt: versions[0].activatedAt,
    updatedAt: history[history.length - 1].at,
  };
}

/* ------------------------------------------------------------------ */
/* Rule sets                                                           */
/* ------------------------------------------------------------------ */

const MODE_RULES_V1: PolicyRule[] = [
  rule("mode.default", "Default mode when no alternative condition applies", "Competitive Bidding", "text"),
  rule("recommendation.human_decision", "The mode shown is a recommendation; an authorised person decides", "Always", "text", "All procurement activities"),
  rule("svp.abc_ceiling", "Negotiated — Small Value Procurement: maximum ABC", "2000000.00", "peso", "Goods and services"),
  rule("svp.min_quotations", "Negotiated — Small Value Procurement: minimum price quotations", "3", "count"),
  rule("direct_acquisition.abc_ceiling", "Direct Acquisition: maximum ABC", "200000.00", "peso"),
  rule("emergency.hope_approval", "Negotiated — Emergency Procurement: HoPE approval before award", "Yes", "boolean"),
  rule("repeat_order.max_percent", "Repeat Order: maximum share of the original contract quantity", "25", "percent"),
];

const MODE_RULES_V2: PolicyRule[] = [
  ...MODE_RULES_V1,
  rule("lsb.condition", "Limited Source Bidding: when it may be recommended", "Highly specialised goods with a known, limited set of suppliers", "text"),
  rule("direct_contracting.condition", "Direct Contracting: when it may be recommended", "Proprietary goods with no suitable substitute, sold by one supplier", "text"),
];

const TIMELINE_RULES_V1: PolicyRule[] = [
  rule("posting.min_days", "Minimum posting period before the bid deadline", "7", "calendar_days"),
  rule("prebid.min_days_before_deadline", "Pre-bid conference — at least this long before the deadline", "12", "calendar_days", "ABC above the Small Value ceiling"),
  rule("evaluation.max_days", "Detailed bid evaluation — complete within", "7", "calendar_days"),
  rule("postqual.max_days", "Post-qualification — complete within", "12", "calendar_days"),
  rule("noa.max_days_after_approval", "Notice of Award — issue within this long after HoPE approval", "3", "calendar_days"),
  rule("contract.signing_days", "Contract signing — within this long of NOA receipt", "10", "calendar_days"),
  rule("ntp.max_days_after_signing", "Notice to Proceed — within this long of contract signing", "7", "calendar_days"),
  rule("bid.validity_days", "Bid validity period", "120", "calendar_days"),
  rule("day_count.convention", "Day-count convention", "Calendar days unless a rule says working days", "text"),
];

const TIMELINE_RULES_V2: PolicyRule[] = [
  ...TIMELINE_RULES_V1.slice(0, 2),
  rule("bulletin.min_days_before_deadline", "Bid bulletins — issue at least this long before the deadline", "7", "calendar_days"),
  ...TIMELINE_RULES_V1.slice(2),
];

const TIMELINE_RULES_V3: PolicyRule[] = TIMELINE_RULES_V2.map((item) => {
  if (item.parameter === "postqual.max_days") return { ...item, value: "7" };
  if (item.parameter === "day_count.convention") return { ...item, value: "Calendar days; a deadline on a non-working day moves to the next working day" };

  return item;
});

const OPENING_RULES_V1: PolicyRule[] = [
  rule("quorum.min_members", "Minimum BAC members present (quorum)", "3", "count"),
  rule("authorisers.required", "Authorisers needed together to unlock sealed bids", "2", "count", "Key custody option pending (A2)"),
  rule("observers.min_invited", "Observers to invite to each opening", "2", "count"),
  rule("video.mode", "Video recording of the opening", "Attached as evidence — does not block the opening", "text", "Open decision DR-6"),
  rule("opening.after_deadline_minutes", "Opening starts no earlier than this long after the deadline", "30", "minutes"),
];

const OPENING_RULES_V2: PolicyRule[] = OPENING_RULES_V1.map((item) =>
  item.parameter === "quorum.min_members" ? { ...item, value: "4", applicability: "Majority of the seven BAC members" } : item,
);

const SUPPLIER_DOC_RULES: PolicyRule[] = [
  rule("doc.philgeps_certificate", "PhilGEPS Certificate of Registration", "Required — valid while the registration is current", "text"),
  rule("doc.business_permit.validity", "Mayor’s or Business Permit — validity", "12", "months"),
  rule("doc.tax_clearance.validity", "Tax Clearance — validity", "12", "months"),
  rule("doc.afs", "Latest Audited Financial Statements", "Required — most recent year", "text"),
  rule("doc.omnibus", "Omnibus Sworn Statement", "Required with every bid", "text"),
  rule("expiry.warning_days", "Warn the BAC Secretariat before a document expires", "30", "calendar_days"),
  rule("expiry.in_progress", "A document expires during an ongoing procurement", "Warn the Secretariat; the BAC decides eligibility", "text"),
];

const RANKING_RULES_V1: PolicyRule[] = [
  rule("weight.priority_alignment", "Alignment with DOH and hospital priorities", "30", "percent"),
  rule("weight.patient_impact", "Patient care impact", "30", "percent"),
  rule("weight.urgency", "Urgency or risk of service disruption", "20", "percent"),
  rule("weight.readiness", "Readiness (specifications, market scoping, TOR)", "20", "percent"),
  rule("tie.rule", "Tie handling", "HoPE decides; the reason is recorded", "text"),
  rule("override.reason_required", "HoPE may change the ranking order with a recorded reason", "Yes", "boolean"),
];

const RANKING_RULES_V2: PolicyRule[] = RANKING_RULES_V1.map((item) => {
  if (item.parameter === "weight.urgency") return { ...item, value: "25" };
  if (item.parameter === "weight.readiness") return { ...item, value: "15" };

  return item;
});

const CAF_RULES: PolicyRule[] = [
  rule("caf.lock_on_issue", "Certified amount is locked when the CAF is issued", "Yes", "boolean"),
  rule("caf.numbering_reset", "CAF numbering restarts every fiscal year", "Yes", "boolean"),
  rule("caf.supersede_authority", "Who may supersede an issued CAF", "Budget Officer, with a recorded reason", "text"),
  rule("caf.overspend", "Request above the remaining allocation", "Blocked — no override", "text", "Exception path pending (B2)"),
];

const BULLETIN_RULES: PolicyRule[] = [
  rule("material.definition", "What counts as a material change", "Changes to the ABC, specifications, quantities or eligibility requirements", "text"),
  rule("material.min_extension_days", "Minimum deadline extension for a material change", "7", "calendar_days"),
  rule("numbering", "Bulletin numbering", "Sequential within each procurement activity", "text"),
];

const BID_SECURITY_RULES: PolicyRule[] = [
  rule("cash.percent", "Cash, cashier’s or manager’s check — share of the ABC", "2", "percent"),
  rule("bank_guarantee.percent", "Bank draft, guarantee or irrevocable letter of credit — share of the ABC", "2", "percent"),
  rule("surety.percent", "Surety bond — share of the ABC", "5", "percent"),
  rule("bsd.accepted", "Bid-Securing Declaration accepted", "Yes", "boolean"),
  rule("validity", "Bid security validity", "Same as the bid validity period", "text"),
];

const PERFORMANCE_SECURITY_RULES: PolicyRule[] = [
  rule("cash.percent", "Cash, cashier’s or manager’s check — share of the contract price", "5", "percent"),
  rule("bank_guarantee.percent", "Bank guarantee or irrevocable letter of credit — share of the contract price", "5", "percent"),
  rule("surety.percent", "Surety bond — share of the contract price", "30", "percent"),
  rule("posting.days_after_noa", "Post within this long of NOA receipt", "10", "calendar_days"),
];

const EPA_RULES_V1: PolicyRule[] = [
  rule("epa.definition", "What the EPA condition requires", "Not defined — awaiting BRHMC answer A1", "text"),
  rule("epa.gate_mode", "Gate behaviour until EPA is defined", "Warn only — never blocks the Notice of Award", "text", "Indicative APP and Notice of Award"),
];

const EPA_RULES_V2: PolicyRule[] = [
  rule("epa.definition", "What the EPA condition requires", "", "text"),
  rule("epa.gate_mode", "Gate behaviour once EPA is defined", "Block the Notice of Award until the EPA condition is met", "text", "Notice of Award"),
];

const CALENDAR_RULES: PolicyRule[] = [
  rule("weekend", "Non-working days of the week", "Saturday and Sunday", "text"),
  rule("holiday_source", "Holiday calendar source", "Loaded by the System Administrator — official source pending BRHMC confirmation", "text", "Open decision DR-13"),
  rule("special_working", "Special working days count as working days", "Yes", "boolean"),
  rule("deadline_on_holiday", "A deadline that falls on a non-working day moves to", "The next working day", "text"),
];

const RETENTION_RULES: PolicyRule[] = [
  rule("procurement.retention", "Procurement records and documents", "Keep indefinitely until a retention schedule is approved", "text"),
  rule("audit.retention", "Audit trail", "Keep indefinitely — append-only", "text"),
  rule("hard_delete", "Permanent deletion of procurement or audit records", "Not permitted", "text"),
  rule("disposal.approval", "Disposal at the end of a retention period", "Requires an approved disposal authority", "text"),
];

const SECURITY_RULES: PolicyRule[] = [
  rule("step_up.mechanism", "Step-up re-authentication mechanism", "Password re-confirmation (interim mechanism)", "text", "Mechanism deferred — ADR-013"),
  rule("step_up.scope", "Actions that ask for step-up", "The nine high-risk permissions in the permission catalogue (docs/10 §3)", "text"),
  rule("session.idle_timeout", "Idle session timeout", "30", "minutes"),
  rule("session.absolute_timeout", "Maximum session length", "10", "hours"),
  rule("lockout.failed_attempts", "Lock an account after this many failed sign-ins", "5", "count"),
];

const MONEY_RULES: PolicyRule[] = [
  rule("currency", "Currency", "Philippine peso (PHP) only", "text"),
  rule("amount.precision", "Monetary amounts", "2 decimal places", "text"),
  rule("unit_cost.precision", "Unit costs", "4 decimal places", "text"),
  rule("arithmetic", "Floating-point arithmetic for money", "Never used — totals are computed in centavos", "text"),
];

const MANUAL_OPENING_RULES: PolicyRule[] = [
  rule("checklist.form", "Opening checklist", "Paper checklist signed by the members present", "text"),
  rule("checklist.copies", "Copies kept", "2", "count"),
];

/* ------------------------------------------------------------------ */
/* Policies                                                            */
/* ------------------------------------------------------------------ */

const PILOT_NOTE = "Working values loaded for the BPMS pilot, pending validation (ADR-018).";

export const POLICIES: Policy[] = [
  policyOf({
    id: "pol-mode",
    code: "procurement.mode_conditions",
    title: "Procurement mode conditions and ABC ceilings",
    category: "Procurement modes",
    description: "Conditions behind the procurement mode recommendation. The system recommends a mode; an authorised person always decides.",
    openDecision: "A4",
    ownerOfficeId: "off-bacsec",
    usedBy: ["Mode recommendation on procurement activities", "Procurement modes list"],
    workaroundId: "WA-PRC-01",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: LOADED_AT, changeNote: PILOT_NOTE, rules: MODE_RULES_V1 }],
  }),
  policyOf({
    id: "pol-timelines",
    code: "procurement.timelines",
    title: "Procurement timelines and day counts",
    category: "Timelines",
    description: "Posting periods, conference lead times and processing windows used for deadlines, reminders and overdue flags.",
    openDecision: "A6",
    ownerOfficeId: "off-bacsec",
    usedBy: ["Calendar of Activities", "Deadline reminders and overdue flags", "Bid bulletin checks"],
    workaroundId: "WA-PRC-02",
    versions: [
      { version: 1, status: "superseded", effectiveFrom: PILOT_START, effectiveTo: "2026-07-31", activatedAt: "2026-06-01T08:42:00+08:00", changeNote: PILOT_NOTE, rules: TIMELINE_RULES_V1 },
      {
        version: 2,
        status: "active",
        effectiveFrom: "2026-08-01",
        effectiveTo: "2026-09-30",
        activatedAt: "2026-07-28T10:02:00+08:00",
        changeNote: "Added the bid-bulletin lead time requested by the BAC Secretariat.",
        rules: TIMELINE_RULES_V2,
        draftId: "pdr-timelines-2",
      },
      {
        version: 3,
        status: "scheduled",
        effectiveFrom: "2026-10-01",
        activatedAt: "2026-09-08T14:05:00+08:00",
        changeNote: "Post-qualification window shortened to 7 days and day-count wording clarified (values still pending validation).",
        rules: TIMELINE_RULES_V3,
        draftId: "pdr-timelines-3",
      },
    ],
  }),
  policyOf({
    id: "pol-opening",
    code: "bidding.opening_quorum",
    title: "Bid opening quorum, authorisers and observers",
    category: "Bidding",
    description: "Who must be present before sealed bids can be opened, and how many authorisers unlock them together.",
    openDecision: "DR-7",
    ownerOfficeId: "off-bac",
    usedBy: ["Bid opening — quorum and authoriser checks"],
    workaroundId: "WA-BID-01",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: "2026-06-01T08:44:00+08:00", changeNote: PILOT_NOTE, rules: OPENING_RULES_V1 }],
  }),
  policyOf({
    id: "pol-supplier-docs",
    code: "supplier.eligibility_documents",
    title: "Supplier eligibility documents and validity",
    category: "Suppliers",
    description: "Documents a supplier uploads before approval, how long each stays valid, and what happens when one expires.",
    openDecision: "A9",
    ownerOfficeId: "off-bacsec",
    usedBy: ["Supplier registration review", "Document expiry warnings"],
    workaroundId: "WA-SUP-01",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: "2026-06-01T08:46:00+08:00", changeNote: PILOT_NOTE, rules: SUPPLIER_DOC_RULES }],
  }),
  policyOf({
    id: "pol-ranking",
    code: "planning.ranking_criteria",
    title: "Project ranking criteria and weights",
    category: "Planning",
    description: "Criteria and weights for ordering project proposals before the HoPE selects which proceed.",
    openDecision: "C1",
    ownerOfficeId: "off-planning",
    usedBy: ["Ranking portal"],
    workaroundId: "WA-PLN-01",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: "2026-06-01T08:48:00+08:00", changeNote: PILOT_NOTE, rules: RANKING_RULES_V1 }],
  }),
  policyOf({
    id: "pol-caf",
    code: "budget.caf_controls",
    title: "CAF issuance and amount lock",
    category: "Budget",
    description: "Controls on the Certificate of Availability of Funds: numbering, locking of the certified amount and supersession.",
    openDecision: "B1",
    ownerOfficeId: "off-budget",
    usedBy: ["CAF issuance", "Funding availability check"],
    workaroundId: "WA-BUD-01",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: "2026-06-01T08:50:00+08:00", changeNote: PILOT_NOTE, rules: CAF_RULES }],
  }),
  policyOf({
    id: "pol-bulletin",
    code: "procurement.bulletin_extension",
    title: "Bid bulletin material changes and deadline extension",
    category: "Timelines",
    description: "When a bid bulletin counts as a material change and how far the deadline moves.",
    openDecision: "A11",
    ownerOfficeId: "off-bacsec",
    usedBy: ["Bid bulletins"],
    workaroundId: "WA-PRC-03",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: "2026-06-01T08:52:00+08:00", changeNote: PILOT_NOTE, rules: BULLETIN_RULES }],
  }),
  policyOf({
    id: "pol-bid-security",
    code: "bidding.bid_security",
    title: "Bid security forms and amounts",
    category: "Bidding",
    description: "Acceptable forms of bid security and the share of the ABC each must cover.",
    openDecision: "DR-12",
    ownerOfficeId: "off-bacsec",
    usedBy: ["Bid security recording and validation"],
    workaroundId: "WA-BID-02",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: "2026-06-01T08:54:00+08:00", changeNote: PILOT_NOTE, rules: BID_SECURITY_RULES }],
  }),
  policyOf({
    id: "pol-perf-security",
    code: "contract.performance_security",
    title: "Performance security",
    category: "Award & contract",
    description: "Acceptable forms of performance security, amounts, and the posting window after the Notice of Award.",
    openDecision: "DR-12",
    ownerOfficeId: "off-procurement",
    usedBy: ["Contract preparation — performance security check"],
    workaroundId: "WA-CON-01",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: "2026-06-01T08:56:00+08:00", changeNote: PILOT_NOTE, rules: PERFORMANCE_SECURITY_RULES }],
  }),
  policyOf({
    id: "pol-epa",
    code: "award.epa_condition",
    title: "EPA condition before the Notice of Award",
    category: "Award & contract",
    description: "The documentation applies an “EPA” condition at the Indicative APP and before the Notice of Award, but no document defines it. The gate warns only until BRHMC answers.",
    openDecision: "A1",
    ownerOfficeId: "off-bacsec",
    usedBy: ["Indicative APP gate", "Notice of Award gate"],
    workaroundId: "WA-AWD-01",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: "2026-06-01T08:58:00+08:00", changeNote: PILOT_NOTE, rules: EPA_RULES_V1 }],
  }),
  policyOf({
    id: "pol-calendar",
    code: "calendar.working_days",
    title: "Working-day convention and holiday calendar",
    category: "Calendar",
    description: "Which days count as working days when a rule is stated in working days, and where the holiday calendar comes from.",
    openDecision: "DR-13",
    ownerOfficeId: "off-bacsec",
    usedBy: ["Working-day deadline calculations", "Holiday calendar"],
    workaroundId: "WA-PLT-01",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: "2026-06-01T09:00:00+08:00", changeNote: PILOT_NOTE, rules: CALENDAR_RULES }],
  }),
  policyOf({
    id: "pol-retention",
    code: "records.retention",
    title: "Records retention and disposal",
    category: "Records",
    description: "How long procurement and audit records are kept. Nothing is deleted until a retention schedule is approved.",
    openDecision: "F1",
    ownerOfficeId: "off-omcc",
    usedBy: ["Document retention metadata", "Audit trail"],
    workaroundId: "WA-PLT-02",
    versions: [{ version: 1, status: "active", effectiveFrom: PILOT_START, activatedAt: "2026-06-01T09:02:00+08:00", changeNote: PILOT_NOTE, rules: RETENTION_RULES }],
  }),
  policyOf({
    id: "pol-security",
    code: "security.step_up_sessions",
    title: "Step-up re-authentication and session limits",
    category: "Security",
    description: "How high-risk actions re-confirm identity, session limits and the sign-in lockout threshold.",
    openDecision: "E3",
    ownerOfficeId: "off-it",
    usedBy: ["Sign-in and session handling", "Step-up confirmation dialogs"],
    workaroundId: "WA-PLT-03",
    versions: [
      {
        version: 1,
        status: "active",
        effectiveFrom: PILOT_START,
        activatedAt: "2026-06-01T09:04:00+08:00",
        changeNote: "Enforcement points built; mechanism proposed by BRHMC IT and awaiting confirmation.",
        rules: SECURITY_RULES,
        validation: "pending",
        legalSource: "Permission catalogue docs/10 §3 and ADR-013 — proposed by BRHMC IT, awaiting confirmation (E3)",
        sectionReference: "docs/10 §3; ADR-013",
      },
    ],
  }),
  policyOf({
    id: "pol-money",
    code: "platform.money",
    title: "Currency and monetary precision",
    category: "Platform",
    description: "How amounts are stored and totalled. A technical decision recorded in the decision register — not a legal value.",
    openDecision: null,
    ownerOfficeId: "off-it",
    usedBy: ["Every amount in the system"],
    workaroundId: null,
    versions: [
      {
        version: 1,
        status: "superseded",
        effectiveFrom: PILOT_START,
        effectiveTo: "2026-09-06",
        activatedAt: "2026-06-01T09:06:00+08:00",
        changeNote: "Loaded with the platform; source to be confirmed.",
        rules: MONEY_RULES,
        sectionReference: "WA-PLT-04",
      },
      {
        version: 2,
        status: "active",
        effectiveFrom: "2026-09-07",
        activatedAt: "2026-09-07T09:00:00+08:00",
        changeNote: "Source confirmed — ADR-016 approved; values unchanged.",
        rules: MONEY_RULES,
        validation: "validated",
        legalSource: "Decision register ADR-016 — Monetary precision (approved 6 Sep 2026)",
        sectionReference: "docs/09 ADR-016",
        validationEvidence: "Approved by the project owner at the architecture review on 6 Sep 2026 (technical decision).",
        draftId: "pdr-money-2",
      },
    ],
  }),
  policyOf({
    id: "pol-manual-opening",
    code: "bidding.manual_opening_checklist",
    title: "Interim paper checklist for bid openings",
    category: "Bidding",
    description: "Paper checklist used for openings held before the electronic opening record was in use.",
    openDecision: null,
    ownerOfficeId: "off-bacsec",
    usedBy: ["Openings held before 1 Aug 2026 (records only)"],
    workaroundId: "WA-BID-00",
    versions: [
      { version: 1, status: "superseded", effectiveFrom: PILOT_START, effectiveTo: "2026-07-31", activatedAt: "2026-06-01T09:08:00+08:00", changeNote: "Interim measure for the first two months of the pilot.", rules: MANUAL_OPENING_RULES },
    ],
    retired: {
      at: "2026-07-31T17:30:00+08:00",
      reason: "The electronic opening record replaced the paper checklist from 1 Aug 2026. Kept for the records of earlier openings.",
    },
  }),
];

/* ------------------------------------------------------------------ */
/* Draft versions (policy version activation workflow)                 */
/* ------------------------------------------------------------------ */

interface DraftSeed {
  id: string;
  policyId: string;
  policyCode: string;
  policyTitle: string;
  version: number;
  basedOnVersion: number | null;
  status: PolicyDraft["status"];
  effectiveFrom: string;
  changeNote: string;
  rules: PolicyRule[];
  preparedAt: string;
  validation?: PolicyValidation;
  legalSource?: string;
  sectionReference?: string | null;
  validationEvidence?: string;
  activatedAt?: string;
  discarded?: { at: string; reason: string };
}

function draftOf(seed: DraftSeed): PolicyDraft {
  const history: HistoryEntry[] = [
    historyEntry(`his-${seed.id}-1`, seed.preparedAt, ADMIN.id, "Draft prepared", { code: "prepare", to: "draft", note: seed.changeNote }),
  ];

  if (seed.activatedAt) {
    history.push(historyEntry(`his-${seed.id}-2`, seed.activatedAt, ADMIN.id, "Activate version", { code: "activate", from: "draft", to: "activated" }));
  }

  if (seed.discarded) {
    history.push(historyEntry(`his-${seed.id}-2`, seed.discarded.at, ADMIN.id, "Discard draft", { code: "discard", from: "draft", to: "discarded", reason: seed.discarded.reason }));
  }

  return {
    id: seed.id,
    status: seed.status,
    officeId: null,
    policyId: seed.policyId,
    policyCode: seed.policyCode,
    policyTitle: seed.policyTitle,
    number: `${seed.policyCode} v${seed.version}`,
    version: seed.version,
    basedOnVersion: seed.basedOnVersion,
    legalSource: seed.legalSource ?? MOCK_LEGAL_SOURCE,
    sectionReference: seed.sectionReference ?? null,
    validation: seed.validation ?? "mock",
    validationEvidence: seed.validationEvidence,
    effectiveFrom: seed.effectiveFrom,
    changeNote: seed.changeNote,
    rules: seed.rules,
    preparedById: ADMIN.id,
    preparedByName: ADMIN.name,
    activatedAt: seed.activatedAt,
    discardedReason: seed.discarded?.reason,
    history,
    createdAt: seed.preparedAt,
    updatedAt: history[history.length - 1].at,
  };
}

export const POLICY_DRAFTS: PolicyDraft[] = [
  draftOf({
    id: "pdr-mode-2",
    policyId: "pol-mode",
    policyCode: "procurement.mode_conditions",
    policyTitle: "Procurement mode conditions and ABC ceilings",
    version: 2,
    basedOnVersion: 1,
    status: "draft",
    effectiveFrom: "2026-10-01",
    changeNote: "Adds Limited Source Bidding and Direct Contracting conditions proposed by the BAC Secretariat. Ceilings unchanged pending BRHMC answer A4.",
    rules: MODE_RULES_V2,
    preparedAt: "2026-09-04T15:30:00+08:00",
    validation: "pending",
    legalSource: "RA 12009 and its IRR — specific sections to be cited by the Legal Unit",
    sectionReference: "To be cited by Legal (A4)",
  }),
  draftOf({
    id: "pdr-opening-2",
    policyId: "pol-opening",
    policyCode: "bidding.opening_quorum",
    policyTitle: "Bid opening quorum, authorisers and observers",
    version: 2,
    basedOnVersion: 1,
    status: "draft",
    effectiveFrom: "2026-10-01",
    changeNote: "Quorum expressed as a majority of the seven BAC members, as suggested by the BAC Chairperson. Still pending validation (DR-7).",
    rules: OPENING_RULES_V2,
    preparedAt: "2026-09-09T11:20:00+08:00",
    sectionReference: "WA-BID-01",
  }),
  draftOf({
    id: "pdr-ranking-2",
    policyId: "pol-ranking",
    policyCode: "planning.ranking_criteria",
    policyTitle: "Project ranking criteria and weights",
    version: 2,
    basedOnVersion: 1,
    status: "draft",
    effectiveFrom: "2026-11-02",
    changeNote: "Rebalanced after the FY 2027 ranking round: urgency raised to 25%, readiness lowered to 15% (weights pending validation, C1).",
    rules: RANKING_RULES_V2,
    preparedAt: "2026-09-02T09:00:00+08:00",
    sectionReference: "WA-PLN-01",
  }),
  draftOf({
    id: "pdr-epa-2",
    policyId: "pol-epa",
    policyCode: "award.epa_condition",
    policyTitle: "EPA condition before the Notice of Award",
    version: 2,
    basedOnVersion: 1,
    status: "draft",
    effectiveFrom: "2026-10-15",
    changeNote: "Prepared so the gate can block once BRHMC defines EPA (A1). Cannot be activated until the requirement is written in.",
    rules: EPA_RULES_V2,
    preparedAt: "2026-09-10T15:45:00+08:00",
    sectionReference: "WA-AWD-01",
  }),
  draftOf({
    id: "pdr-timelines-2",
    policyId: "pol-timelines",
    policyCode: "procurement.timelines",
    policyTitle: "Procurement timelines and day counts",
    version: 2,
    basedOnVersion: 1,
    status: "activated",
    effectiveFrom: "2026-08-01",
    changeNote: "Added the bid-bulletin lead time requested by the BAC Secretariat.",
    rules: TIMELINE_RULES_V2,
    preparedAt: "2026-07-27T14:10:00+08:00",
    activatedAt: "2026-07-28T10:02:00+08:00",
    sectionReference: "WA-PRC-02",
  }),
  draftOf({
    id: "pdr-timelines-3",
    policyId: "pol-timelines",
    policyCode: "procurement.timelines",
    policyTitle: "Procurement timelines and day counts",
    version: 3,
    basedOnVersion: 2,
    status: "activated",
    effectiveFrom: "2026-10-01",
    changeNote: "Post-qualification window shortened to 7 days and day-count wording clarified (values still pending validation).",
    rules: TIMELINE_RULES_V3,
    preparedAt: "2026-09-07T16:25:00+08:00",
    activatedAt: "2026-09-08T14:05:00+08:00",
    sectionReference: "WA-PRC-02",
  }),
  draftOf({
    id: "pdr-money-2",
    policyId: "pol-money",
    policyCode: "platform.money",
    policyTitle: "Currency and monetary precision",
    version: 2,
    basedOnVersion: 1,
    status: "activated",
    effectiveFrom: "2026-09-07",
    changeNote: "Source confirmed — ADR-016 approved; values unchanged.",
    rules: MONEY_RULES,
    preparedAt: "2026-09-06T16:00:00+08:00",
    activatedAt: "2026-09-07T09:00:00+08:00",
    validation: "validated",
    legalSource: "Decision register ADR-016 — Monetary precision (approved 6 Sep 2026)",
    sectionReference: "docs/09 ADR-016",
    validationEvidence: "Approved by the project owner at the architecture review on 6 Sep 2026 (technical decision).",
  }),
  draftOf({
    id: "pdr-bidsec-2",
    policyId: "pol-bid-security",
    policyCode: "bidding.bid_security",
    policyTitle: "Bid security forms and amounts",
    version: 2,
    basedOnVersion: 1,
    status: "discarded",
    effectiveFrom: "2026-09-15",
    changeNote: "Proposed a single 2% rate for all cash and bank instruments and a 150-day validity.",
    rules: BID_SECURITY_RULES.map((item) => (item.parameter === "validity" ? { ...item, value: "150 calendar days" } : item)),
    preparedAt: "2026-09-01T10:40:00+08:00",
    discarded: { at: "2026-09-03T11:30:00+08:00", reason: "Rates could not be confirmed with the BAC Secretariat — keep version 1 until DR-12 is answered." },
    sectionReference: "WA-BID-02",
  }),
];
