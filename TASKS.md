# BPMS Task Checklist

This is the working checklist. Tick a box when the work is actually finished, not when it is started.

**How this differs from `REQUIREMENTS_TRACEABILITY.md`:** this file tracks *what we are doing*. That file tracks *proof that each documented requirement was built and tested*. Both get updated as we go.

Legend: `[ ]` not started · `[~]` in progress · `[x]` done · `[!]` blocked (reason noted inline)

---

## Stage 0 — Documentation pass

- [x] Create this checklist
- [x] `PLAN.md` — plain-English build plan
- [x] Diagrams: lifecycle overview
- [x] Diagrams: Phase 1 Planning (flowchart + swimlane)
- [x] Diagrams: Phase 2 Budget Allocation (flowchart + swimlane)
- [x] Diagrams: Phase 3 Procurement Activity (flowchart + swimlane)
- [x] Diagrams: Phase 4 Supplier Portal (flowchart + swimlane)
- [x] Diagrams: Phase 5 Reports
- [x] Diagrams: Phase 6 Related modules
- [x] Diagrams: procurement status flow (state machine)
- [x] Diagrams: platform mechanics (transition, gate, audit, documents)
- [x] `docs/09-decision-register.md` — 9 approved decisions + open items
- [x] `docs/brhmc/QUESTIONS-FOR-BRHMC.md` — printable question list
- [x] `docs/10-permission-catalog.md` — who can do what
- [x] Update `AGENTS.md` build order to match approved decision
- [x] Update `README.md` build order
- [x] Expand `REQUIREMENTS_TRACEABILITY.md` to cover all phases
- [x] Fix scrambled tables: `docs/01-business-requirements.md` — 10 tables restored
- [x] Fix scrambled tables: `docs/02-process-workflows.md` — 13 tables restored
- [x] Fix scrambled tables: `docs/03-functional-requirements.md` — 19 tables restored
- [x] Fix scrambled tables: `docs/04-architecture.md` — 18 tables restored
- [x] Fix scrambled tables: `docs/05-database-api.md` — 23 tables restored
- [x] Fix scrambled tables: `docs/06-ui-ux.md` — 28 tables restored
- [x] Fix scrambled tables: `docs/07-security-audit.md` — 9 tables restored, 13 citation artifacts removed
- [x] Fix scrambled tables: `docs/08-qa-deployment.md` — 11 tables restored, 10 citation artifacts removed

### Review gate 1
- [ ] Russelle reviews `PLAN.md`
- [ ] Russelle reviews `docs/brhmc/QUESTIONS-FOR-BRHMC.md`
- [ ] Russelle approves `docs/10-permission-catalog.md`
- [ ] Question list sent to BRHMC (BAC Secretariat + Budget Officer)
- [ ] Decide the 16 specification defects in decision register Part 2 items 26–41 (none block P0)

---

## Stage 1 — Foundation (P0)

Nothing here is visible on screen except login. Everything after depends on it.

### P0.0 Scaffold
- [x] Laravel 13 backend created (PHP 8.3+)
- [x] Next.js 16 + TypeScript frontend created
- [ ] Docker Compose: MySQL 8.4, Redis, MinIO, Mailpit *(deferred — native local tools for now)*
- [ ] Queue worker and scheduler containers *(deferred with Docker)*
- [x] `.gitignore`, `.gitattributes` (LF enforcement), `.editorconfig`
- [x] CI pipeline running both test suites against real services
- [x] Module folder skeleton + Support shared kernel (Money, FiscalYear, Clock, Ulid)
- [x] Portable PHP + MySQL local toolchain under `.tools/` + `scripts/dev-env.ps1`

### P0.1 API foundation
- [x] `/api/v1` routing conventions
- [x] Standard error envelope with correlation IDs
- [x] Pagination, filtering, sorting conventions (allowlisted)
- [x] Idempotency key handling on command endpoints
- [x] Optimistic concurrency (version / If-Match)
- [ ] OpenAPI generation + TypeScript type generation

### P0.2 Identity and authorization
- [ ] Permission catalog approved (blocks production role assignments; draft catalog seeded for dev)
- [x] Internal user guard
- [x] Supplier account guard (separate)
- [x] Cross-guard isolation tests
- [x] Users, roles, permissions, effective-dated assignments
- [x] Office hierarchy
- [x] Office scope enforcement (server-side, fails closed)
- [x] Module enable/disable with 403 behaviour
- [x] Four-layer authorization pipeline
- [x] Step-up re-authentication hook (MFA mechanism pluggable, not fixed)

### P0.3 Audit trail
- [x] Append-only audit events
- [x] Restricted database connection (insert/select only)
- [x] Protective triggers blocking update/delete
- [x] SHA-256 hash chain + sequence ordering
- [x] Checkpoint rows
- [x] Chain verification command
- [x] Scoped audit search
- [x] Audit export (itself audited)

### P0.4 Workflow and gates
- [x] Workflow definition registry with versioning
- [x] Workflow instances pinned to definition version
- [x] Transition history
- [x] Work assignments
- [x] Gate interface + registry + result evidence
- [x] Block / warn / allow / override-required outcomes
- [x] Authorized override command with reason
- [x] Segregation-of-duties evaluation hook
- [x] Transactional transition pipeline
- [x] Reusable per-transition test contract (happy / bypass / gate failure)

### P0.5 Policy and numbering
- [x] Legal policies + versions + rules (effective-dated)
- [x] Policy version activation workflow
- [x] Numbering schemes with concurrency-safe sequences
- [x] Working-day / holiday calendar
- [x] Reference data admin API

### P0.6 Documents
- [x] Document artifacts + versions
- [x] Private object storage adapter
- [x] Upload validation (type, MIME, signature, size, filename)
- [x] Scanner abstraction + ClamAV adapter
- [x] Quarantine workflow
- [x] Supersession (no overwrite of approved versions)
- [x] Authorized download / preview
- [x] Access event logging
- [x] Document approval workflow

### P0.7 Notifications
- [x] Event to notification mapping
- [x] In-app notification centre
- [x] Queued email with delivery tracking
- [x] Deadline reminders from configured offsets

### P0.8 Hardening
- [x] Rate limiting on abuse-prone endpoints
- [x] Security headers / CSP
- [x] Dependency audits in CI
- [x] Secrets handling verified
- [x] Backup and restore rehearsal script
- [x] Traceability updated with test evidence for P0-001 … P0-019

### Review gate 2
- [ ] Foundation demo to Russelle
- [ ] All P0 traceability rows marked IMPLEMENTED or VERIFIED

---

## Stage 2 — Phase 1: Planning and Indicative APP

- [x] Budget Call
- [x] Project Proposal
- [x] HGDG
- [x] Market Scoping
- [x] Terms of Reference
- [x] Work and Financial Plan
- [x] Multi-Year Contract Authority flag on proposal
- [x] Proposal review / return / reject workflow
- [x] Consolidated Indicative PPMP per division *(Division Head prepares own division; controlled revision)*
- [x] Database triggers protecting Phase 1 decision records *(selection, ranking, APP, DBM package)*
- [x] Reasons required on proposal return / reject and APP return
- [x] Consolidated BP202 and WFP
- [~] Project ranking portal *(backend done and tested; real ranking method blocked on decision register item 2)*
- [x] HoPE selection of projects *(backend)*
- [x] Consolidated Indicative APP (agency-wide, BAC users) *(backend; approval waits on EPA, item 1)*
- [x] Indicative APP lock *(backend)*
- [~] DBM submission package record *(backend done; official DBM format unconfirmed)*
- [x] Connect the frontend Phase 1 screens to the backend *(opt-in: NEXT_PUBLIC_PLANNING_SOURCE=api; end-to-end checked through the proxy, browser walkthrough still to do)*

### Review gate 3
- [ ] **Demo Phase 1 to BRHMC** — highest-value feedback point
- [ ] Feedback logged and scope adjustments agreed

---

## Stage 3 — Phase 2: Budget Allocation and Final APP

- [x] GAA / fund recording
- [x] Fund distribution to divisions
- [x] Division notification on allocation *(in-app)*
- [x] Allocation confirmation *(with revision path)*
- [x] Fund ledger that prevents over-allocation *(with PR reservations and CAF commitments)*
- [x] Final PPMP and WFP per division *(lines editable on screen; WFP form rows wait on the official layout)*
- [x] Final Consolidated APP (agency-wide)
- [x] Final APP lock
- [!] Supplemental APP path *(blocked: legal trigger and approval path not given by BRHMC)*
- [x] Phase 2 screens connected to the backend *(opt-in: NEXT_PUBLIC_BUDGET_SOURCE=api)*

---

## Stage 3.5 — Prerequisites for Phase 3

Carved out of Phases 4 and 6 because Phase 3 cannot finish without them.

- [x] Supplier registration *(email verification and password reset built in Phase 4)*
- [!] Supplier document upload and validation with expiry *(built; required-document list not given by BRHMC)*
- [x] Supplier eligibility status (for the eligibility gate)
- [x] MYCA records (for the MYCA gate)
- [x] BAC committee and TWG assignments *(meetings, minutes and resolutions built in Phase 6)*

---

## Stage 4 — Phase 3: Procurement Activity

Highest-risk stage. Do not compress it.

- [x] Purchase Request from approved PPMP item
- [x] PR lineage validation
- [x] MYCA gate
- [x] PR review workflow
- [x] Market Study
- [x] Terms of Reference
- [x] CAF issuance with printable output and amount lock *(official CAF layout pending, open item 24)*
- [x] CAF gate
- [!] Procurement mode recommendation (advisory only) *(advisory record built; mode rules not given)*
- [x] Procurement mode human approval
- [x] Calendar of Activities
- [x] Bid bulletins with material-amendment deadline extension
- [x] Bid opportunity posting
- [x] Clarifications / Q&A
- [!] Sealed bid submission *(built behind the vault; key custody open item 3)*
- [x] Bid amount absent from database until opening
- [x] Bid intake closure at deadline
- [!] Bid opening with quorum authorisation *(built; quorum, observer and video rules open items 6–7)*
- [x] Observer sign-in and evidence record
- [x] Bid completeness check
- [x] Technical evaluation
- [x] Financial evaluation
- [x] Bid Abstract
- [!] Ranking *(built; evaluation method not given)*
- [x] Post-qualification with next-ranked fallback
- [!] Protest / MR suspension *(gate built; periods and procedure not given)*
- [x] BAC resolution
- [x] Award approval / Notice of Award *(NOA waits on the EPA definition, open item 1)*
- [x] Contract record
- [!] Signature ladder *(built from policy; sequence and e-signature not given)*
- [x] Notice to Proceed
- [x] Procurement closure / end-of-activity outcome

- [x] Phase 3 screens connected to the backend *(opt-in: NEXT_PUBLIC_PROCUREMENT_SOURCE=api; PR to NTP, suppliers, bidding, award, contract, BAC and MYCA, 2026-10-23)*

---

## Stage 5 — Phase 4: Supplier Portal (remainder)

Backend done and tested (`SupplierPortalTest`, e2e Phases 3 and 4–6). Portal screens connected on 2026-10-23 and tested by clicking through them.

- [x] Public opportunity browsing (no account needed)
- [x] Supplier account creation *(email verification and password reset; production mail channel open)*
- [x] BAC Secretariat approval of supplier accounts
- [x] Document correction loop
- [x] Opportunity search and detail
- [x] Participation records *(joining is required before bidding or asking)*
- [x] Bid submission wizard *(amount, bid security as stated, files; sealed by the backend)*
- [x] Submission receipt with hash
- [x] Supplier notices
- [x] Supplier dashboard
- [x] Document expiry reminders
- [x] Connect the portal screens to the backend *(beneficial ownership not backed yet, hidden in connected mode)*

---

## Stage 6 — Phase 5: Reports

Backend done and tested (`ReportsTest`, e2e Phases 4–6). Report, dashboard and search screens connected on 2026-10-23.

- [x] Report registry
- [x] Shared filters
- [x] Report run logging
- [x] PDF / CSV / XLSX export *(official layouts pending, open item 24)*
- [x] Procurement pipeline report
- [x] PPMP vs APP variance
- [x] Budget utilisation
- [x] Supplier compliance
- [x] Audit trail export for COA
- [!] Red flag report *(factual exceptions built; time thresholds wait for policy `reports.red_flags`)*
- [x] Role-based dashboards (API)
- [x] Search by record number, within permission and scope
- [x] Connect the report, dashboard and search screens to the backend *(results shown as tables; sample-mode charts not drawn from backend data)*

---

## Stage 7 — Phase 6: Related modules

Backend done and tested (`BacProceedingsTest`, `ContractImplementationTest`, e2e Phases 4–6). Screens connected on 2026-10-23.

- [x] BAC administration (remainder): meetings, attendance, minutes, resolutions, COI declarations, suspend / resume
- [!] MYCA (remainder) *(validity reminders built; applicability rules, questions G4)*
- [x] Contract implementation milestones
- [x] Delivery, inspection, acceptance *(inspectors act on assigned contracts)*
- [x] Contract variations as versions
- [x] Payment status tracking (tracking only, not disbursement)
- [x] Contract close-out
- [!] Supplier performance rating *(built; waits for policy `contract.performance_rating`)*
- [ ] Transparency portal (only if approved)
- [ ] Framework agreements (only if approved)
- [x] Connect the BAC proceedings and contract implementation screens to the backend *(MYCA issuance, variations and composition change not yet clicked through)*

---

## Stage 7.5 — Backend completion checks (2026-10-20)

- [x] 197 backend tests pass on SQLite and on MySQL 8
- [x] Acceptance criteria FR-ACC-001 to 020 each mapped to a test (`REQUIREMENTS_TRACEABILITY.md`)
- [x] Route security sweep: every route outside the public list refuses anonymous, supplier-to-staff and staff-to-supplier requests
- [x] Delete protection on 21 retained tables
- [x] `docs/api/openapi.json` generated from the routes
- [x] Optional `Idempotency-Key` on every command
- [x] e2e through the frontend: 331 checks across Phases 1 to 6
- [x] Browser sweep of every screen as seven roles

---

## Stage 8 — Go-live readiness

- [ ] All legal reference data validated and loaded
- [ ] Approval and delegation matrix loaded
- [ ] Segregation-of-duties matrix loaded
- [ ] Security testing complete
- [ ] Penetration test complete
- [ ] Accessibility check passed
- [ ] Backup and restore drill completed
- [ ] Role-based UAT scripts signed by BRHMC
- [ ] Deployment and rollback runbooks approved
- [ ] Data Protection Officer sign-off
- [ ] Go-live approval documented
- [ ] 30-day hypercare period planned
