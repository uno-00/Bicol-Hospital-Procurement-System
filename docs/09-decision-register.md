# 09 — Decision Register

Records architectural and project decisions that have been made, and the ones still open. `docs/04-architecture.md` §30 contains ADR-001 through ADR-008; this file continues from ADR-009.

**Purpose:** so a decision made once is not re-argued, and so anyone joining the project can see what was settled, by whom, and why.

| Field | Value |
|---|---|
| Project | BRHMC Procurement Management System (BPMS) |
| Document | 09 — Decision Register |
| Status | Active — updated as decisions are made |
| Last updated | 2026-09-06 |

---

## Part 1 — Approved decisions

Approved by Russelle (project owner) on 2026-09-06 following the architecture review.

### ADR-009 — Module build order

**Decision.** Implementation follows the procurement dependency chain:

P0 Platform Foundation → P1 Planning and Indicative APP → P2 Budget Allocation and Final APP → P2.5 prerequisites carved out of later phases → P3 Procurement Activity and Bidding → P4 Supplier Portal (remainder) → P5 Reports → P6 Related modules → go-live readiness.

Supplier Portal and BAC/MYCA work may proceed in parallel where no dependency conflict exists, but the primary sequence follows the chain above.

**Supersedes.** The build order previously stated in `AGENTS.md` and `README.md`, and the S0–S8 increment sequence in `docs/08-qa-deployment.md` §21. Those files have been amended to point here.

**Consequence.** Phase 3 depends on five capabilities that formally belong to Phases 4 and 6: supplier registration, supplier document validation with expiry, supplier eligibility status, MYCA records, and BAC/TWG assignments. These are pulled forward into slice P2.5. Everything else in the Supplier Portal remains in P4.

**Reason.** The dependency chain is real: a Purchase Request needs an approved plan, which needs planning; a CAF needs a recorded fund, which needs budget allocation. Building against that order avoids stub work that has to be rebuilt.

---

### ADR-010 — MySQL in every environment

**Decision.** MySQL 8.4 for local development, CI, staging, and production. SQLite is not used as the application test database.

**Supersedes.** `docs/08-qa-deployment.md` §5, which lists "SQLite or local Postgres where appropriate" for local development. Postgres is not part of the approved stack.

**Reason.** The specification's most important guarantees depend on MySQL-specific behaviour: row locking on the budget reservation ledger, triggers protecting the audit tables, fixed-precision `DECIMAL` handling, and `utf8mb4` collation. Testing on a different engine would silently skip exactly the concurrency and immutability behaviour that must be proven.

---

### ADR-011 — ULID identifiers

**Decision.** All domain entities use ULID identifiers stored as `CHAR(26)`. Identifier strategies are not mixed without a documented exception recorded as an ADR. Business numbers (PR number, CAF number, APP number) remain separate human-readable identifiers with their own uniqueness rules.

**Documented exception — ordering column, not a second identifier.** The audit hash chain requires a strict, gapless order. ULIDs are time-sortable but two events created within the same millisecond have no guaranteed relative order, so `audit_events` carries an additional monotonic `sequence` column allocated under a lock. This is an ordering mechanism; the identifier remains a ULID.

**Reason.** Procurement records are referenced across the internal workspace, the supplier portal, and potentially a public portal. Sequential integer identifiers in those contexts allow enumeration and leak volume information. ULIDs are time-ordered so index locality remains good, and being human-readable they are materially easier to work with during support and audit investigations.

---

### ADR-012 — BFF session authentication

**Decision.** The browser communicates only with the Next.js application, which forwards requests to Laravel server-side. Session state is carried in an httpOnly, Secure, SameSite=Lax first-party cookie. No long-lived bearer credential is exposed to browser JavaScript.

Laravel retains two separate authentication guards — internal users and supplier accounts — with enforced cross-guard isolation.

**Reason.** A token readable by JavaScript is stealable by any cross-site-scripting flaw. Keeping session handling server-side removes that class of risk entirely, supports the requirement that restricted procurement content is not cached in browser storage, and avoids a same-domain deployment constraint at a point where BRHMC hosting is not yet decided.

---

### ADR-013 — Configurable second factor, mechanism deferred

**Decision.** P0 builds the enforcement points for multi-factor authentication — a provider abstraction, step-up re-authentication middleware, and a per-permission flag marking actions that require step-up — with no specific factor mechanism hard-wired and the default provider disabled.

TOTP is explicitly **not** adopted as the permanent identity architecture. The final mechanism (TOTP, WebAuthn, or agency SSO / identity provider) is decided once BRHMC settles its identity infrastructure, and plugs in without changing authorisation code.

**Reason.** `docs/07` §4.1 requires MFA for privileged operations but §23 lists the identity provider as an unresolved BRHMC decision. Building the enforcement points now and deferring the mechanism satisfies both without committing to something that may be replaced.

---

### ADR-014 — Layered audit integrity

**Decision.** Audit protection has three layers:

1. **Prevention in the application** — no code path exists that updates or deletes an audit event.
2. **Prevention in the database** — a dedicated connection whose credential holds only `INSERT` and `SELECT` on audit tables; the primary application credential has no `UPDATE` or `DELETE` grant on them. Plus `BEFORE UPDATE` and `BEFORE DELETE` triggers rejecting any attempt.
3. **Detection** — SHA-256 over a canonically serialised payload, each event linked to the previous event's hash, with periodic checkpoint rows so verifying long chains stays practical.

The hash chain is supplemental tamper *detection*. It does not replace the prevention layers.

**Open for security review.** The exact canonical serialisation format and the checkpoint anchoring mechanism require review before production, per `docs/07` §12.2.

**Reason.** A hash chain alone tells you evidence was destroyed after the fact. Restricted grants and triggers stop it being destroyed. Both are needed.

---

### ADR-015 — Pluggable malware scanning

**Decision.** A `Scanner` interface with ClamAV as the initial adapter. Uploaded files enter a quarantine state and become available to downstream workflow only after a clean result. Infected files are retained per policy rather than deleted, consistent with the no-hard-delete rule.

**Reason.** `docs/07` §23 lists the scanning engine as an unresolved BRHMC decision. An abstraction lets the engine be replaced without touching document handling.

**Still open.** Where quarantined files are held, for how long, and who is notified. See Part 2, item 8.

---

### ADR-016 — Monetary precision

**Decision.** `DECIMAL(18,2)` for monetary amounts. `DECIMAL(18,4)` for unit costs. Both accessed through the `Money` value object. No floating-point type is ever used for a financial value.

Applies unless a specification explicitly requires different precision for a particular field.

**Assumption to confirm.** Single currency (PHP). The `Money` value object carries a currency field for correctness but no multi-currency behaviour is built. Flag this if foreign-currency contracts are ever in scope.

---

### ADR-017 — Permission-catalogue-first authorisation

**Decision.** Permissions name business capabilities (`budget.caf.issue`, `bidding.open`, `ntp.issue`). Roles are bundles of permissions and carry no authorisation logic of their own. No code path authorises by role name.

The complete catalogue is derived from the documented modules, actors, workflow transitions, approval gates, and organisational scope model, and must be approved before any authorisation-dependent P0 code is written.

**See** `docs/10-permission-catalog.md`.

**Reason.** `docs/07` §5.1 and `docs/04` ARCH-006 both require capability-based checks, and `docs/07` §6 requires that Super Administrator status confers no procurement approval authority. Neither is achievable if permissions are invented ad hoc while building screens.

### ADR-018 — Starting values for BRHMC's choices (5 November 2026)

**Decision.** Choices the law leaves to the Procuring Entity are BRHMC settings with a starting value taken from the IRR or, where the IRR is silent, common government practice, each shown with its source. An administrator with `policy.version.activate` changes them from BRHMC's instruction (Administration → BRHMC settings); each change is a new, audited version. `bpms:load-irr-rules` loads a starting value only where nothing is set. Rules the IRR fixes are not settings.

**Reason.** BRHMC could not answer these questions; the system must work without waiting, and the answers stay changeable.

### ADR-019 — Scope before the client demo (5 November 2026)

**Decision.** (1) Early procurement from the Indicative APP (IRR Sec. 12, the PR-before-Final-APP path) is built after the client demo; until then procurement starts from the locked Final APP, and the Sec. 12.4 award check stays in force. (2) The public transparency portal and framework agreements (Part 2 item 23) are not in scope until the client confirms them; they are not built. Decided by the project owner.

**Reason.** The client asked for the main flow; reworking the PR → CAF → bidding path days before the demo risks the flow that works and is tested.

---

## Part 2 — Open decisions

Nothing here blocks the P0 foundation. Items marked **BLOCKING** stop a specific later phase.

### Blocking specific phases

| # | Decision | Blocks | Who decides |
|---|---|---|---|
| 1 | **What "EPA" means and what rule it enforces.** Referenced in `docs/08` (QA-01, QA-11, UAT-05) and applied at Indicative APP and Notice of Award stages, but defined in no document. **BLOCKING** | P1, P3 | BAC Secretariat |
| 2 | **Ranking methodology** — criteria, scoring method, tie handling, whether HoPE may override the ranking order. **BLOCKING** | P1 | HoPE, Planning |
| 3 | **Sealed-bid key custody** — a server-held key, or split among BAC members so no single person can decrypt. Trade-off: split custody is stronger against insiders but lost shares mean unrecoverable bids. **BLOCKING** | P3 | BRHMC IT + BAC + security review |
| 4 | **CAF bounded-context ownership** — Budget (recommended) or Procurement. `docs/04` line 719 assigns it to both. | P2 | Technical, informed by process owner |
| 5 | **`supplier_accounts` ownership** — Identity (recommended) or Supplier. Defined twice in `docs/05` with different fields. | P0.2 schema | Technical |
| 6 | **Bid-opening video** — blocking requirement or recorded evidence. `docs/07` §8 says mandatory; `docs/03` FR-BID-004 says configurable pending validation. | P3 | BAC |
| 7 | **Bid-opening quorum size** and observer requirements. | P3 | BAC |
| 8 | **Quarantine policy** — where infected uploads are held, retention period, who is notified. | P0.6 | BRHMC IT |
| 9 | **Award context placement** — `Bidding` (recommended) or `Contract`. `docs/04` line 733 lists both. | P3 | Technical |

### Blocking production, not development

| # | Decision | Who decides |
|---|---|---|
| 10 | Office hierarchy and cross-office visibility rules | BRHMC administration |
| 11 | Approval and delegation matrix, and the segregation-of-duties matrix | HoPE, BAC, Legal |
| 12 | All legal reference-data values — thresholds, day counts, procurement mode conditions, document checklists, SLA clocks — each with legal source and effective date | BAC Secretariat + Legal |
| 13 | Working-day and holiday calendar source, and the day-count convention | BAC Secretariat |
| 14 | PhilGEPS and DBM integration status — implemented, tracked-only, or disabled | BRHMC IT + BAC |
| 15 | Electronic signature approach and what counts as acceptable approval evidence | Legal, HoPE |
| 16 | Records retention, archival, and legal hold; recovery point and recovery time objectives; backup retention | Records management, IT, COA liaison |
| 17 | Object storage vendor, and whether cloud storage is permitted at all | BRHMC IT |
| 18 | Accessibility target — WCAG version and conformance level | BRHMC |
| 19 | Performance targets and expected annual procurement and document volume | BRHMC IT |
| 20 | Whether a legacy procurement system or database exists. `docs/08` §16 assumes legacy tables must be preserved | BRHMC IT |
| 21 | Approved notification channels — in-app, email, SMS | BRHMC |
| 22 | Whether reporting requires separate database infrastructure | Technical, once volume is known |
| 23 | Whether the public transparency portal and framework agreements are in committed scope | BRHMC, HoPE |
| 24 | Official form and report layouts — PPMP, BP202, WFP, APP, CAF, NOA, contract, NTP | BAC Secretariat, Budget |
| 25 | Data privacy classification, DPO requirements, and lawful disclosure rules | Data Protection Officer |

### Specification defects found during the documentation cleanup

These are internal inconsistencies in `docs/01`–`docs/08`, not BRHMC decisions. They were found while restoring the tables that DOCX conversion had detached from their sections. **None were fixed in place**, because resolving them means changing specification wording, which needs a deliberate decision rather than a formatting pass.

| # | Defect | Where | Resolve by |
|---|---|---|---|
| 26 | The MYCA gate is specified twice — FR-PRC-003 and FR-MYCA-004 — with different actors and wording. Unclear whether this is one gate or two | `docs/03` | Decide, then amend the losing entry |
| 27 | FR-PRC-003's precondition reads "MYCA applicable or not", which is not a precondition and is not testable | `docs/03` | Rewrite the precondition |
| 28 | The requirement-conventions table declares columns that the actual domain tables do not use (`Function` vs `System Behavior`; `Acceptance` present on only two tables) | `docs/03` §2 | Align the conventions table to reality |
| 29 | The declared traceability chain starts at "BRD Requirement", but no BR-xxx to FR-xxx mapping exists in either document | `docs/03`, `docs/01` | Add the mapping, or amend the declared chain |
| 30 | Ten concepts appear both as aggregate roots (§10) and as entities (§11) with different attributes. Probably the same object described at two levels, but not stated | `docs/04` | Clarify the relationship, or split the tables explicitly |
| 31 | Bounded-context names differ between tables: "Bidding" vs "Bidding & Evaluation", "Workflow" vs "Workflow & Policy". "Budget/Procurement" and "Bidding/Contract" are used but never defined as contexts | `docs/04` | Normalise the names — related to open items 4 and 9 |
| 32 | The MYCA context is defined but has no aggregate root, despite MYCA being a gate on the traceability spine | `docs/04` | Add the aggregate, or state why none is needed |
| 33 | `proposal_documents` is listed in the Planning domain map but never defined as a table | `docs/05` | Define it, or remove the reference |
| 34 | Several rules are stated purely as UI obligations with no server-side counterpart asserted: sealed-bid display suppression, protection of inherited PPMP fields, duplicate-command prevention | `docs/06` §16, §25, §30 | Implementation must enforce these server-side regardless. Amend the wording so the specification does not read as though the browser is the control |
| 35 | §26 states "Source-derived controls are cited inline." No inline citations exist — the text that looked like citations was corrupted artifact residue and has been removed | `docs/07` | Amend the sentence, or add real citations |
| 36 | The illustrative permission strings `award.approve` and `audit.export` do not match the canonical `award.decision.approve` and `audit.trail.export` | `docs/07` §5.1 | Already handled: `docs/10-permission-catalog.md` §1 records that §5.1's examples are illustrative short forms and the catalogue holds the canonical strings |
| 37 | MFA is stated as mandatory here but treated as configurable elsewhere | `docs/07` §4.1 vs §23 | Resolved by ADR-013 (enforcement points built, mechanism deferred). Wording not amended |
| 38 | Local development database given as "SQLite or local Postgres where appropriate" | `docs/08` §5 | Resolved by ADR-010 (MySQL everywhere). Wording not amended |
| 39 | Demo seeder and `DEMO_MODE` for local, "anonymized or synthetic FY data" for staging, sits in tension with the prohibition on fabricated procurement data | `docs/08` §5 | Needs an explicit rule: what synthetic data is permitted, who generates it, and how `DEMO_MODE` is prevented from reaching production |
| 40 | Acronyms used as though established but never defined anywhere: `LCB/HRB`, `BO conflict`, `MR`, `FA`, `DSL`, `HGDG`, `BP202` | `docs/03`, `docs/08` | Add a glossary. `EPA` is tracked separately as blocking item 1 |
| 41 | ASCII flow diagrams and folder trees are unfenced, so markdown collapses each block into a run-on paragraph | `docs/02` §3 §10 §16 §18, `docs/04` §5 §8 §17 §18 §28, `docs/05` | Wrap in code fences — cosmetic, safe to do any time |

---

## Part 3 — How to use this register

**When a decision is made:** add it to Part 1 with the next ADR number, state what it supersedes if anything, and remove the matching item from Part 2.

**When a new question appears:** add it to Part 2 with who can answer it and what it blocks.

**Do not** resolve an open item by picking an answer during implementation. If something is blocked, say so and stop. That rule exists because most of Part 2 concerns legal requirements, and a guess that ends up in a live procurement is a legal problem, not a bug.

`docs/brhmc/QUESTIONS-FOR-BRHMC.md` restates Part 2 as plain questions grouped by who answers them, for sending to the agency.
