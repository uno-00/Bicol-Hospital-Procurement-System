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
| P0-008 | Users, roles, permissions | PARTIAL | Schema + seeders + tests; permission catalog approval pending |
| P0-009 | Office/organizational scope | IMPLEMENTED | `OfficeScopeChecker` + scope probe tests |
| P0-010 | Workflow engine | IMPLEMENTED | Versioned definitions, instances, probe workflow, permitted actions |
| P0-011 | Auditable workflow transitions | IMPLEMENTED | Transactional pipeline writes transition history + audit event |
| P0-012 | Gate engine | IMPLEMENTED | Gate registry with allow/block/override-required outcomes |
| P0-013 | Append-only audit | IMPLEMENTED | `audit_events` + recorder; MySQL triggers; separate `audit` DB connection |
| P0-014 | Document/version foundation | IMPLEMENTED | Artifacts, versions, probe API, approval + supersession |
| P0-015 | Numbering/reference generation | IMPLEMENTED | `NumberGenerator` with locked sequence counters + probe scheme |
| P0-016 | Notifications | IMPLEMENTED | Event mappings, in-app centre, queued email, deadline reminders |
| P0-017 | REST API conventions | PARTIAL | Core `/api/v1` envelope, pagination allowlists, correlation IDs; OpenAPI/TS gen deferred |
| P0-018 | Security baseline | IMPLEMENTED | Rate limits, security headers, `SecurityFoundationTest`, `security:verify-secrets` |
| P0-019 | Automated testing foundation | IMPLEMENTED | 51 PHPUnit tests across P0 feature suites |
| P0-020 | Module boundary enforcement in CI | NOT_STARTED | |
| P0-021 | Idempotency key handling on command endpoints | DONE | `RequireIdempotencyKey` middleware + `idempotency_keys` table |
| P0-022 | Optimistic concurrency control | DONE | `record_version` + `If-Match` via `OptimisticLock` |
| P0-023 | Effective-dated legal/policy reference data | DONE | Policy versions, rules, resolver by effective date |
| P0-024 | Working-day and holiday calendar | DONE | `WorkingDayCalculator` + calendar entries API |
| P0-025 | Upload validation and malware scanning | DONE | `UploadValidator` + `DocumentScanner` (null/ClamAV) |
| P0-026 | Quarantine handling | DONE | Infected uploads moved to quarantine disk + status |
| P0-027 | Step-up re-authentication enforcement points | PARTIAL | `RequireStepUp` middleware + `NullStepUpAuthProvider` stub (ADR-013) |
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
| P1-008 | Project Ranking | PARTIAL | Round, eligible list, rank recording, completion with frozen hashed order: `ProjectRankingTest`, `RankingRulesTest`. Cannot run in production until BRHMC sets the ranking method (decision register item 2); unconfigured rules fail closed (no ties, no deviation) |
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
| P2-005 | Reservation ledger preventing overspend | PARTIAL | Append-only fund ledger written under fund row locks; never exceeds the fund: `BudgetPhase2Test`. PR reservations and CAF commitments are Phase 3 |
| P2-006 | Funding validation evidence | PARTIAL | Each ledger entry records the fund balance before it; the CAF-level check is Phase 3 |
| P2-007 | Final PPMP and WFP | IMPLEMENTED | Built from the locked Indicative APP; within allocation in total and per fund; revision versions: `BudgetPhase2Test` |
| P2-008 | Final Consolidated APP | IMPLEMENTED | From current approved Final PPMPs; HoPE approval; stale sources blocked: `BudgetPhase2Test` |
| P2-009 | Final APP lock | IMPLEMENTED | Content hash on lock; locked versions protected by database triggers: `BudgetPhase2Test` |
| P2-010 | Supplemental APP path | BLOCKED | Legal trigger and authority unresolved — decision register Part 2 item 12 |

## P2.5 — Prerequisites for procurement
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P25-001 | Supplier registration | NOT_STARTED | |
| P25-002 | Supplier document upload with expiry tracking | BLOCKED | Document checklist unresolved — questions A9 |
| P25-003 | Supplier eligibility status | NOT_STARTED | |
| P25-004 | MYCA records | NOT_STARTED | |
| P25-005 | BAC committee and TWG assignments | NOT_STARTED | |

## P3 — Procurement Activity (formerly M3)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P3-001 | Purchase Request from approved PPMP item | NOT_STARTED | |
| P3-002 | PR lineage validation to fund source | NOT_STARTED | |
| P3-003 | MYCA gate | NOT_STARTED | |
| P3-004 | PR review workflow | NOT_STARTED | |
| P3-005 | Market Study | NOT_STARTED | |
| P3-006 | TOR / specifications | NOT_STARTED | |
| P3-007 | CAF issuance with printable output | BLOCKED | Official CAF layout and numbering unresolved — questions B1 |
| P3-008 | CAF amount lock | NOT_STARTED | |
| P3-009 | CAF gate | NOT_STARTED | |
| P3-010 | Procurement mode recommendation (advisory) | BLOCKED | Mode conditions and thresholds unresolved — questions A4 |
| P3-011 | Procurement mode human decision | NOT_STARTED | |
| P3-012 | Calendar of Activities | NOT_STARTED | |
| P3-013 | Bid bulletins with material-amendment extension | NOT_STARTED | |
| P3-014 | Opportunity posting | NOT_STARTED | |
| P3-015 | Clarifications and responses | NOT_STARTED | |
| P3-016 | Sealed bid submission | BLOCKED | Key custody model unresolved — decision register Part 2 item 3 |
| P3-017 | Bid amount absent from database until opening | NOT_STARTED | |
| P3-018 | Bid intake closure at deadline | NOT_STARTED | |
| P3-019 | Bid opening with authorisation and quorum | BLOCKED | Quorum and video requirement unresolved — questions A3 |
| P3-020 | Observer sign-in and evidence record | NOT_STARTED | |
| P3-021 | Completeness check | NOT_STARTED | |
| P3-022 | Technical evaluation | NOT_STARTED | |
| P3-023 | Financial evaluation | NOT_STARTED | |
| P3-024 | Bid Abstract | NOT_STARTED | |
| P3-025 | Ranking | NOT_STARTED | |
| P3-026 | Post-qualification with next-ranked fallback | NOT_STARTED | |
| P3-027 | Protest / MR suspension enforcement | BLOCKED | Process unresolved — questions A8 |
| P3-028 | Conflict-of-interest and beneficial-ownership check | NOT_STARTED | |
| P3-029 | BAC resolution | NOT_STARTED | |
| P3-030 | Award approval | NOT_STARTED | |
| P3-031 | Notice of Award | NOT_STARTED | |
| P3-032 | Contract record and versioning | NOT_STARTED | |
| P3-033 | Signature ladder | BLOCKED | Signature sequence and e-signature acceptance unresolved — questions D1, D2 |
| P3-034 | Performance security | NOT_STARTED | |
| P3-035 | Notice to Proceed | NOT_STARTED | |
| P3-036 | Failed procurement path | BLOCKED | Next procedure unresolved — questions A7 |
| P3-037 | Procurement closure / cancellation | NOT_STARTED | |

## P4 — Supplier Portal (formerly M4)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P4-001 | Public opportunity browsing without account | NOT_STARTED | |
| P4-002 | Supplier account creation | NOT_STARTED | |
| P4-003 | BAC Secretariat approval of supplier account | NOT_STARTED | |
| P4-004 | Document correction loop | NOT_STARTED | |
| P4-005 | Opportunity search and detail | NOT_STARTED | |
| P4-006 | Participation records | NOT_STARTED | |
| P4-007 | Bid submission wizard | NOT_STARTED | |
| P4-008 | Submission receipt with hash | NOT_STARTED | |
| P4-009 | Supplier notices | NOT_STARTED | |
| P4-010 | Supplier dashboard | NOT_STARTED | |
| P4-011 | Document expiry warnings | NOT_STARTED | |
| P4-012 | Blacklist / suspension enforcement | BLOCKED | Process unresolved — questions A10 |

## P5 — Reports (formerly M5)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P5-001 | Report registry | NOT_STARTED | |
| P5-002 | Shared report filters | NOT_STARTED | |
| P5-003 | Scope-aware report queries | NOT_STARTED | |
| P5-004 | Report run logging | NOT_STARTED | |
| P5-005 | PDF / CSV / XLSX export | NOT_STARTED | |
| P5-006 | Procurement pipeline report | NOT_STARTED | |
| P5-007 | PPMP vs APP variance report | NOT_STARTED | |
| P5-008 | Budget utilisation report | NOT_STARTED | |
| P5-009 | Supplier compliance report | NOT_STARTED | |
| P5-010 | Audit trail export for COA | NOT_STARTED | |
| P5-011 | Red flag report | BLOCKED | Exception rules unresolved — decision register Part 2 item 12 |
| P5-012 | Role-based dashboards | NOT_STARTED | |

## P6 — Related modules (formerly M6)
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| P6-001 | BAC administration (remainder) | NOT_STARTED | |
| P6-002 | BAC activity and minutes | NOT_STARTED | |
| P6-003 | BAC resolutions | NOT_STARTED | |
| P6-004 | MYCA request workflow | BLOCKED | Applicability rules unresolved — questions G4 |
| P6-005 | Contract implementation milestones | NOT_STARTED | |
| P6-006 | Delivery recording | NOT_STARTED | |
| P6-007 | Inspection recording | NOT_STARTED | |
| P6-008 | Acceptance decision | NOT_STARTED | |
| P6-009 | Contract variation (versioned) | NOT_STARTED | |
| P6-010 | Payment status tracking (tracking only) | NOT_STARTED | |
| P6-011 | Contract close-out | NOT_STARTED | |
| P6-012 | Supplier performance rating | NOT_STARTED | |
| P6-013 | Public transparency portal | BLOCKED | Not confirmed in scope — decision register Part 2 item 23 |
| P6-014 | Framework agreements | BLOCKED | Not confirmed in scope — decision register Part 2 item 23 |

## Cross-Cutting
| ID | Requirement | Status | Evidence / Test |
|---|---|---|---|
| X-001 | Server-side authorization | NOT_STARTED | |
| X-002 | Office scope enforcement | NOT_STARTED | |
| X-003 | Segregation of duties | BLOCKED | SoD matrix unresolved — questions C3 |
| X-004 | Append-only audit events | DONE | Hash-chained `audit_events` with scoped search/export |
| X-005 | Audit integrity/hash chain | NOT_STARTED | |
| X-006 | Approved artifact versioning | NOT_STARTED | |
| X-007 | Sealed bid confidentiality | NOT_STARTED | |
| X-008 | No hard delete of retained records | NOT_STARTED | |
| X-009 | Super Administrator procurement-authority boundary | NOT_STARTED | |
| X-010 | Supplier and internal authentication separation | NOT_STARTED | |
| X-011 | Transactional integrity of material state changes | NOT_STARTED | |
| X-012 | Traceability chain enforcement | NOT_STARTED | |
| X-013 | Effective-dated rule resolution (historical accuracy) | NOT_STARTED | |
| X-014 | No unverified external-action claims | NOT_STARTED | |
| X-015 | Human decision authority on recommendations | NOT_STARTED | |
| X-016 | Accessibility conformance | BLOCKED | Target level unresolved — decision register Part 2 item 18 |

## Change Log
| Date | Change | Reason |
|---|---|---|
| 2026-09-05 | Initial repository baseline | Project start |
| 2026-09-06 | Renumbered M1–M6 to P1–P6 per ADR-009; added P2.5; expanded coverage to all phases; added P0-020 to P0-030 and X-008 to X-016; marked items blocked by unresolved BRHMC decisions | Build order decision and full-lifecycle traceability |
| 2026-09-07 | P0-002/P0-003/P0-004 marked IMPLEMENTED; P0-001 IN_PROGRESS — Laravel 13 + Next.js 16 scaffold, portable MySQL, DDD module folders | Foundation setup started |
