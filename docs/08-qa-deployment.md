BRHMC PROCUREMENT MANAGEMENT SYSTEM

08 — QA, UAT & Deployment Specification

Bicol Regional Hospital and Medical Center (BRHMC)
Implementation baseline: Next.js + TypeScript • Laravel 13 • MySQL • Redis • Private S3-compatible storage • REST API

Version 1.0 | Development & Go-Live Baseline

# Document Control

# 1. Purpose and Scope

This specification defines the quality-assurance lifecycle for BPMS from development verification through staging/UAT, production deployment, rollback, and post-go-live hypercare. It covers functional testing, workflow and gate testing, security testing, accessibility, data integrity, performance, backup/restore, release controls, and role-based UAT.

The blueprint requires automated verification, security review, accessibility pass, staging UAT with BRHMC staff, signed UAT for each module swimlane, additive migrations, feature flags, a deployment runbook, backup/restore rehearsal, and 30-day hypercare. fileciteturn6file5L240-L259

# 2. QA Principles

Test business behavior through the same application boundaries used in production.

Test both the happy path and direct HTTP/API bypass attempts.

Every hard gate needs at least one explicit failure test.

Authorization tests must cover permission, office scope, module gates, and segregation of duties.

Security-sensitive invariants must be tested independently of UI behavior.

Workflow transitions and audit entries must be verified together.

Approved artifacts, audit records, and historical procurement evidence must remain immutable.

Legal-sensitive thresholds, clocks, checklists, and modes are reference data; tests must verify configuration-driven behavior rather than hard-coded values.

UAT is performed by actual BRHMC role representatives on staging, using approved scenarios and evidence.

Production deployment is controlled, reversible, and backed by a tested restore procedure.

# 3. Quality Gates Across the SDLC

# 4. Test Levels

# 5. Test Data and Environment Strategy

The source blueprint specifies local/demo, CI, staging with anonymized or synthetic FY data, and production with live data/private storage; it also requires DEMO_MODE not to expose production paths and production backups to be tested. fileciteturn6file5L288-L293

# 6. Definition of Done

Additive migrations only; historical/legacy tables required by the blueprint are not dropped.

Policies and office-scoping tests exist for every write.

Every state change uses workflow transition plus an audit entry.

Happy path, HTTP-bypass, and at least one gate-failure test exist for each increment.

No new statutory number is introduced as a code literal; reference data contains legal citation/effective-date fields.

Traceability and gap documentation are updated.

Disabled modules return the expected denied/disabled behavior.

UI copy does not claim PhilGEPS publication, DBM submission, or bank disbursement unless an actual integration exists.

These requirements are explicitly stated in the blueprint's Definition of Done. fileciteturn6file6L303-L313

# 7. Core Functional QA Scenarios

# 8. Security and Negative Testing

Attempt every protected stage through direct HTTP/API calls, not only through the UI.

Verify a user cannot act outside office scope.

Verify Super Admin cannot perform procurement approval/NTP functions.

Verify supplier authentication cannot resolve internal routes and vice versa.

Verify a supplier cannot access another supplier's restricted documents or bid packet.

Verify sealed bid amount remains genuinely NULL before authorized opening and remains unreadable even to Super Admin.

Verify bid opening requires the configured quorum/dual authorization and records required evidence.

Verify approved documents cannot be overwritten.

Verify audit events cannot be edited/deleted by normal application users.

Verify gate overrides require permission, reason, and audit evidence.

Verify upload validation and malware scanning/quarantine behavior.

Run dependency audits and applicable penetration testing before go-live.

The blueprint's test strategy explicitly includes composer/npm audit, sealed-bid, beneficial-ownership encryption, mass-assignment, CSRF, session, penetration, authorization, cross-guard, immutable-audit, and backup tests. fileciteturn6file6L314-L323

# 9. Workflow, Gate and Audit Invariants

# 10. Accessibility QA

Keyboard-only path through forms, tables, dialogs, approval actions, and critical workflows.

Labels, descriptions, required-field indicators, and error messages are programmatically meaningful.

Focus order and visible focus behavior are usable.

Contrast target is at least 4.5:1 for applicable normal text.

Modal dialogs can be opened, navigated, and closed without trapping users incorrectly.

Validation errors identify the affected field and preserve recoverable user input where appropriate.

The blueprint explicitly includes keyboard-path checks, label/error semantics, and contrast ≥ 4.5:1 in its test strategy. fileciteturn6file6L321-L323

# 11. Performance and Reliability QA

Measure page/API response time for high-use dashboards, tables, forms, document lists, and report queries.

Test pagination and filtering with realistic procurement volumes.

Test concurrent edits to approval-sensitive records using optimistic concurrency/version checks.

Test duplicate/retried commands where idempotency is required.

Test Redis/cache degradation and verify secure failure behavior.

Test object-storage failures during upload/download workflows.

Test long-running reports/jobs and queue retry behavior.

Establish production performance targets with BRHMC; do not invent statutory or organizational SLAs here.

# 12. UAT Governance

UAT must be conducted on staging using approved role cards and representative BRHMC users. Each module's critical swimlane must be executed from start to finish, including at least one negative/gate scenario.

# 13. Minimum UAT Scripts

These scripts are directly represented in the blueprint's minimum UAT set. fileciteturn6file6L324-L335

# 14. Defect Management

Every defect must record reproducibility, environment, affected role/module, expected vs actual behavior, evidence, severity, owner, remediation, and retest result. Security/legal defects require appropriate escalation rather than being treated as ordinary UI bugs.

# 15. Release Readiness Checklist

Requirements and gap decisions are documented.

All release-scope migrations are additive and reviewed.

Automated tests pass in CI.

Critical functional journeys pass in staging.

Authorization and office-scope matrix passes.

Sealed-bid security tests pass.

Audit-chain/integrity tests pass.

Dependency/security scans are reviewed.

Accessibility acceptance checks pass.

Backup/restore rehearsal is complete.

Production configuration and secrets are verified.

Monitoring, logging, and alerting are operational.

Rollback plan has been rehearsed or technically validated.

UAT scripts are signed by authorized BRHMC representatives.

Known residual risks are formally accepted by the appropriate owner.

# 16. Deployment Strategy

Use controlled releases with an explicit version/build identifier.

Back up production database and required object-storage/configuration dependencies before release.

Apply additive database migrations before enabling dependent application functionality.

Deploy application code and validate health checks.

Run smoke tests against production using safe, non-destructive checks.

Enable modules/features using flags where applicable.

Monitor logs, queue health, errors, response times, and security events after release.

Keep legacy procurement tables read-only where required by the blueprint; do not drop them during migration.

# 17. Deployment Sequence

# 18. Rollback and Recovery

Prefer application rollback to a previously verified build when database changes are backward-compatible.

Do not roll back by destructive deletion of procurement/audit data.

Database migrations must have an explicitly reviewed recovery strategy; additive changes should be designed to minimize rollback risk.

If corruption or integrity loss occurs, invoke the approved recovery/restore procedure rather than editing audit/procurement evidence manually.

Document incident, affected transactions, restoration point, reconciliation steps, and post-recovery validation.

# 19. Post-Go-Live Hypercare

Operate a defined hypercare period; the blueprint calls for 30-day hypercare.

Track production defects, security alerts, user questions, training gaps, and workflow bottlenecks.

Review high-risk procurement transactions and gate failures during stabilization.

Perform change control for fixes; emergency fixes still require audit/evidence.

At hypercare exit, review unresolved defects, monitoring trends, backup status, training needs, and ownership of ongoing support.

The blueprint identifies 30-day hypercare plus monitoring, training, and change control. fileciteturn6file5L256-L259

# 20. Operations and Maintenance

Maintain a controlled release calendar.

Review dependency vulnerabilities and security findings regularly.

Review legal/policy reference data periodically; the blueprint calls for quarterly legal re-pull as an operational activity.

Monitor backup success and periodically rehearse restore.

Review audit-chain verification and storage integrity.

Review feature flags and ensure disabled modules remain inaccessible.

Maintain runbooks for deployment, rollback, backup/restore, incident response, and key operational procedures.

The source roadmap specifies quarterly legal re-pull, monitoring, training, and change control as part of operations/hypercare. fileciteturn6file5L256-L259

# 21. Implementation Roadmap and Test Alignment

The roadmap and sequencing are taken from the blueprint's implementation increments; it specifically cautions not to compress S4 because sealed-bid and award defects can become legal defects. fileciteturn6file5L260-L287

# 22. Production Acceptance Criteria

All Critical defects are closed or formally accepted by the appropriate authority.

Core UAT journeys UAT-01 through UAT-07 pass.

Security negative tests pass, including sealed-bid and Super Admin restrictions.

Workflow transitions and audit events are verified.

Backup/restore has been rehearsed.

Production secrets and private storage are correctly configured.

Monitoring and incident response contacts are operational.

Accessibility baseline passes.

Deployment and rollback runbooks are approved.

Required legal/policy reference data has been validated and loaded.

Any external integration is explicitly identified as implemented, tracked-only, or disabled.

Go-live approval is documented.

# 23. Validation Items Requiring BRHMC Decision

Final UAT participants and authorized signatories per module.

Exact production RPO/RTO and backup retention.

Approved performance targets and capacity thresholds.

Incident severity/escalation matrix and support ownership.

Penetration-test scope, frequency, and remediation SLA.

Approved accessibility target beyond the baseline specified here.

Release/change-management approval process and maintenance windows.

Exact legal/policy revalidation schedule and responsible office.

Final retention, archival, and legal-hold requirements.

External integration readiness and ownership.

# 24. Source Basis and Scope Note

This document is based on the BRHMC BPMS development blueprint, particularly its SDLC, implementation increments, environment strategy, Definition of Done, test strategy, UAT scripts, and deployment/hypercare requirements. Source-derived requirements are cited inline. Exact organizational approval authorities, production SLAs, RPO/RTO, capacity targets, and operational schedules remain BRHMC decisions unless explicitly defined by the source.



| Item | Value |

| --- | --- |

| Document | QA, UAT & Deployment Specification |

| System | BRHMC Procurement Management System (BPMS) |

| Document No. | 08 |

| Purpose | Define verification, validation, release, deployment, rollback, and hypercare controls |

| Primary Test Focus | Workflow, authorization, gates, sealed bids, audit integrity, data integrity, accessibility |

| Environments | Local/Development, CI/Test, Staging/UAT, Production |

| Status | Development baseline; organizational/legal/security validation required before production |





| Gate | Required Evidence | Exit Criteria |

| --- | --- | --- |

| Requirements | Approved requirements, gap list, traceability | Scope and unresolved assumptions documented |

| Architecture | Architecture review; sealed-bid threat model | Architecture accepted for implementation |

| Implementation | Code review; unit/feature tests; migrations reviewed | Definition of Done satisfied |

| CI Verification | Automated test suite; dependency audits | CI green; security checks acceptable |

| Integration/Staging | End-to-end workflows; realistic/synthetic data | Critical defects resolved |

| Security | Authorization, sealed-bid, session, upload, dependency, penetration tests as applicable | Security findings accepted/remediated |

| Accessibility | Keyboard, labels/errors, contrast and interaction checks | Accessibility acceptance criteria met |

| UAT | Role-based walkthroughs and signed scripts | Business owners sign off |

| Release Readiness | Backup/restore rehearsal; runbook; rollback plan | Go-live approval |

| Hypercare | Monitoring, incident tracking, training/change control | Stabilization exit approved |





| Level | Scope | Examples |

| --- | --- | --- |

| Unit | Pure domain/application logic | Gates, ranking math, numbering, SLA calculations, hash chain |

| Feature/API | Application use cases and authorization | Submit PR, issue CAF, approve mode, opening, award, NTP |

| Integration | Cross-context behavior | PPMP→APP→PR; supplier→sealed bid; award→contract→NTP |

| End-to-End | Complete user journeys | Budget Call through APP; competitive procurement PR→NTP |

| Security | Abuse and confidentiality boundaries | HTTP bypass, IDOR, sealed unreadability, CSRF/session, uploads |

| Property/Invariant | Rules that must always hold | No hard-delete, audit append-only, sealed bid amount NULL before opening |

| Accessibility | Keyboard and semantic UX | Modal keyboard path, labels, error semantics, contrast |

| Backup/Recovery | Operational resilience | Restore database/object files and recover application |

| UAT | Business validation by role | Role cards and signed module swimlanes |





| Environment | Data / Configuration | Purpose |

| --- | --- | --- |

| Local / Development | SQLite or local Postgres where appropriate; demo seeder; DEMO_MODE | Developer workflow; AI/Transparency/FA disabled |

| CI | Ephemeral test database | Automated unit/feature/integration/security tests |

| Staging / UAT | Anonymized or synthetic FY data; production-like infrastructure | Business validation; no live sensitive production data |

| Production | Live agency data; private object storage; real secrets | Controlled release only |





| ID | Scenario | Critical Assertions |

| --- | --- | --- |

| QA-01 | Budget Call → Proposal → Ranking → Indicative APP | Required inputs; ranking evidence; APP lock; EPA tagging |

| QA-02 | GAA → Allocation → Final PPMP → Final APP | Allocation balances; final lock; revisions controlled |

| QA-03 | PR from approved APP | Free-text PR path blocked; APP inclusion and remaining allocation enforced |

| QA-04 | CAF | Funding validation; numbered printable CAF; amount locks after issuance |

| QA-05 | Procurement mode | Engine recommends only; authorized human selection/approval required |

| QA-06 | Calendar/Bid Bulletin | Single procurement calendar; material amendment extends deadline |

| QA-07 | Supplier registration | Pending account; document review; correction loop; explicit approval |

| QA-08 | Sealed bid | Encrypted/unreadable before opening; quorum unlock; opening evidence |

| QA-09 | Evaluation/ranking | Human-confirmed eligibility; LCB/HRB result; next-ranked fallback after failed post-qual |

| QA-10 | Protest/MR | Unresolved protest suspends downstream workflow |

| QA-11 | NOA | EPA/budget gate; winner must satisfy applicable LCB/HRB outcome |

| QA-12 | Contract/NTP | Signature ladder; NTP rejected without required signed contract; NTP starts clock |

| QA-13 | Post-award | Contract milestones, delivery, inspection, acceptance, and payment status tracking |

| QA-14 | Reports | Shared filters; correct read-only projections; report run is auditable |





| Invariant | Test |

| --- | --- |

| No invalid stage jump | Call every later-stage endpoint from earlier states; all are rejected |

| No CAF, no procurement start | Remove/void CAF and attempt transition |

| MYCA hard gate | Required-but-invalid/missing MYCA blocks submit |

| Mode decision is human-confirmed | Recommendation alone cannot advance workflow |

| Protest suspension | Open protest; downstream transition is blocked until all unresolved protests are cleared |

| NTP dependency | Unsigned/incomplete contract prevents NTP |

| Audit coupling | Every successful material transition creates exactly the expected audit event |

| Audit immutability | Attempt update/delete; verify rejection and chain integrity |

| Approved artifact immutability | Attempt edit; verify version/supersede path |

| Budget integrity | Attempt commitment above available balance; verify rejection |





| Role Card | Minimum Coverage |

| --- | --- |

| End User | Proposal, HGDG, market scoping, TOR/WFP, PPMP, PR, implementation/acceptance inputs |

| Division Head | Review/endorsement and division-scoped visibility |

| Planning/Budget | Budget Call, consolidation, allocation, PPMP/APP |

| Budget Officer | Funding validation and CAF |

| BAC Secretariat | Procurement workflow, calendar, postings, supplier review, audit/reporting |

| BAC/Chair | Mode approval, evaluation/recommendation, proceedings |

| HoPE | Required approval gates, award/NOA/NTP actions as delegated |

| Supplier | Registration, correction cycle, eligibility, sealed bid, Q&A |

| Auditor/COA View-only | Audit trail/report access; no mutation |





| Script | Journey | Pass Evidence |

| --- | --- | --- |

| UAT-01 | Planning: Budget Call → proposal → ranking → Indicative APP lock → EPA | Completed workflow + screenshots/evidence + sign-off |

| UAT-02 | Budget: GAA → division allocation → Final PPMP → Final APP → Supplemental APP | Balances and locks verified |

| UAT-03 | Supplier: public browse → registration → correction → approval → sealed bid | Supplier isolation and bid security verified |

| UAT-04 | Competitive: PR → CAF → mode → bulletin → opening → evaluation → post-qual fallback → NOA → contract → NTP | Complete traceability and gates verified |

| UAT-05 | Gates: MYCA block, CAF missing, EPA hold, protest suspend, blacklist, BO conflict | Every expected block occurs |

| UAT-06 | Audit: COA/auditor exports trail | Read-only audit export |

| UAT-07 | Negative: Super Admin attempts NTP; supplier attempts internal procurement route | Both denied |





| Severity | Definition | Release Treatment |

| --- | --- | --- |

| Critical | Legal/security/data-integrity defect; unauthorized disclosure; broken core procurement gate | No production release |

| High | Major workflow broken; significant role cannot complete core function | Normally no release until fixed/accepted by authorized owner |

| Medium | Material usability or non-core functional defect with workaround | Release only with documented acceptance |

| Low | Cosmetic/minor issue with no material business/security impact | May be deferred with owner approval |





| Step | Activity | Control |

| --- | --- | --- |

| 1 | Change freeze / release candidate | Approved commit/build only |

| 2 | Backup | Verified backup completion |

| 3 | Pre-flight | Environment, secrets, storage, queues, DB connectivity |

| 4 | Migration | Additive migrations; verify schema |

| 5 | Application release | Deploy approved build |

| 6 | Smoke test | Auth, permissions, dashboard, key read/write path |

| 7 | Feature enablement | Enable only approved modules |

| 8 | Business validation | Critical production-safe checks |

| 9 | Monitoring | Elevated observation window |

| 10 | Release close | Record version, migration, evidence, owner, issues |





| Increment | Scope | QA Focus |

| --- | --- | --- |

| S0 | Foundation: scaffold, RBAC, workflow, audit, docs, numbering, notifications, module manager | Security baseline, authorization, workflow/audit invariants |

| S1 | Planning through Indicative APP, ranking, EPA | Planning E2E and budget/planning gates |

| S2 | Supplier guard, opportunities, BAC registry | Cross-guard isolation, registration/document review |

| S3 | GAA/allocation, Final/Supplemental APP, MYCA | Budget integrity and MYCA gates |

| S4 | PR, CAF, mode, calendar, bulletins, sealed bid, evaluation, protest, NOA, NTP | Highest-risk E2E/security/legal defect coverage |

| S5 | Contracts, inspection, payment tracking, close-out, rating | Post-award integrity and reporting |

| S6 | Reports, red flags, dashboard | Read-model accuracy, audit of report runs |

| S7 | Framework Agreements, Transparency, AI | Feature flags, isolation, policy readiness |

| S8 | Hardening, privacy, backup/restore, UAT, go-live | Release readiness and operational resilience |


