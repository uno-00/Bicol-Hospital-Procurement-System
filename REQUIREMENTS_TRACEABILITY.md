# BPMS Requirements Traceability

A requirement is not complete because a screen, route, model, or migration exists. Completion requires implementation and appropriate testing.

Phase identifiers follow ADR-009 in `docs/09-decision-register.md`. The former M1–M6 labels are retained in parentheses where they appear in `docs/03` and `docs/08`.

## Status
- NOT_STARTED
- IN_PROGRESS
- BLOCKED
- IMPLEMENTED
- VERIFIED

`IMPLEMENTED` means the behaviour exists and its tests pass. `VERIFIED` means it has additionally been validated against the specification or accepted in UAT. `BLOCKED` requires a note naming what is blocking it.

## P0 — Platform Foundation
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P0-001 | Repository/application structure | IMPLEMENTED | `backend/` + `frontend/` DDD modules; `.github/workflows/ci.yml` |
| P0-002 | Laravel 13 backend | IMPLEMENTED | Laravel 13.30.1; `MoneyTest` + foundation feature tests |
| P0-003 | Next.js + TypeScript frontend | IMPLEMENTED | Next.js 16 app router; CI build job |
| P0-004 | MySQL foundation | IMPLEMENTED | Portable MySQL; migrations; `scripts/backup-rehearsal.cmd` |
| P0-005 | Redis foundation | NOT_STARTED | Deferred with Docker Compose (TASKS P0.0) |
| P0-006 | Private object storage foundation | PARTIAL | `documents`/`documents_quarantine` disks; S3 disk config present |
| P0-007 | Authentication | IMPLEMENTED | Internal + supplier guards; `IdentityFoundationTest` |
| P0-008 | Users, roles, permissions | IMPLEMENTED | Accounts (create, details, scope, lock/disable, roles with basis, staff password reset), offices and role permissions on screen, new roles; step-up; never a role you hold; admin and procurement roles kept apart: `UserAdministrationTest`, `OrganizationAdministrationTest`. BRHMC still approves the permission catalogue and bundles (questions C2) |
| P0-009 | Office/organizational scope | IMPLEMENTED | `OfficeScopeChecker` + scope probe tests |
| P0-010 | Workflow engine | IMPLEMENTED | Versioned definitions, instances, probe workflow, permitted actions |
| P0-011 | Auditable workflow transitions | IMPLEMENTED | Transactional pipeline writes transition history + audit event |
| P0-012 | Gate engine | IMPLEMENTED | Gate registry with allow/block/override-required outcomes |
| P0-013 | Append-only audit | IMPLEMENTED | `audit_events` + recorder; MySQL triggers; separate `audit` DB connection |
| P0-014 | Document/version foundation | IMPLEMENTED | Artifacts, versions, probe API, approval + supersession |
| P0-015 | Numbering/reference generation | IMPLEMENTED | `NumberGenerator` with locked sequence counters + probe scheme |
| P0-016 | Notifications | IMPLEMENTED | Event mappings, in-app centre, queued email, deadline reminders |
| P0-017 | REST API conventions | PARTIAL | Core `/api/v1` envelope, pagination allowlists, correlation IDs; `php artisan api:openapi` writes `docs/api/openapi.json` from every route with its permission and guard (`PlatformCompletionTest`). TypeScript type generation not done |
| P0-018 | Security baseline | IMPLEMENTED | Rate limits, security headers, `SecurityFoundationTest`, `security:verify-secrets` |
| P0-019 | Automated testing foundation | IMPLEMENTED | 51 PHPUnit tests across P0 feature suites |
| P0-020 | Module boundary enforcement in CI | NOT_STARTED | |
| P0-021 | Idempotency key handling on command endpoints | DONE | `RequireIdempotencyKey` middleware + `idempotency_keys` table; every staff and supplier command honours an optional `Idempotency-Key`, replays keyed per guard: `PlatformCompletionTest` |
| P0-022 | Optimistic concurrency control | DONE | `record_version` + `If-Match` via `OptimisticLock` |
| P0-023 | Effective-dated legal/policy reference data | DONE | Policy versions, rules, resolver by effective date |
| P0-024 | Working-day and holiday calendar | DONE | `WorkingDayCalculator` + calendar entries API |
| P0-025 | Upload validation and malware scanning | DONE | `UploadValidator` + `DocumentScanner` (null/ClamAV) |
| P0-026 | Quarantine handling | DONE | Infected uploads moved to quarantine disk + status |
| P0-027 | Step-up re-authentication enforcement points | IMPLEMENTED | `RequireStepUp` middleware; `PasswordReconfirmStepUpProvider` when `security.step_up.provider` = `password_reconfirm` (the screens' password dialog posts `/auth/step-up`); `NullStepUpAuthProvider` refuses otherwise |
| P0-028 | Authorized gate override with reason | DONE | `gate_overrides` + `override_reason` on transition command |
| P0-029 | Audit chain verification command | DONE | `php artisan audit:verify-chain` with optional `--checkpoint` |
| P0-030 | Permitted-actions exposure to frontend | PARTIAL | Probe show/transition responses include `permitted_actions` |

## P1 — Planning / Indicative APP (formerly M1)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P1-001 | Budget Call | IMPLEMENTED | Draft/open/close; only one open at a time (U6); run by the Budget Officer and needs a memorandum before opening (C4): `BrhmcRoleAlignmentTest` |
| P1-002 | Project Proposal | IMPLEMENTED | Single/multi-item (U1), per-year amounts (U3), MYCA flag |
| P1-003 | HGDG | PARTIAL | Section API + content; optional for submission (C1); official print deferred |
| P1-004 | Market Scoping | PARTIAL | Section API + content; official print deferred |
| P1-005 | TOR | PARTIAL | Section API + content; official print deferred |
| P1-006 | WFP | PARTIAL | Section API + content; official print deferred |
| P1-007 | Indicative PPMP | IMPLEMENTED | Division and agency consolidation from approved proposals; Division Head prepares own division (B3); scope-filtered reads; controlled revision with reason, agency PPMP fixed after BP202: `PpmpDivisionAndRevisionTest` |
| P1-008 | Project Ranking | IMPLEMENTED | Round, eligible list, rank recording, completion with frozen hashed order: `ProjectRankingTest`, `RankingRulesTest`. Method `planning.ranking_method` loaded from the DBM budget call (every proposal ranked, no ties); BRHMC may add its own criteria |
| P1-009 | HoPE Selection | IMPLEMENTED | Append-only selected / not-selected decisions with reasons and supersession; order-deviation rule from ranking policy; admin exclusion: `HopeSelectionTest` |
| P1-010 | Indicative APP | IMPLEMENTED | Generated only from selected projects via agency PPMP items, `planning.indicative_app` workflow (submit / Budget review / return / HoPE approve / lock, B3): `IndicativeAppTest`. Approval passes the EPA placeholder gate only by authorized override until item 1 is defined |
| P1-011 | MYCA requirement flag on proposal | IMPLEMENTED | Captured on proposal create/update |
| P1-012 | Proposal review / return / reject workflow | IMPLEMENTED | Workflow + snapshots on submit/return |
| P1-013 | Consolidated BP202 and WFP | IMPLEMENTED | Generated from agency PPMP; traceability preserved |
| P1-014 | Indicative APP lock | IMPLEMENTED | Lock stamps locker, time and SHA-256 content hash; locked versions change only by superseding revision with reason: `IndicativeAppTest` |
| P1-015 | DBM submission package record | PARTIAL | Package from locked APP + agency PPMP + BP202/WFP with component hashes; Budget Officer prepares it; manual external reference with evidence file (B4), never marked submitted by the system: `DbmPackageTest`. Official DBM format unconfirmed (FR-PLN-015) |

## P2 — Budget Allocation / Final APP (formerly M2)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P2-001 | GAA / fund recording | IMPLEMENTED | Draft, amend before allocation, record with legal basis and allotment: `BudgetPhase2Test` |
| P2-002 | Fund distribution to divisions | IMPLEMENTED | Division allocations across funds, revision with reason: `BudgetPhase2Test` |
| P2-003 | Allocation confirmation | IMPLEMENTED | Budget Officer confirms; submitter cannot confirm; balance rechecked under lock: `BudgetPhase2Test` |
| P2-004 | Division notification on allocation | IMPLEMENTED | In-app notification to the Division Head on confirmation |
| P2-005 | Reservation ledger preventing overspend | IMPLEMENTED | Append-only fund ledger under fund row locks; PR reservations and CAF commitments against the division allocation, releases as negative entries: `BudgetPhase2Test`, `ProcurementPhase3Test` |
| P2-006 | Funding validation evidence | IMPLEMENTED | Each ledger entry records the balance before it; PR approval and CAF issue check the remaining allocation under lock |
| P2-007 | Final PPMP and WFP | IMPLEMENTED | Built from the locked Indicative APP; within allocation in total and per fund; revision versions: `BudgetPhase2Test` |
| P2-008 | Final Consolidated APP | IMPLEMENTED | From current approved Final PPMPs; HoPE approval; stale sources blocked: `BudgetPhase2Test` |
| P2-009 | Final APP lock | IMPLEMENTED | Content hash on lock; locked versions protected by database triggers: `BudgetPhase2Test` |
| P2-010 | Supplemental APP path | IMPLEMENTED | IRR Sec. 7.9: PPMPs may be added or changed as often as necessary; the BAC Secretariat incorporates them into the APP, recommended by the BAC and approved by the HoPE. BPMS: Final PPMP revision, then a new Final APP version superseding the locked one, approved by the HoPE: `BudgetPhase2Test` (new version), `PpmpDivisionAndRevisionTest` |

## P2.5 — Prerequisites for procurement
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P25-001 | Supplier registration | IMPLEMENTED | Self-registration on the supplier guard, BAC Secretariat approve / return / reject with reason, append-only status events: `ProcurementPhase3Test`, e2e Phase 3. Email verification and password reset: see P4-002 |
| P25-002 | Supplier document upload with expiry tracking | IMPLEMENTED | Upload with malware scan, supersession, validity date and validation decision. The required list `supplier.required_documents` is loaded from IRR Sec. 20 and 52.1 (PhilGEPS Certificate of Registration, Platinum) by `bpms:load-irr-rules`; BRHMC may add items in Reference Data. Expiry reminders: see P4-011 |
| P25-003 | Supplier eligibility status | IMPLEMENTED | Eligible / suspended / blacklisted with reason and reference, independent of any one bid; checked at bid submission and award: `ProcurementPhase3Test` |
| P25-004 | MYCA records | IMPLEMENTED | Request, endorse, record issuance with evidence and validity window; never claims DBM issued it: `ProcurementPhase3Test` (MYCA gate). Exact required fields still need validation (open items 26–27) |
| P25-005 | BAC committee and TWG assignments | IMPLEMENTED | Effective-dated committees and members; platform administrators refused; TWG and observers assigned per activity, the assignment standing in for office scope: `ProcurementPhase3Test`, e2e Phase 3. Meetings, minutes, COI declarations and resolutions: see P6-001 to P6-003 |

## P3 — Procurement Activity (formerly M3)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P3-001 | Purchase Request from approved PPMP item | IMPLEMENTED | Only from a line of the current approved Final PPMP that is in the locked Final APP; inherited fields not editable: `ProcurementPhase3Test`, browser walkthrough |
| P3-002 | PR lineage validation to fund source | IMPLEMENTED | Gate `procurement.pr.lineage` on submit and approve |
| P3-003 | MYCA gate | IMPLEMENTED | Gates on PR submit/approve and activity opening for projects flagged as multi-year: `ProcurementPhase3Test` |
| P3-004 | PR review workflow | IMPLEMENTED | Submit → endorse (division) → approve (Procurement Unit), return / reject with reason, separation of duties; approval reserves the amount: `ProcurementPhase3Test`, browser walkthrough |
| P3-005 | Market Study | IMPLEMENTED | Stored on the PR with documents; no minimum number of quotations is enforced (not a confirmed rule) |
| P3-006 | TOR / specifications | IMPLEMENTED | Stored on the PR with documents |
| P3-007 | CAF issuance with printable output | IMPLEMENTED | Issuance with number, step-up, content hash; printed as the Chief Accountant's certificate (PD 1445 Sec. 86) signed by the designated Chief Accountant. BRHMC may still give its own layout (questions B1) |
| P3-008 | CAF amount lock | IMPLEMENTED | Database trigger refuses changes to an issued CAF's amount, number and fund; supersession only: `ProcurementPhase3Test` |
| P3-009 | CAF gate | IMPLEMENTED | Gate `procurement.activity.caf_valid` on mode request and opening |
| P3-010 | Procurement mode recommendation (advisory) | BLOCKED | Advisory record built; it lists the facts and never picks a mode while no mode rules are configured (questions A4, open item 12) |
| P3-011 | Procurement mode human decision | IMPLEMENTED | Chosen from the configured `procurement.modes` list with justification by the decider: `ProcurementPhase3Test`, browser walkthrough. The list itself is legal reference data not yet loaded |
| P3-012 | Calendar of Activities | IMPLEMENTED | Events with change history; deadline and opening move only by bulletin once posted; Manila times stored as true instants: `ProcurementPhase3Test`. Day counts are not computed (open item 13) |
| P3-013 | Bid bulletins with material-amendment extension | IMPLEMENTED | Material bulletin moves deadline and opening, keeping the old dates and reason: `ProcurementPhase3Test` |
| P3-014 | Opportunity posting | IMPLEMENTED | Postings recorded by staff with reference; BPMS transmits nothing (open item 14) |
| P3-015 | Clarifications and responses | IMPLEMENTED | Recorded by staff and answered once; supplier-asked questions through the portal are Phase 4 |
| P3-016 | Sealed bid submission | IMPLEMENTED | Submission, encryption, separate storage, receipts, late refusal behind `SealedBidVault`. Live custody `dedicated_key`: AES-256-GCM under its own key (`BID_SEALING_KEY`, from `php artisan bpms:sealing-key`), kept by IT apart from the database; opened only by the authorised opening: `DedicatedKeyVaultTest`. `undecided` still refuses bids until IT sets it |
| P3-017 | Bid amount absent from database until opening | IMPLEMENTED | Amount column NULL and refused by trigger until opening; never in the audit trail: `ProcurementPhase3Test`, e2e Phase 3 |
| P3-018 | Bid intake closure at deadline | IMPLEMENTED | Only after the deadline; count frozen: `ProcurementPhase3Test` |
| P3-019 | Bid opening with authorisation and quorum | IMPLEMENTED | Opening with step-up, quorum (IRR Sec. 42.2), observers not required (Sec. 43.2), video above the Sec. 38.3 thresholds, unsealing: `IrrRulesTest`, bidding tests. Real use still needs sealed-bid custody (P3-016) |
| P3-020 | Observer sign-in and evidence record | IMPLEMENTED | Observers and attendance recorded; opening record versioned with hash and superseded with reason |
| P3-021 | Completeness check | IMPLEMENTED | Versioned evaluation entries: `ProcurementPhase3Test` |
| P3-022 | Technical evaluation | IMPLEMENTED | By assigned TWG only; corrections need a reason |
| P3-023 | Financial evaluation | IMPLEMENTED | Calculated amount recorded with the amount as read |
| P3-024 | Bid Abstract | IMPLEMENTED | Frozen with a hash; must be regenerated after a later finding |
| P3-025 | Ranking | IMPLEMENTED | Recorded by the BAC over responsive bids only, versioned. Method `bidding.evaluation_method` from IRR Sec. 49.2, 58.2 and 63: the BAC chooses LCRB, MEARB, MARB or HRRB per project at the pre-procurement conference |
| P3-026 | Post-qualification with next-ranked fallback | IMPLEMENTED | Failure starts the next-ranked bidder; never jumps to award: `ProcurementPhase3Test`, e2e Phase 3 |
| P3-027 | Protest / MR suspension enforcement | IMPLEMENTED | Reconsideration within 3 days, protest within 7 after denial, fee (IRR Sec. 83, 84); an unresolved protest blocks recommendation, award, NOA and NTP: `IrrRulesTest` |
| P3-028 | Conflict-of-interest and beneficial-ownership check | IMPLEMENTED | Recorded by a person; any flagged item blocks the award. The check content needs validation (FR-BID-011) |
| P3-029 | BAC resolution | IMPLEMENTED | Recorded on the passed bidder; resolution as a full BAC document is not built |
| P3-030 | Award approval | IMPLEMENTED | HoPE with step-up, not the recommender; funding, conflict and eligibility gates: `ProcurementPhase3Test` |
| P3-031 | Notice of Award | IMPLEMENTED | Issued with number after approval; Sec. 12.4 award conditions (issued CAF, approved Final APP) checked by `AwardEpaGate`: `IrrRulesTest` |
| P3-032 | Contract record and versioning | IMPLEMENTED | From the NOA'd award; editable only as draft; locked by hash and trigger once signed |
| P3-033 | Signature ladder | IMPLEMENTED | Ordered ladder from policy `contract.signature_ladder`, set in Administration → BRHMC settings (supplier and HoPE always sign, IRR Sec. 66): `BrhmcSettingsTest`. BRHMC confirms the order (D1); e-signature choice is the `platform.signature_method` setting (D2) |
| P3-034 | Performance security | IMPLEMENTED | Recorded and validated before NTP; required amount not computed (open item 12) |
| P3-035 | Notice to Proceed | IMPLEMENTED | HoPE with step-up after signatures and validated security: `ProcurementPhase3Test`, e2e Phase 3 |
| P3-036 | Failed procurement path | BLOCKED | Failure is declared with reason from intake, opening, evaluation or post-qualification; the next procedure is unresolved (questions A7) |
| P3-037 | Procurement closure / cancellation | IMPLEMENTED | Closure after NTP; cancellation with reason releases the CAF commitment: `ProcurementPhase3Test` |

## P4 — Supplier Portal (formerly M4)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P4-001 | Public opportunity browsing without account | IMPLEMENTED | `GET /public/opportunities[/{activity}]`: public fields only, no bids, amounts or bidder names, clarifications without the asker: `SupplierPortalTest`, e2e Phases 4–6. Portal and public screens connected and clicked through in headless Chrome (2026-10-23) |
| P4-002 | Supplier account creation | IMPLEMENTED | Self-registration; email verification by single-use code (hashed, 24 h); submission refused until verified (`suppliers.require_verified_email`); password reset that never reveals whether an account exists (1 h, clears sessions): `SupplierPortalTest`, e2e Phases 3 and 4–6. Email goes through the configured mailer; the production channel is open (decision register Part 2) |
| P4-003 | BAC Secretariat approval of supplier account | IMPLEMENTED | Registration approve / return / reject with reason, append-only events, supplier notice on each decision: `ProcurementPhase3Test`, `SupplierPortalTest` |
| P4-004 | Document correction loop | IMPLEMENTED | Return with reason → supplier notice → superseding upload → resubmit: `SupplierPortalTest`. Screen connected; return, re-upload and resubmit clicked through (2026-10-23) |
| P4-005 | Opportunity search and detail | IMPLEMENTED | Public and signed-in listing and detail: `SupplierPortalTest` |
| P4-006 | Participation records | IMPLEMENTED | Join checks eligibility and the deadline; bidding and portal clarifications require participation (`NOT_PARTICIPATING`): `SupplierPortalTest`, e2e Phase 3 |
| P4-007 | Bid submission wizard | IMPLEMENTED | Submission, withdrawal and receipt API built and tested (P3-016); the wizard sends the amount, the bid security as stated and the files in one sealed request, clicked through with a receipt and a withdrawal (2026-10-23) |
| P4-008 | Submission receipt with hash | IMPLEMENTED | 64-character receipt hash on submission: `ProcurementPhase3Test`, e2e Phase 3 |
| P4-009 | Supplier notices | IMPLEMENTED | Own notices only, mark read; sent on registration decisions, bid opening, failure, cancellation, NOA (winner / not awarded) and bulletins: `SupplierPortalTest`, e2e Phases 4–6 |
| P4-010 | Supplier dashboard | IMPLEMENTED | Profile, participations, bids and notices APIs; the dashboard reads them (2026-10-23). The profile now also returns the configured document list and the reasons the supplier cannot bid: `SupplierPortalTest` |
| P4-011 | Document expiry warnings | IMPLEMENTED | Daily reminder run (07:00 Manila) sends the supplier a notice and the Secretariat a notification before expiry, once per document and date: `PlatformCompletionTest`. Lead times come from the reminder rules; what an expired document does beyond blocking is questions A9 |
| P4-012 | Blacklist / suspension enforcement | IMPLEMENTED | Suspended and blacklisted suppliers cannot join, bid or be awarded (tested). The HoPE's order under IRR Sec. 99 to 105 (notice, hearing, decision; 1 or 2 years, perpetual under Sec. 101) is recorded on the supplier with its reference and end date. A case-tracking workflow for the proceedings is not built |

## P5 — Reports (formerly M5)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P5-001 | Report registry | IMPLEMENTED | `GET /reports`: six reports, each listed only to holders of its run permission: `ReportsTest`, e2e Phases 4–6 |
| P5-002 | Shared report filters | IMPLEMENTED | Fiscal year, office, category, mode, status, dates, record, action, within-days; validated server-side: `ReportsTest` |
| P5-003 | Scope-aware report queries | IMPLEMENTED | Every report filters rows by the runner's office scope: `ReportsTest` |
| P5-004 | Report run logging | IMPLEMENTED | `report_runs` (append-only, filters, row count, format) plus an audit event; history under `report.run_history.view`: `ReportsTest` |
| P5-005 | PDF / CSV / XLSX export | IMPLEMENTED | CSV with BOM and formula-injection guard, XLSX, PDF (dompdf, remote content off) marked "Official layout pending validation": `ReportsTest`, e2e Phases 4–6. Official layouts are open item 24 |
| P5-006 | Procurement pipeline report | IMPLEMENTED | `procurement_pipeline`: `ReportsTest` |
| P5-007 | PPMP vs APP variance report | IMPLEMENTED | `ppmp_app_variance`: `ReportsTest` |
| P5-008 | Budget utilisation report | IMPLEMENTED | `budget_utilization` from the fund ledger: `ReportsTest` |
| P5-009 | Supplier compliance report | IMPLEMENTED | `supplier_compliance` with expired and expiring documents: `ReportsTest` |
| P5-010 | Audit trail export for COA | IMPLEMENTED | `audit_trail` with record and action filters, exportable: `ReportsTest`, e2e Phases 4–6 |
| P5-011 | Red flag report | BLOCKED | `red_flags` lists factual exceptions now (overdue dates, open protests, suspensions, flagged conflict checks, overdue milestones, expired documents). Time-based thresholds come only from policy `reports.red_flags`, unresolved — decision register Part 2 item 12 |
| P5-012 | Role-based dashboards | IMPLEMENTED | `GET /dashboard` (own queue and counts) and `GET /dashboard/management` (`dashboard.management.view`): `ReportsTest`. Dashboard screens connected: counts from the records loaded for the user, management figures from the backend (2026-10-23) |

## P6 — Related modules (formerly M6)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P6-001 | BAC administration (remainder) | IMPLEMENTED | Conflict-of-interest declaration per assignment, in the assignee's own name; enforced once policy `bac.coi_declaration_required` is active. Activity suspend / resume with reason (gate `procurement.activity.not_suspended`). Inspector assignments (docs/10 §15): `BacProceedingsTest`, `ContractImplementationTest` |
| P6-002 | BAC activity and minutes | IMPLEMENTED | Meetings scheduled, attendance, held / cancelled, minutes versioned (a correction needs a reason): `BacProceedingsTest`, e2e Phases 4–6. Screens connected and clicked through (2026-10-23) |
| P6-003 | BAC resolutions | IMPLEMENTED | `bac.resolution` workflow: drafted, submitted, approved by someone else, frozen with a hash; an award resolution can be linked to the award (`BAC_RESOLUTION_INVALID` otherwise): `BacProceedingsTest`, e2e Phases 4–6. Official layout is open item 24 |
| P6-004 | MYCA request workflow | BLOCKED | Request, endorsement, issuance and validity reminders built (P25-004). Applicability rules unresolved — questions G4 |
| P6-005 | Contract implementation milestones | IMPLEMENTED | `ContractImplementationTest`, e2e Phases 4–6; overdue milestones reminded and flagged |
| P6-006 | Delivery recording | IMPLEMENTED | Contract moves to implementing on the first delivery; by assigned inspectors or agency-wide holders: `ContractImplementationTest` |
| P6-007 | Inspection recording | IMPLEMENTED | Once per delivery (passed / failed / partial with findings): `ContractImplementationTest` |
| P6-008 | Acceptance decision | IMPLEMENTED | Only after inspection; rejection needs a reason; the contract is completed when every milestone is accepted: `ContractImplementationTest` |
| P6-009 | Contract variation (versioned) | IMPLEMENTED | Each variation writes a new `contract_versions` row; the signed contract row never changes; authority reference required: `ContractImplementationTest` |
| P6-010 | Payment status tracking (tracking only) | IMPLEMENTED | Forward-only statuses with evidence, cannot exceed current terms, `disbursed_by_bpms` always false: `ContractImplementationTest`, e2e Phases 4–6 |
| P6-011 | Contract close-out | IMPLEMENTED | Only from completed, with evidence: `ContractImplementationTest` |
| P6-012 | Supplier performance rating | IMPLEMENTED | Built against policy `contract.performance_rating`, set in Administration → BRHMC settings: `BrhmcSettingsTest`. Refused with `RATING_METHOD_NOT_CONFIGURED` until it is set; BRHMC confirms the criteria |
| P6-013 | Public transparency portal | BLOCKED | Not confirmed in scope — decision register Part 2 item 23 |
| P6-014 | Framework agreements | BLOCKED | Not confirmed in scope — decision register Part 2 item 23 |

## Cross-Cutting
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| X-001 | Server-side authorization | IMPLEMENTED | `AuthorizationPipeline` on every command; every one of the API routes outside a fixed public list of 11 refuses an anonymous request: `RouteSecuritySweepTest` |
| X-002 | Office scope enforcement | IMPLEMENTED | `OfficeScopeChecker` in commands, workspaces, reports, search and role notifications: `PlatformCompletionTest`, `ReportsTest`, e2e (Pathology never sees Radiology's records) |
| X-003 | Segregation of duties | IMPLEMENTED | Same-actor rules per transition (`forbids_same_actor_after`), administrators never approve, nobody edits their own roles; role bundles editable on screen with step-up. BRHMC may tighten bundles on the Roles screen |
| X-004 | Append-only audit events | DONE | Hash-chained `audit_events` with scoped search/export |
| X-005 | Audit integrity/hash chain | IMPLEMENTED | `audit:verify-chain`; MySQL triggers refuse updates and deletes: `AuditFoundationTest` (MySQL run) |
| X-006 | Approved artifact versioning | IMPLEMENTED | Superseding versions for documents, CAFs, openings, evaluations, minutes, contracts (variations), APPs and PPMPs; frozen resolutions |
| X-007 | Sealed bid confidentiality | IMPLEMENTED | Encrypted vault, amount NULL until opening by trigger, never audited, public listing without bids: `ProcurementPhase3Test`, `SupplierPortalTest` |
| X-008 | No hard delete of retained records | IMPLEMENTED | Delete triggers on 21 retained tables, each tested: `AcceptanceCriteriaTest` (FR-ACC-017) |
| X-009 | Super Administrator procurement-authority boundary | IMPLEMENTED | `forbidden_for_platform_admin` permissions refused even when granted (`PLATFORM_ADMIN_RESTRICTED`); administrators cannot sit on the BAC: `AcceptanceCriteriaTest` (FR-ACC-015), e2e |
| X-010 | Supplier and internal authentication separation | IMPLEMENTED | Separate guards; a supplier session never reaches a staff route and the reverse: `RouteSecuritySweepTest`; idempotency replays keyed per guard |
| X-011 | Transactional integrity of material state changes | IMPLEMENTED | One transaction per transition and per command with row locks: `WorkflowFoundationTest`, `BudgetPhase2Test` |
| X-012 | Traceability chain enforcement | IMPLEMENTED | PR only from Final PPMP line in the locked Final APP; CAF and MYCA gates; award from ranked post-qualified bid; contract from NOA: `ProcurementPhase3Test`, `AcceptanceCriteriaTest` (FR-ACC-007) |
| X-013 | Effective-dated rule resolution (historical accuracy) | IMPLEMENTED | Policy versions and reference lists by effective date: `PolicyFoundationTest` |
| X-014 | No unverified external-action claims | IMPLEMENTED | PhilGEPS postings, DBM packages and MYCA issuance recorded with evidence only; payments `disbursed_by_bpms = false` |
| X-015 | Human decision authority on recommendations | IMPLEMENTED | Mode, eligibility, ranking, award and resolutions decided by people; the mode advisory never picks |
| X-016 | Accessibility conformance | BLOCKED | Target level unresolved — decision register Part 2 item 18 |

## Change Log
| Date | Change | Reason |
|---|---|---|
| 2026-09-05 | Initial repository baseline | Project start |
| 2026-09-06 | Renumbered M1–M6 to P1–P6 per ADR-009; added P2.5; expanded coverage to all phases; added P0-020 to P0-030 and X-008 to X-016; marked items blocked by unresolved BRHMC decisions | Build order decision and full-lifecycle traceability |
| 2026-09-07 | P0-002/P0-003/P0-004 marked IMPLEMENTED; P0-001 IN_PROGRESS — Laravel 13 + Next.js 16 scaffold, portable MySQL, DDD module folders | Foundation setup started |
| 2026-10-20 | P4, P5, P6 and cross-cutting rows updated with evidence; P0-017 and P0-021 extended (OpenAPI, optional idempotency on commands); FR-ACC-001–020 mapped below | Backend completion pass: 197 backend tests on SQLite and MySQL, 331 e2e checks |

## Acceptance criteria (docs/03 FR-ACC)
| ID | Covered by |
|---|---|
| FR-ACC-001 Proposal with missing data | `PlanningSectionTest::submit_is_blocked_when_planning_sections_are_incomplete` |
| FR-ACC-002 Workflow bypass over the API | `AcceptanceCriteriaTest::acc_002` (no status field is honoured; only named transitions move a record) |
| FR-ACC-003 Ranking and HoPE selection history | `ProjectRankingTest`, `HopeSelectionTest` |
| FR-ACC-004 Allocation above balance | `BudgetPhase2Test` (refused under lock; no exception path is configured) |
| FR-ACC-005 PR from an unapproved PPMP item | `ProcurementPhase3Test` |
| FR-ACC-006 PR without required MYCA | `ProcurementPhase3Test` (MYCA gate) |
| FR-ACC-007 Procurement without CAF | `AcceptanceCriteriaTest::acc_007` |
| FR-ACC-008 Change an issued CAF amount | `ProcurementPhase3Test` (database trigger) |
| FR-ACC-009 Expired or missing document | `AcceptanceCriteriaTest::acc_009`, `SupplierPortalTest` (cannot join or bid). The configured outcome beyond blocking is questions A9 |
| FR-ACC-010 Bid after the deadline | `ProcurementPhase3Test`, e2e Phase 3 (refused, attempt kept) |
| FR-ACC-011 Unauthorized read of a sealed bid | `ProcurementPhase3Test`, e2e Phase 3 |
| FR-ACC-012 Authorized opening | `ProcurementPhase3Test`, e2e Phase 3 (step-up, hashed opening record) |
| FR-ACC-013 Post-qualification fails | `ProcurementPhase3Test`, e2e Phase 3 (next-ranked bidder) |
| FR-ACC-014 Protest or MR filed | `ProcurementPhase3Test`, e2e Phase 3 (gate blocks recommendation, award, NOA, NTP) |
| FR-ACC-015 Admin issues the NTP | `AcceptanceCriteriaTest::acc_015` |
| FR-ACC-016 Edit an approved artifact | `BacProceedingsTest` (frozen resolution), `ContractImplementationTest` (variation writes a version), `DocumentFoundationTest` (supersession) |
| FR-ACC-017 Hard deletion | `AcceptanceCriteriaTest::acc_017` (21 tables) |
| FR-ACC-018 One audit event per transition | `AcceptanceCriteriaTest::acc_018` |
| FR-ACC-019 Auditor exports the audit trail | `ReportsTest` (export produced; `report.run` audit event and `report_runs` row per run), e2e Phases 4–6 |
| FR-ACC-020 Disabled module | `AcceptanceCriteriaTest::acc_020` |

## Rules taken from the IRR of RA No. 12009 (2026-11-03)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| IRR-26 | Modes of procurement, Sec. 26.1 | IMPLEMENTED | `bpms:load-irr-rules` loads the 11 modes with their source; stand-ins end; `IrrRulesTest` |
| IRR-42 | BAC quorum at bid opening, Sec. 42.2 (and 43.2 on observers) | IMPLEMENTED | Majority of the seated BAC with the Chair or Vice-Chair present; `IrrRulesTest` |
| IRR-38 | Opening video, Sec. 38.3 | IMPLEMENTED | Required for Competitive Bidding above 10M (Goods), 20M (Infrastructure), 5M (Consulting); `IrrRulesTest` |
| IRR-12 | Early Procurement Activities, Sec. 12.2 and 12.4 | PARTIAL | No EPA condition at Indicative APP approval; NOA checks the issued CAF and the locked Final APP; `IrrRulesTest`. Procurement before the Final APP (true EPA) is not supported: a PR needs the locked Final APP |
| P3-NOT | Supplier receipt of NOA/NTP and PhilGEPS references, recorded by staff | IMPLEMENTED | `NoticeRecordsService`; `NoticeRecordsTest` |
| IRR-68 | Performance security minimums, Sec. 68.4 | IMPLEMENTED | Refused below the minimum per form and kind; minimums shown on the contract; `IrrRulesTest` |
| IRR-71 | Variation limits, Sec. 71.1.1 and 71.2.1 | IMPLEMENTED | 10%, up to 20% with the HoPE's approval, Goods and Infrastructure; `IrrRulesTest` |
| IRR-83 | Protest filing and decision periods, Sec. 83.1, 83.2, 84.1 | IMPLEMENTED | Late filings refused; a protest needs a denied reconsideration; due dates shown; `IrrRulesTest` |
| IRR-54 | Bid, post-qualification, conflict-of-interest and supplier document checklists, Sec. 54.2, 54.4, 63.2, 63.3, 81.1, 82, 20 | IMPLEMENTED | Loaded as reference lists with their sections; `IrrRulesTest` |
| IRR-43 | Observer invitations, Sec. 43 | IMPLEMENTED | Append-only invitations; the opening gate checks the COA, private group and CSO invited 5 days ahead; `IrrRulesTest` |
| IRR-50 | Calendar periods, Sec. 50.3, 51.1, 51.2, 54.5, 67.3 | IMPLEMENTED | Checked before posting; enforced unless BPMS_IRR_DEADLINES=warn on a local test computer; `IrrRulesTest` |
| IRR-56 | Bid security minimums, Sec. 56.2; protest fee, Sec. 83.2 | IMPLEMENTED | Computed from the ABC and shown; `IrrRulesTest` |
| IRR-82 | Beneficial ownership declarations, Sec. 82 | IMPLEMENTED | Append-only, shown to supplier.beneficial_ownership.view; `BeneficialOwnershipTest` |
| P0-STAFF-PW | Staff password change and one-time passwords | IMPLEMENTED | Forced change enforced on the server; `UserAdministrationTest` |
| FORM-ITB | Invitation to Bid, PBD Section I | IMPLEMENTED | Printed from the activity; not browser-tested |
| IRR-51 | Bid bulletin and clarification cut-offs, Sec. 51.4, 51.5 | IMPLEMENTED | Bulletin refused within 7 days unless the deadline moves (enforced mode); late questions flagged |
| IRR-57-67 | Due dates: bid validity, post-qualification, notices, HoPE action, contract, award (Sec. 57.1, 63.8, 66.1, 66.2, 66.5, 67.1) | IMPLEMENTED | Shown with done/overdue; `IrrRulesTest` |
| P0-DIR | Staff directory for people pickers | IMPLEMENTED | GET /directory; `UserAdministrationTest` |
| P0-STAFF-RESET | Staff forgot password by email code | IMPLEMENTED | Single-use, one hour; `UserAdministrationTest`, route sweep |
| P0-ADMIN | Administration: policies, lists, holidays, modules, delivery log, audit on the server | IMPLEMENTED | `PlatformAdministrationTest`; policy drafting on screen not built |
| FORM-BID | Bid Form and Bid Securing Declaration on the portal | IMPLEMENTED | PBD Section VIII wording; not browser-tested |
| P0-SIGN | Signatories by position, from office orders | IMPLEMENTED | `SignatoryTest`; forms read them |
| COA-60 | Purchase Request layout and numbering, COA GAM Appendix 60 | IMPLEMENTED | `WarrantyAndNumberingTest` |
| IRR-90 | Warranty and retention at close-out, Sec. 90.1 | IMPLEMENTED | `WarrantyAndNumberingTest` |
| IRR-42K | Procurement Monitoring Report, Sec. 42.1(k) | IMPLEMENTED | `ProcurementMonitoringReportTest` |
| P0-SET | BRHMC settings (choices the law leaves to the Procuring Entity), versioned and audited | IMPLEMENTED | `BrhmcSettingsTest`; `IrrRulesTest` (Sec. 68.4 forms) |
| P0-ORG | Offices and role permissions maintained on screen, SoD held | IMPLEMENTED | `OrganizationAdministrationTest` |
| P0-REF-END | End reference items, withdraw holidays, no deletion | IMPLEMENTED | `PolicyFoundationTest` |
| IRR-12-EPA | Early procurement from the Indicative APP | NOT STARTED | Award-side Sec. 12.4 check exists (`AwardEpaGate`); PR start before Final APP not built |
| P6-CLOSE | Close-out checklist, BRHMC setting with IRR Sec. 68.6 and 90.1 starting items | IMPLEMENTED | `WarrantyAndNumberingTest` |
