/**
 * Labels the Administration module shows wherever a value is not yet
 * confirmed by BRHMC (ADR-018). They are constants so every screen words them
 * identically. (Constant names are historical; the wording is what users see.)
 */
export const MOCK_LEGAL_SOURCE = "To be confirmed by BRHMC and Legal";

export const SAMPLE_VALUE_LABEL = "Value pending BRHMC confirmation";

export const SAMPLE_CALENDAR_LABEL = "Holiday calendar — source pending BRHMC confirmation (DR-13)";

export const SAMPLE_STRUCTURE_LABEL = "Office structure pending BRHMC confirmation (C4)";

export const PROVISIONAL_ROLES_LABEL = "Role bundles pending BRHMC approval (C2)";

/** Actor used for events the platform records on its own (lockouts, retries). */
export const SYSTEM_ACTOR = { id: "system", name: "BPMS (automatic)" };

export interface OpenDecision {
  title: string;
  owner: string;
  source: string;
}

/**
 * Open items referenced by policies and reference data — questions in
 * docs/brhmc/QUESTIONS-FOR-BRHMC.md (A1…) and open decisions in docs/09 Part 2 (DR-n).
 */
export const OPEN_DECISIONS: Record<string, OpenDecision> = {
  A1: { title: "What “EPA” means and what it blocks", owner: "BAC Secretariat", source: "Questions for BRHMC, A1 (urgent)" },
  A2: { title: "Who unlocks sealed bids (key custody)", owner: "BAC Secretariat and BRHMC IT", source: "Questions for BRHMC, A2 (urgent)" },
  A3: { title: "Bid opening quorum, video and observers", owner: "BAC Secretariat", source: "Questions for BRHMC, A3" },
  A4: { title: "Procurement modes and the conditions for each", owner: "BAC Secretariat", source: "Questions for BRHMC, A4" },
  A5: { title: "Required documents at each stage", owner: "BAC Secretariat", source: "Questions for BRHMC, A5" },
  A6: { title: "Deadlines, day counts and non-working days", owner: "BAC Secretariat", source: "Questions for BRHMC, A6" },
  A9: { title: "Supplier documents and their validity", owner: "BAC Secretariat", source: "Questions for BRHMC, A9" },
  A11: { title: "Bid bulletins — material changes and extensions", owner: "BAC Secretariat", source: "Questions for BRHMC, A11" },
  B1: { title: "CAF form, numbering and changes after issuance", owner: "Budget Officer", source: "Questions for BRHMC, B1" },
  B5: { title: "Supplemental APP — when and how", owner: "Budget Officer", source: "Questions for BRHMC, B5" },
  C1: { title: "How project proposals are ranked", owner: "HoPE and Planning", source: "Questions for BRHMC, C1 (urgent)" },
  C2: { title: "Approval and delegation matrix", owner: "HoPE and management", source: "Questions for BRHMC, C2" },
  C4: { title: "Organisational structure and cross-office visibility", owner: "HoPE and management", source: "Questions for BRHMC, C4" },
  C6: { title: "Version 1 scope — public portal and framework agreements", owner: "HoPE and management", source: "Questions for BRHMC, C6" },
  E3: { title: "Multi-factor authentication method", owner: "BRHMC IT", source: "Questions for BRHMC, E3" },
  F1: { title: "Records retention and disposal", owner: "Records Management and DPO", source: "Questions for BRHMC, F1" },
  G5: { title: "DBM submission — manual or connected", owner: "Planning", source: "Questions for BRHMC, G5" },
  A12: { title: "PhilGEPS — manual posting or connected", owner: "BAC Secretariat", source: "Questions for BRHMC, A12" },
  "DR-6": { title: "Bid-opening video — blocking requirement or evidence", owner: "BAC", source: "Decision register, open item 6" },
  "DR-7": { title: "Bid-opening quorum size and observer requirements", owner: "BAC", source: "Decision register, open item 7" },
  "DR-12": { title: "Legal reference-data values with their legal sources", owner: "BAC Secretariat and Legal", source: "Decision register, open item 12" },
  "DR-13": { title: "Working-day and holiday calendar source", owner: "BAC Secretariat", source: "Decision register, open item 13" },
  "DR-14": { title: "PhilGEPS and DBM integration status", owner: "BRHMC IT and BAC", source: "Decision register, open item 14" },
  "DR-21": { title: "Approved notification channels", owner: "BRHMC", source: "Decision register, open item 21" },
};
