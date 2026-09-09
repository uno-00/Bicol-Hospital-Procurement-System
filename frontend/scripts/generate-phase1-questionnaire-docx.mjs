import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Document, Packer, Paragraph, TextRun } from "docx";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.resolve(
  __dirname,
  "../../docs/PHASE-1-REMAINING-INFORMATION-REQUEST.docx",
);

function title(text) {
  return new Paragraph({
    spacing: { after: 120 },
    children: [new TextRun({ text, bold: true, size: 32, font: "Arial" })],
  });
}

function subtitle(text) {
  return new Paragraph({
    spacing: { after: 200 },
    children: [new TextRun({ text, bold: true, size: 28, font: "Arial" })],
  });
}

function body(text, options = {}) {
  return new Paragraph({
    spacing: { after: 120 },
    children: [
      new TextRun({
        text,
        size: 22,
        font: "Arial",
        bold: options.bold ?? false,
        italics: options.italics ?? false,
      }),
    ],
  });
}

function blank(label = "") {
  const prefix = label ? `${label} ` : "";
  return new Paragraph({
    spacing: { after: 160 },
    children: [
      new TextRun({ text: prefix, size: 22, font: "Arial" }),
      new TextRun({
        text: "_______________________________________________",
        size: 22,
        font: "Arial",
      }),
    ],
  });
}

function sectionHeader(text) {
  return new Paragraph({
    spacing: { before: 240, after: 160 },
    children: [new TextRun({ text, bold: true, size: 24, font: "Arial" })],
  });
}

function checkboxLine(text) {
  return body(`[ ] ${text}`);
}

const children = [
  title("BRHMC PROCUREMENT MANAGEMENT SYSTEM (BPMS)"),
  subtitle("PHASE 1 — REMAINING INFORMATION REQUEST"),
  body("For: BAC Secretariat, Planning / Budget Unit, HoPE Office"),
  body(
    "Purpose: Close the remaining gaps so Phase 1 (Planning through Indicative APP and DBM package record) can be fully built, tested, and signed off.",
  ),
  body(
    "Note: Items marked [ANSWERED] were already provided in the earlier U1–U15 response. Please confirm or correct those if needed. All other items still need an answer.",
    { italics: true },
  ),
  blank("Date requested:"),
  blank("Needed by:"),

  sectionHeader("PART A — CONFIRM EARLIER ANSWERS (U1–U15)"),
  body("Please confirm these are still correct:"),
  body("[ANSWERED] U1. One proposal can be single-project or multi-item/sub-project — both options apply."),
  body("Confirm: [ ] Yes   [ ] No   Correction:"),
  blank(),
  body("[ANSWERED] U2. HGDG, Market Scoping, TOR, and WFP are part of the proposal but use different print formats."),
  body("Confirm: [ ] Yes   [ ] No   Correction:"),
  blank(),
  body("[ANSWERED] U3. Multi-year projects record estimated amount broken down per year."),
  body("Confirm: [ ] Yes   [ ] No   Correction:"),
  blank(),
  body("[ANSWERED] U4. Indicative PPMP is prepared once per division for every Budget Call, plus a consolidated agency Indicative PPMP."),
  body("Confirm: [ ] Yes   [ ] No   Correction:"),
  blank(),
  body("[ANSWERED] U5. HoPE assigns ranking per project and may exclude a project from the final list."),
  body("Confirm: [ ] Yes   [ ] No   Correction:"),
  blank(),
  body("[ANSWERED] U6. Only one Budget Call may be open at a time."),
  body("Confirm: [ ] Yes   [ ] No   Correction:"),
  blank(),
  body("[ANSWERED] U8–U14. Official form links were provided (Proposal, HGDG, Market Scoping, TOR, WFP, PPMP, BP202)."),
  body("Confirm links are current and correct: [ ] Yes   [ ] No"),
  blank("Updated links:"),
  body("[PARTIAL] U15. Indicative APP shall use the GPPB-prescribed format."),
  body("Confirm: [ ] Yes   [ ] No"),
  blank("Please attach blank GPPB Indicative APP template:"),
  body("[PARTIAL] U13/U14. Both PPMP and BP202 links pointed to the same spreadsheet."),
  blank("Please confirm correct PPMP link:"),
  blank("Please confirm correct BP202 link:"),

  sectionHeader("PART B — URGENT BLOCKERS (WORK CANNOT FINISH WITHOUT THESE)"),
  body("B1. EPA (please define full term)", { bold: true }),
  body("Reference: A1 / Decision Register #1"),
  body("1. What is the full term for \"EPA\"?"),
  blank("Answer:"),
  body("2. What does EPA require in practice?"),
  blank("Answer:"),
  body("3. At Indicative APP stage, what must be true before the APP can be generated, approved, or locked?"),
  blank("Answer:"),
  body("4. What should the system block if EPA is not satisfied?"),
  blank("Answer:"),
  body("5. Who confirms or records EPA compliance?"),
  blank("Answer:"),

  body("B2. Project ranking (complete U7)", { bold: true }),
  body("Reference: C1 / U7 / Decision Register #2"),
  body("[PARTIAL ANSWER RECEIVED] HoPE indicates a numerical value that serves as the project ranking."),
  body("Please complete the following:"),
  body("B2a. Who enters the rank?"),
  checkboxLine("HoPE only"),
  checkboxLine("Separate authorized ranking user before HoPE"),
  blank("Other:"),
  body("B2b. What criteria guide the rank number (even if judgement-based)?"),
  blank("Answer:"),
  body("B2c. Is ranking always a numeric value, or can it also be manual ordering (drag-and-drop)?"),
  blank("Answer:"),
  body("B2d. If two projects receive the same rank number, how is the tie resolved?"),
  blank("Answer:"),
  body("B2e. Can HoPE include a lower-ranked project while excluding a higher-ranked one?"),
  body("[ ] Yes   [ ] No"),
  body("If yes, must the system require a written reason? [ ] Yes   [ ] No"),
  body("B2f. When HoPE excludes a project from the final list, must a reason be recorded?"),
  body("[ ] Yes   [ ] No"),
  body("B2g. Is ranking done per Budget Call using only approved proposals for that call?"),
  body("[ ] Yes   [ ] No"),
  blank("If no, explain eligibility:"),

  body("B3. HoPE selection and Indicative APP approval", { bold: true }),
  body("Reference: C2 — Approval and delegation matrix (Phase 1 portion only)"),
  body("For each step, state who acts, in what order, and whether authority is delegated today:"),
  blank("Consolidate division PPMP — Who / Order / Delegated? Y/N / Notes:"),
  blank("Consolidate agency PPMP — Who / Order / Delegated? Y/N / Notes:"),
  blank("Generate BP202/WFP — Who / Order / Delegated? Y/N / Notes:"),
  blank("Assign project rank (HoPE) — Who / Order / Delegated? Y/N / Notes:"),
  blank("HoPE selection / exclusion — Who / Order / Delegated? Y/N / Notes:"),
  blank("Generate Indicative APP — Who / Order / Delegated? Y/N / Notes:"),
  blank("Review Indicative APP — Who / Order / Delegated? Y/N / Notes:"),
  blank("Approve Indicative APP — Who / Order / Delegated? Y/N / Notes:"),
  blank("Lock Indicative APP — Who / Order / Delegated? Y/N / Notes:"),
  blank("Prepare DBM submission package — Who / Order / Delegated? Y/N / Notes:"),
  blank("Mark DBM package as submitted — Who / Order / Delegated? Y/N / Notes:"),
  blank("Attach approval/delegation matrix if available:"),

  body("B4. DBM submission package", { bold: true }),
  body("Reference: G5 / P1-015"),
  body("1. Is DBM submission manual (staff sends outside the system) or is there a system to connect to?"),
  blank("Answer:"),
  body("2. What must the system record for the DBM submission package (fields, attachments, reference numbers, dates)?"),
  blank("Answer:"),
  body("3. Who is authorized to mark a package as \"prepared\" vs \"submitted\"?"),
  blank("Answer:"),
  body("4. How should the system handle submission status?"),
  checkboxLine("Track preparation only"),
  checkboxLine("Allow manual \"submitted\" confirmation with evidence"),
  checkboxLine("Integrated submission required"),
  blank("Other:"),

  sectionHeader("PART C — PLANNING WORKFLOW RULES"),
  body("C1. Mandatory planning documents", { bold: true }),
  body("Reference: G2"),
  body("Which are mandatory for every proposal?"),
  checkboxLine("HGDG"),
  checkboxLine("Market Scoping"),
  checkboxLine("Terms of Reference"),
  checkboxLine("Work and Financial Plan"),
  body("Which depend on project type? Describe by type:"),
  blank(),
  blank(),

  body("C2. Proposal review route", { bold: true }),
  body("Reference: G3"),
  body("After Division Head endorses a proposal:"),
  body("1. Does Planning review it before PPMP eligibility? [ ] Yes   [ ] No"),
  body("2. Does Budget review it before PPMP eligibility? [ ] Yes   [ ] No"),
  body("3. Does the route change by amount or project type? [ ] Yes   [ ] No"),
  blank("If yes, provide rules:"),
  body("4. What is the final state a proposal must reach before it can enter Indicative PPMP consolidation?"),
  checkboxLine("Endorsed"),
  checkboxLine("Approved by Planning"),
  blank("Other:"),

  body("C3. Multi-Year Contract Authority (MYCA)", { bold: true }),
  body("Reference: G4"),
  body("1. When is MYCA required?"),
  blank("Answer:"),
  body("2. What information and evidence must be recorded?"),
  blank("Answer:"),
  body("3. Who reviews / approves MYCA?"),
  blank("Answer:"),
  body("4. Does MYCA affect HoPE selection, Indicative APP inclusion, or both?"),
  blank("Answer:"),

  body("C4. Budget Call rules", { bold: true }),
  body("Reference: G1"),
  body("1. What information must a Budget Call contain besides fiscal year and title?"),
  blank("Answer:"),
  body("2. Who may open and close a Budget Call?"),
  blank("Answer:"),
  body("3. Are there eligibility rules on which divisions/offices may submit?"),
  blank("Answer:"),

  sectionHeader("PART D — OFFICIAL FORMS AND PRINT OUTPUT"),
  body("Please provide blank copies of the forms currently in use (attach or link):"),
  blank("D1. Project Proposal — [ANSWERED] U8 — Link/attachment:"),
  blank("D2. HGDG — [ANSWERED] U9 — Link/attachment:"),
  blank("D3. Market Scoping — [ANSWERED] U10 — Link/attachment:"),
  blank("D4. Terms of Reference — [ANSWERED] U11 — Link/attachment:"),
  blank("D5. Work and Financial Plan — [ANSWERED] U12 — Link/attachment:"),
  blank("D6. Indicative PPMP — [ANSWERED] U13 — confirm link:"),
  blank("D7. BP202 — [ANSWERED] U14 — confirm link:"),
  blank("D8. Indicative APP (GPPB format) — STILL NEEDED — Link/attachment:"),
  blank("D9. DBM submission cover sheet / checklist — STILL NEEDED — Link/attachment:"),
  blank("Current version / date of the forms:"),
  body("Must the system produce a printable PDF matching the official layout? [ ] Yes   [ ] No"),

  sectionHeader("PART E — CONTROLS NEEDED FOR SIGN-OFF (RECOMMENDED BEFORE UAT)"),
  body("E1. Segregation of duties (Phase 1)", { bold: true }),
  body("Reference: C3 — Phase 1 portion"),
  body("Can the same person perform these pairs on the same project?"),
  body("Create proposal → Approve proposal — Allowed? [ ] Yes   [ ] No"),
  body("Endorse proposal → Approve proposal — Allowed? [ ] Yes   [ ] No"),
  body("Rank project → Approve Indicative APP — Allowed? [ ] Yes   [ ] No"),
  body("Generate Indicative APP → Approve Indicative APP — Allowed? [ ] Yes   [ ] No"),
  body("Approve Indicative APP → Lock Indicative APP — Allowed? [ ] Yes   [ ] No"),
  body("Other incompatible combinations:"),
  blank(),
  blank(),

  body("E2. Electronic approval evidence", { bold: true }),
  body("Reference: D1 — Phase 1 portion"),
  body("For Indicative APP approval and lock, what counts as acceptable evidence?"),
  checkboxLine("Password re-entry / step-up"),
  checkboxLine("Digital signature"),
  checkboxLine("Uploaded signed PDF"),
  blank("Other:"),

  body("E3. Office visibility", { bold: true }),
  body("Reference: C4 — Phase 1 portion"),
  body("1. Who may view all divisions' proposals during ranking and APP consolidation?"),
  blank("Answer:"),
  body("2. Who may view only their own division's proposals?"),
  blank("Answer:"),

  sectionHeader("PART F — OPTIONAL BUT HELPFUL"),
  body("1. Are there standard rank ranges (e.g. 1 = highest priority) or can HoPE use any number?"),
  blank("Answer:"),
  body("2. Should excluded projects remain visible in audit/history after HoPE selection?"),
  body("[ ] Yes   [ ] No"),
  body("3. After Indicative APP is locked, what is the approved process for changes (revision, supplemental APP, new Budget Call)?"),
  blank("Answer:"),
  body("4. Is there an existing legacy system or spreadsheet for Indicative APP that must be matched?"),
  blank("Answer:"),

  sectionHeader("PRIORITY — ANSWER THESE FIRST IF TIME IS LIMITED"),
  body("If BRHMC can only answer a few items first, please prioritize these six:"),
  body("1. B1 — EPA (full term, rules, and what to block at Indicative APP)"),
  body("2. B2d — Tie-breaking for equal rank numbers"),
  body("3. B2e — HoPE override rules and whether a reason is required"),
  body("4. B3 — Who approves and locks Indicative APP"),
  body("5. B4 — DBM submission record rules"),
  body("6. D8 — Blank GPPB Indicative APP template"),

  sectionHeader("RETURN SHEET"),
  blank("Returned by:"),
  blank("Position:"),
  blank("Office:"),
  blank("Date:"),
  body("Notes / attachments included:"),
  blank(),
  blank(),
  blank(),
];

const doc = new Document({
  sections: [{ properties: {}, children }],
});

const buffer = await Packer.toBuffer(doc);
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, buffer);
console.log(`Wrote ${outputPath}`);
