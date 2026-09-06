BRHMC PROCUREMENT MANAGEMENT SYSTEM

07 — Security, Authorization & Audit Specification

Bicol Regional Hospital and Medical Center (BRHMC)
Implementation baseline: Next.js + TypeScript • Laravel 13 • MySQL • Redis • Private S3-compatible storage • REST API

Version 1.0 | Development Specification

# Document Control

# 1. Purpose and Scope

This specification defines the security, authorization, confidentiality, auditability, and operational controls for BPMS. It applies across planning, budget, procurement, bidding/evaluation, suppliers, contracts, BAC/MYCA, documents, workflow, reporting, administration, integrations, and all three system surfaces.

The source blueprint requires least privilege, RBAC, segregation of duties, encryption, an encrypted bid vault, immutable audit logging, secure backups, disaster recovery, rate limiting, malware scanning, document validation, OWASP protections, and penetration testing. Every material state change must pass through the workflow engine, occur in one database transaction, and emit a hash-chained audit entry. fileciteturn6file4L196-L212

# 2. Security Principles

Security is enforced server-side; UI hiding is never a substitute for authorization.

Permissions are checked instead of role-name strings. Roles are collections of permissions.

Office scoping limits what an otherwise-authorized user may access or act upon.

Module gates can block, warn, or be off; permitted overrides are explicit, permissioned, justified, and audited.

Every material workflow transition is transactional and auditable.

Approved artifacts are never overwritten; corrections use versioning or audited supersede.

Retained procurement and audit records are not hard-deleted.

Sensitive sealed bids must remain unreadable before authorized opening; RBAC alone is insufficient.

The system recommends; authorized human officers make procurement mode, eligibility, award, and disqualification decisions.

External actions are never represented as completed unless the system actually performed or confirmed the integration.

# 3. Threat Model

# 4. Authentication and Session Security

## 4.1 Internal Staff Authentication

Use a dedicated internal staff authentication guard.

Require MFA for privileged and security-sensitive operations; agency identity/SSO may be integrated if approved.

Use short-lived authenticated sessions/tokens appropriate to the chosen Laravel authentication architecture.

Apply secure cookie settings, session rotation after authentication, idle/absolute timeout policies, and server-side logout/revocation.

Authentication failures and security-relevant account changes must be auditable.

Disable or lock accounts according to agency account lifecycle policy; never bypass authorization because a user is an administrator.

## 4.2 Supplier/Bidder Authentication

Use a wholly separate supplier authentication guard from internal staff.

Public opportunity browsing requires no account; submitting bids requires an approved supplier account.

A supplier session can never resolve internal routes, and internal users must not be redirected into the supplier login flow.

Supplier actions are scoped to the supplier's own account, documents, participation, and submissions.

The blueprint explicitly requires the separate supplier guard and cross-guard isolation, including that supplier users cannot reach internal routes. fileciteturn6file2L99-L117

# 5. Authorization Model

Authorization is evaluated in four layers, in order:

## 5.1 Permission Design

Permissions should represent business capabilities, not screens. Examples: planning.proposal.submit, budget.caf.issue, procurement.mode.approve, bidding.open, award.approve, contract.sign, ntp.issue, audit.export.

Roles are permission bundles. Application code must not contain checks such as 'if role == Chair' when a permission check can express the authorization requirement.

Permissions must be enforced at API/application-service level and, where appropriate, at query/data-access level.

Sensitive operations require the specific permission plus applicable workflow and gate conditions.

## 5.2 Office Scope

Store explicit user-to-office scopes rather than assuming a role implies agency-wide access.

End Users and Division Chiefs are scoped to their own unit; chiefs may include descendants. Agency-wide roles see only offices explicitly authorized to them.

Every read and write that handles scoped procurement data must apply scope constraints server-side.

Attempted access outside scope must be denied and, where security-relevant, audited.

The blueprint specifies office scoping and distinguishes unit-scoped staff from agency-wide roles. fileciteturn6file4L219-L228

# 6. Role and Permission Baseline

The source blueprint explicitly excludes Super Administrator from procurement approving permissions and requires permission checks rather than role-name checks. fileciteturn6file4L200-L208

# 7. Segregation of Duties

The blueprint's negative tests include that Super Admin cannot issue NTP and that Admin cannot hold award/NTP approving permissions. fileciteturn6file6L324-L335 fileciteturn6file7L345-L346

# 8. Sealed Bid Security Architecture

This is a high-risk security boundary and must be implemented as data confidentiality, not merely UI authorization.

Store sealed bid payloads in an encrypted bid vault/private storage path with tightly scoped cryptographic access.

Keep the plaintext bid_amount genuinely NULL until the recorded authorized opening; do not store the amount in plaintext and merely hide it with RBAC.

Require quorum/dual authorization to unlock sealed bids.

Record the opening time, authorizers, participating observers, video evidence reference, and immutable opening record.

Do not permit Super Administrator access to sealed content before opening.

After opening, expose only the information appropriate to each actor; other suppliers' bid packets remain invisible except through permitted published outputs such as the Bid Abstract.

Any correction to the opening record must be an audited, justified supersede; never silently overwrite the original.

The blueprint explicitly requires quorum/dual authorization, mandatory video, observer sign-in, an immutable opening record, encrypted sealed_bid_amount, and NULL plaintext bid_amount until opening. fileciteturn6file0L10-L18

# 9. Document and File Security

Use private S3-compatible object storage for non-public procurement documents.

Persist document metadata, versions, checksums, classification, ownership/scope, and access events.

Validate extension, MIME type, file signature where feasible, size limits, and filename/path safety.

Run malware scanning before a file becomes available to downstream workflows.

Do not overwrite approved artifacts. Create a new version or audited supersede.

Generate controlled download URLs or authorized streaming responses; do not expose raw object-store paths.

Restrict access to sensitive supplier beneficial-ownership information and sealed bid documents.

Public disclosure must use an explicit publication state and must not accidentally expose private document objects.

# 10. Sensitive Data Classification

Beneficial ownership is specifically required to be encrypted at rest and blind-indexed for exact-match lookup without decrypting every row. fileciteturn6file2L99-L103

# 11. Workflow and Gate Security

Every material state change must execute through WorkflowEngine (or equivalent application service), inside one database transaction.

Each transition emits one hash-chained audit event containing actor, timestamp, action, old/new state, relevant record identifiers, and reason/evidence where applicable.

Hard gates such as MYCA validity, APP inclusion, CAF issuance, and budget availability must be evaluated server-side.

Gate overrides require an explicit permission, a reason, the acting user, timestamp, and audit event.

Stage order must be enforced at the HTTP/application boundary; users must not advance records by calling later endpoints directly.

Protests/MRs that suspend downstream procurement steps must be enforced as a workflow condition, not only a UI banner.

The source requires transactional workflow transitions, hash-chained audit entries, configurable gates, and audited overrides. fileciteturn6file4L196-L206

# 12. Audit and Event Logging

## 12.1 Audit Requirements

Audit every material create, submit, return, approve, reject, issue, open, evaluate, rank, suspend, resume, award, sign, contract, NTP, gate override, document access, configuration change, and security-sensitive action.

Audit events are append-only. Normal application users cannot update or delete them.

Important changes record old and new values or a structured before/after representation.

Record actor identity, action, target type/ID, timestamp, request/correlation ID, office scope, outcome, reason, and relevant metadata.

Audit authorization failures and security events where useful for detection and investigation.

Expose audit trails to authorized auditors as read-only exports; the blueprint identifies an immutable audit-trail export for auditors/COA.

The reporting specification identifies an audit trail export for auditors/COA containing the full immutable trail for a selected record or period. fileciteturn6file1L85-L89

## 12.2 Hash Chain

Each audit event should contain a canonical serialized payload, event hash, and previous-event hash. Verification must detect deletion, insertion, or modification within the chain. A separate chain anchor/checkpoint may be retained for operational verification. The precise cryptographic algorithm and anchoring mechanism require implementation/security review before production.

# 13. API Security

All state-changing API operations require authenticated authorization unless explicitly public.

Apply permission and office-scope checks inside application services/policies, not only route middleware.

Use request validation and allowlisted fields; avoid mass-assignment of protected status/approval fields.

Use idempotency controls for operations where retries could duplicate business effects.

Use optimistic concurrency/version checks for approval-sensitive resources.

Return generic authorization errors that do not leak restricted record existence when appropriate.

Rate-limit authentication, public registration, supplier uploads, Q&A, and other abuse-prone endpoints.

Protect state-changing browser flows with CSRF defenses where cookie-based authentication is used.

Never expose encryption keys, internal storage paths, stack traces, SQL, or restricted audit data in API responses.

API responses must respect the same data classification rules as the UI.

# 14. Frontend / Browser Security

Treat Next.js as a presentation and interaction layer; security decisions remain server-side in Laravel.

Do not place procurement rules, statutory thresholds, or authorization decisions only in client code.

Use secure headers appropriate to deployment, including a reviewed Content Security Policy where practical.

Escape/render untrusted supplier content safely; sanitize any intentionally supported rich text.

Prevent insecure direct object references by using server-side ownership/scope checks on every resource.

Do not cache restricted procurement or sealed bid content in shared/browser caches.

Make confidentiality visible in UX without revealing restricted values prematurely.

# 15. Laravel, MySQL, Redis and Storage Controls

# 16. Privacy and Data Minimization

Collect only personal and supplier information necessary for the procurement purpose.

Separate public procurement disclosure data from protected/confidential data.

Restrict access to beneficial ownership and identity information.

Use blind indexing where exact-match lookup is needed without broad decryption.

Define retention, archival, and lawful disclosure rules with BRHMC/DPO/legal stakeholders before production.

Do not send sensitive sealed/restricted procurement content to external AI providers.

Log security-relevant access to sensitive records where required for accountability.

# 17. Backup, Disaster Recovery and Business Continuity

Perform encrypted database backups and protected object-storage backups according to the agency-approved retention policy.

Keep backup credentials separate from normal application credentials.

Test restoration, not merely backup creation.

Rehearse recovery of MySQL, object storage, application configuration, and encryption-key dependencies.

Production deployment must not depend on demo/local data paths; the blueprint requires production backups to be tested.

Define RPO/RTO with BRHMC before production; these values are not fixed by the source blueprint.

The blueprint requires backup/restore rehearsal and production backups to be tested as part of deployment readiness. fileciteturn6file5L253-L293

# 18. Monitoring and Incident Response

Monitor authentication failures, unusual access patterns, repeated authorization denials, suspicious uploads, privileged changes, sealed-bid operations, and audit-chain verification failures.

Create security alerts for repeated failed access to restricted resources and unexpected privilege/configuration changes.

Preserve incident evidence without modifying original audit records.

Define incident severity, escalation contacts, containment steps, recovery, and post-incident review with BRHMC.

Security logs and procurement audit evidence must have controlled retention and access.

# 19. Secure Development and CI/CD

Run dependency/security audits for Composer and npm dependencies.

Run automated tests for authorization, gates, sealed bids, audit invariants, mass assignment, CSRF/session controls, and cross-guard isolation.

Use code review for security-sensitive changes.

Never commit secrets or production credentials.

Use additive migrations; do not drop legacy historical tables required by the blueprint.

Keep disabled modules inaccessible with 403/feature-gate behavior.

Do not introduce statutory numbers as code literals; use effective-dated reference data.

The blueprint's Definition of Done includes composer/npm audits, no raw SQL in the AI path, authorization/office-scope tests, immutable audit tests, sealed unreadability tests, and disabled-module 403 verification. fileciteturn6file6L303-L323

# 20. Security Testing and Acceptance Criteria

The source blueprint explicitly lists tests for sealed unreadability, HTTP bypass, append-only audit, Super Admin restrictions, CAF lock, protest suspension, EPA hold, and supplier/internal cross-guard behavior. fileciteturn6file6L314-L335

# 21. Retention and Archival

Retention periods, archival triggers, legal holds, and deletion/disposal rules must be confirmed by BRHMC, legal, records management, privacy, and audit stakeholders. Until approved, the implementation must not introduce hard-delete behavior for procurement/audit records. Archived data must retain integrity, provenance, access controls, and the ability to reconstruct required procurement history.

# 22. Security Operations Checklist

Production debug tooling disabled.

Secrets stored outside source control and rotated according to policy.

MFA enabled for required privileged users.

Permission matrix approved and tested.

Office-scope rules approved and tested.

SoD matrix approved.

Sealed bid threat model reviewed and penetration/security-tested.

Object storage private and access-controlled.

Malware/document validation pipeline operational.

Audit chain verification operational.

Backup and restore drill completed.

Security monitoring and incident escalation configured.

Dependency audits clean or formally accepted.

Penetration test completed before production go-live.

UAT negative/security scenarios signed off.

# 23. Validation Items Requiring BRHMC Decision

Exact MFA/SSO/identity-provider configuration and account lifecycle.

Approved role-to-permission matrix and delegation boundaries.

Office hierarchy and cross-office visibility rules.

Exact RPO/RTO and backup retention.

Audit retention and archival/legal-hold periods.

Encryption key-management platform, rotation schedule, and escrow/recovery process.

Exact security headers/CSP policy for production hosting.

Approved malware-scanning engine and quarantine process.

Penetration-testing scope, frequency, and remediation SLA.

Privacy classification, DPO requirements, and lawful disclosure/retention rules.

Whether any approved integrations will actually publish to PhilGEPS, submit to DBM, or interact with other external systems; otherwise these remain tracking-only.

Final legal/policy parameters must be loaded as effective-dated reference data rather than hard-coded values.

# 24. Traceability to BPMS Architecture

# 25. Implementation Rules — Non-Negotiable

Never rely on frontend hiding for security.

Never use role-name strings as authorization logic.

Never permit Super Admin to bypass procurement approval security.

Never store plaintext sealed bid amounts before authorized opening.

Never hard-delete retained procurement/audit evidence.

Never overwrite approved artifacts or audit events.

Never bypass workflow/gates through direct API calls.

Never expose another supplier's restricted data.

Never claim PhilGEPS publication, DBM submission, or bank disbursement without an actual integration.

Never place statutory thresholds/clocks/checklists as scattered code literals.

# 26. Source Basis and Scope Note

This document is derived primarily from the BRHMC BPMS development blueprint supplied for this project, especially its security principles, sealed-bid guarantee, supplier security/privacy requirements, workflow rules, acceptance criteria, Definition of Done, and test strategy. Source-derived controls are cited inline. The current implementation stack shown on this document follows the project architecture baseline already established for BPMS (Next.js + TypeScript, Laravel 13, MySQL, Redis, private S3-compatible storage). Exact cryptographic algorithms, retention periods, identity integration, RPO/RTO, and final legal/security policy values require BRHMC validation before production.



| Item | Value |

| --- | --- |

| Document | Security, Authorization & Audit Specification |

| System | BRHMC Procurement Management System (BPMS) |

| Document No. | 07 |

| Baseline Stack | Next.js + TypeScript; Laravel 13; MySQL; Redis; private S3-compatible object storage |

| Primary Surfaces | Internal Workspace; Supplier/Bidder Portal; Public Transparency Portal |

| Security Model | Authentication → Permission → Office Scope → Module Gate |

| Status | Development baseline; legal/security validation required before production |





| Threat | Primary Control | Verification |

| --- | --- | --- |

| Unauthorized internal access | Permission + office scope + module gate | Authorization matrix and HTTP bypass tests |

| Privilege escalation | Least privilege; no role-name checks; SoD | Negative permission tests |

| Premature sealed-bid disclosure | Encrypted vault; plaintext amount NULL until opening; quorum unlock | Sealed unreadability tests, including Super Admin |

| Bid/document tampering | Immutable/versioned artifacts; hashes; audit chain | Integrity and supersede tests |

| Cross-supplier access | Separate supplier guard; own-record scoping | Cross-guard and IDOR tests |

| Malicious uploads | MIME/type validation, malware scanning, private storage | Upload security tests |

| Session/API abuse | Secure cookies/tokens, CSRF where applicable, rate limits, validation | Security test suite |

| Audit manipulation | Append-only events + hash chain + restricted access | Hash-chain and mutation tests |

| Data loss | Encrypted backups + restore rehearsal + DR runbook | Restore drill |

| Misrepresentation of external action | Explicit integration status/tracking | UI/API acceptance tests |





| Layer | Question | Example |

| --- | --- | --- |

| 1. Authentication | Who is this principal? | Internal staff vs supplier |

| 2. Permission | Is this action permitted? | procurement.mode.approve |

| 3. Office Scope | Is this record within the principal's authorized organizational scope? | Own division or agency-wide scope |

| 4. Module Gate | Is the module/action currently enabled and are business gates satisfied? | MYCA valid; CAF issued; budget available |





| Actor / Role | Typical Permissions | Key Restrictions |

| --- | --- | --- |

| End User | Create proposal/PPMP inputs; create PR; implementation/acceptance inputs | Own office scope; cannot approve own segregation-sensitive decisions |

| Division Head | Review/endorse proposals, PPMP, allocations | Division scope; subject to SoD |

| Planning/Budget Unit | Budget call, consolidation, PPMP/APP processing, allocations | Cannot perform incompatible procurement approvals |

| Budget Officer | Funding validation; CAF issuance/print; fund certification | CAF amount controls; no unauthorized award/NTP |

| BAC Secretariat | Procurement administration, calendar, postings, proceedings, supplier review | Cannot self-approve procurement decisions reserved for BAC/HoPE |

| BAC / Chair | Mode approval, proceedings, evaluation outputs, award recommendation | Named approval; quorum and workflow gates |

| TWG | Technical evaluation, bid examination, post-qual support | Cannot independently convert recommendation into award |

| Procurement Unit | Administrative processing, notices, document/calendar handling | No unauthorized decision authority |

| Legal | Contract/legal review, protest support | No unrelated procurement approvals unless separately delegated |

| Accounting/Finance | Obligation/payment-status tracking | System does not disburse funds |

| Inspection/Property/End User | Delivery, inspection, acceptance | Cannot alter procurement award decision |

| HoPE | Specified planning/procurement approvals, NOA/NTP approvals as delegated | Named authority; workflow and SoD enforced |

| Auditor/COA View-only | Audit trail/report access | Cannot mutate procurement or audit records |

| Supplier/Bidder | Own registration, documents, Q&A, sealed bid participation | Separate guard; cannot access internal routes or other suppliers' packets |

| System/Super Administrator | Configuration/platform administration | Excluded from procurement approving permissions |





| Control | Rule |

| --- | --- |

| System administration vs procurement approval | System/Super Admin cannot issue procurement approvals, award, or NTP. |

| Recommendation vs approval | Mode engine recommends; authorized human approves. |

| Technical evaluation vs award | TWG/evaluation outputs do not themselves constitute award approval. |

| Supplier review vs supplier action | BAC review is separate from supplier submission. |

| Bid opening vs sealed-bid access | No user may inspect sealed bid content before the authorized opening. |

| Audit vs mutation | Auditors are view/export-only for audit trails. |

| Contract signing vs NTP | NTP cannot issue until required signed contract conditions are satisfied. |





| Class | Examples | Required Handling |

| --- | --- | --- |

| Public | Published opportunities; approved public disclosures; published Bid Abstract data | Explicit publication state; public read only |

| Internal | Workflow records; internal planning and routine operational data | Authenticated + permission + office scope |

| Confidential | Supplier compliance files; contracts; internal evaluation records | Least privilege; encrypted at rest; audited access |

| Restricted / Sealed | Sealed bids; bid amounts before opening; sensitive beneficial ownership | Encryption; dedicated access path; strict authorization; no premature disclosure |

| Audit Evidence | Immutable audit events, security logs, opening evidence | Append-only; restricted mutation; retention/backup controls |





| Component | Required Controls |

| --- | --- |

| Laravel 13 | Policies/gates; request validation; secure auth; CSRF where applicable; signed/authorized downloads; rate limiting; safe serialization; no debug mode in production. |

| MySQL | Least-privileged DB account; encrypted connections where supported; encrypted backups; transactional workflow writes; foreign keys and integrity constraints; protected audit tables. |

| Redis | Private network access; authentication/ACLs where supported; TLS where supported; no sensitive sealed-bid payloads in unprotected transient caches. |

| Object Storage | Private buckets; encryption at rest; short-lived authorized access; versioning/object lock where supported; malware scanning workflow; audit access. |

| Secrets | Keep credentials/keys outside source control; environment/secret manager; rotation procedure; separate credentials by environment. |





| Test ID | Acceptance Test | Expected Result |

| --- | --- | --- |

| SEC-01 | User without permission calls protected API directly | 403/denied; no state change |

| SEC-02 | Authorized user accesses out-of-scope office record | Denied; no data leakage |

| SEC-03 | Super Admin attempts award/NTP approval | Denied |

| SEC-04 | User attempts later workflow stage by direct HTTP call | Transition rejected |

| SEC-05 | Sealed bid read before authorized opening | Ciphertext/unreadable; plaintext amount remains NULL |

| SEC-06 | Super Admin attempts premature sealed-bid access | Denied/unreadable |

| SEC-07 | Non-quorum user attempts bid opening | Rejected |

| SEC-08 | Supplier accesses internal procurement route | Denied |

| SEC-09 | Supplier accesses another supplier's bid packet | Denied |

| SEC-10 | Approved document is edited | Original remains immutable; new version/supersede required |

| SEC-11 | Audit event is modified/deleted | Operation impossible to normal application user; integrity verification detects tampering |

| SEC-12 | Gate override without permission/reason | Rejected; no override |

| SEC-13 | Malicious/invalid file upload | Rejected/quarantined/scanned |

| SEC-14 | Audit export by auditor | Read-only complete trail; no mutation capability |

| SEC-15 | Backup restore rehearsal | System and required evidence restored within approved RTO/RPO |

| SEC-16 | Protest remains unresolved | Downstream procurement remains suspended |





| Security Requirement | Primary BPMS Component |

| --- | --- |

| Authentication/guards | Identity & Access Context |

| Permissions/office scope | Authorization service + policies |

| Module gates | Workflow/Gate Engine |

| Workflow integrity | Workflow Engine + transactional application services |

| Sealed bids | Bidding/Evaluation Context + encrypted bid vault |

| Document security | Document Context + private object storage |

| Auditability | Audit Context + hash chain |

| Notifications/security alerts | Notification service |

| Reporting/audit export | Reporting read models + authorized audit export |

| Reference/legal controls | Reference & Legal Policy Context |

| Operations | Infrastructure/DevSecOps + monitoring + backup/DR |


