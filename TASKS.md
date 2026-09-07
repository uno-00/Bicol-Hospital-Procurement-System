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
- [x] `docs/QUESTIONS-FOR-BRHMC.md` — printable question list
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
- [ ] Russelle reviews `docs/QUESTIONS-FOR-BRHMC.md`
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
- [ ] CI pipeline running both test suites against real services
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
- [ ] Workflow definition registry with versioning
- [ ] Workflow instances pinned to definition version
- [ ] Transition history
- [ ] Work assignments
- [ ] Gate interface + registry + result evidence
- [ ] Block / warn / allow / override-required outcomes
- [ ] Authorized override command with reason
- [ ] Segregation-of-duties evaluation hook
- [ ] Transactional transition pipeline
- [ ] Reusable per-transition test contract (happy / bypass / gate failure)

### P0.5 Policy and numbering
- [ ] Legal policies + versions + rules (effective-dated)
- [ ] Policy version activation workflow
- [ ] Numbering schemes with concurrency-safe sequences
- [ ] Working-day / holiday calendar
- [ ] Reference data admin screens

### P0.6 Documents
- [ ] Document artifacts + versions
- [ ] Private object storage adapter
- [ ] Upload validation (type, MIME, signature, size, filename)
- [ ] Scanner abstraction + ClamAV adapter
- [ ] Quarantine workflow
- [ ] Supersession (no overwrite of approved versions)
- [ ] Authorized download / preview
- [ ] Access event logging
- [ ] Document approval workflow

### P0.7 Notifications
- [ ] Event to notification mapping
- [ ] In-app notification centre
- [ ] Queued email with delivery tracking
- [ ] Deadline reminders from configured offsets

### P0.8 Hardening
- [ ] Rate limiting on abuse-prone endpoints
- [ ] Security headers / CSP
- [ ] Dependency audits in CI
- [ ] Secrets handling verified
- [ ] Backup and restore rehearsal script
- [ ] Traceability updated with test evidence for P0-001 … P0-019

### Review gate 2
- [ ] Foundation demo to Russelle
- [ ] All P0 traceability rows marked IMPLEMENTED or VERIFIED

---

## Stage 2 — Phase 1: Planning and Indicative APP

- [ ] Budget Call
- [ ] Project Proposal
- [ ] HGDG
- [ ] Market Scoping
- [ ] Terms of Reference
- [ ] Work and Financial Plan
- [ ] Multi-Year Contract Authority flag on proposal
- [ ] Proposal review / return / reject workflow
- [ ] Consolidated Indicative PPMP per division
- [ ] Consolidated BP202 and WFP
- [ ] Project ranking portal
- [ ] HoPE selection of projects
- [ ] Consolidated Indicative APP (agency-wide, BAC users)
- [ ] Indicative APP lock
- [ ] DBM submission package record

### Review gate 3
- [ ] **Demo Phase 1 to BRHMC** — highest-value feedback point
- [ ] Feedback logged and scope adjustments agreed

---

## Stage 3 — Phase 2: Budget Allocation and Final APP

- [ ] GAA / fund recording
- [ ] Fund distribution to divisions
- [ ] Division notification on allocation
- [ ] Allocation confirmation
- [ ] Reservation ledger (prevents overspending)
- [ ] Final PPMP and WFP per division
- [ ] Final Consolidated APP (agency-wide)
- [ ] Final APP lock
- [ ] Supplemental APP path (pending BRHMC validation)

---

## Stage 3.5 — Prerequisites for Phase 3

Carved out of Phases 4 and 6 because Phase 3 cannot finish without them.

- [ ] Supplier registration
- [ ] Supplier document upload and validation with expiry
- [ ] Supplier eligibility status (for the eligibility gate)
- [ ] MYCA records (for the MYCA gate)
- [ ] BAC committee and TWG assignments

---

## Stage 4 — Phase 3: Procurement Activity

Highest-risk stage. Do not compress it.

- [ ] Purchase Request from approved PPMP item
- [ ] PR lineage validation
- [ ] MYCA gate
- [ ] PR review workflow
- [ ] Market Study
- [ ] Terms of Reference
- [ ] CAF issuance with printable output and amount lock
- [ ] CAF gate
- [ ] Procurement mode recommendation (advisory only)
- [ ] Procurement mode human approval
- [ ] Calendar of Activities
- [ ] Bid bulletins with material-amendment deadline extension
- [ ] Bid opportunity posting
- [ ] Clarifications / Q&A
- [ ] Sealed bid submission
- [ ] Bid amount absent from database until opening
- [ ] Bid intake closure at deadline
- [ ] Bid opening with quorum authorisation
- [ ] Observer sign-in and evidence record
- [ ] Bid completeness check
- [ ] Technical evaluation
- [ ] Financial evaluation
- [ ] Bid Abstract
- [ ] Ranking
- [ ] Post-qualification with next-ranked fallback
- [ ] Protest / MR suspension
- [ ] BAC resolution
- [ ] Award approval / Notice of Award
- [ ] Contract record
- [ ] Signature ladder
- [ ] Notice to Proceed
- [ ] Procurement closure / end-of-activity outcome

---

## Stage 5 — Phase 4: Supplier Portal (remainder)

- [ ] Public opportunity browsing (no account needed)
- [ ] Supplier account creation
- [ ] BAC Secretariat approval of supplier accounts
- [ ] Document correction loop
- [ ] Opportunity search and detail
- [ ] Participation records
- [ ] Bid submission wizard
- [ ] Submission receipt with hash
- [ ] Supplier notices
- [ ] Supplier dashboard

---

## Stage 6 — Phase 5: Reports

- [ ] Report registry
- [ ] Shared filters
- [ ] Report run logging
- [ ] PDF / CSV / XLSX export
- [ ] Procurement pipeline report
- [ ] PPMP vs APP variance
- [ ] Budget utilisation
- [ ] Supplier compliance
- [ ] Audit trail export for COA
- [ ] Red flag report
- [ ] Role-based dashboards

---

## Stage 7 — Phase 6: Related modules

- [ ] BAC administration (remainder)
- [ ] MYCA (remainder)
- [ ] Contract implementation milestones
- [ ] Delivery, inspection, acceptance
- [ ] Payment status tracking (tracking only, not disbursement)
- [ ] Contract close-out
- [ ] Supplier performance rating
- [ ] Transparency portal (only if approved)
- [ ] Framework agreements (only if approved)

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
