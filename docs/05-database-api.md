BICOL REGIONAL HOSPITAL AND MEDICAL CENTER

PROCUREMENT MANAGEMENT SYSTEM (BPMS)

05 — DATABASE & API SPECIFICATION

MySQL Data Model, Persistence Rules, REST API Contract, and Traceability

This document is derived from the supplied BPMS blueprint, the Functional Requirements Specification, and the DDD/System Architecture document. It defines a logical database/API baseline; exact legal fields, official forms, and agency-specific integration contracts remain subject to validation.

# Document Contents

Purpose and Database/API Principles

Logical Data Architecture

Core Relational Model

Identity and Organization Tables

Planning Tables

PPMP/APP Tables

Budget Tables

Procurement Activity Tables

BAC and MYCA Tables

Supplier Tables

Bidding and Evaluation Tables

Contract/Post-Award Tables

Document Tables

Workflow, Gate, Audit and Notification Tables

Reference and Legal Policy Tables

Reporting Tables

Key Relationships and Lineage

Database Constraints and Integrity Rules

Versioning and History Strategy

REST API Conventions

API Resource Groups

Command/Action Endpoints

Authorization and Scope Rules

File API Rules

Concurrency and Idempotency

Error Contract

API Security Rules

Migration and Laravel Persistence Rules

Database/API Acceptance Criteria

Items Requiring Validation

# 1. Purpose and Database/API Principles

The database is the authoritative transactional store for BPMS business data. The API is the controlled contract through which Next.js invokes Laravel application use cases. Database tables must follow the DDD model and procurement lineage rather than becoming the architecture.

Use MySQL/InnoDB for transactional procurement data.

Use foreign keys, unique constraints and transactions for integrity.

Use UUID/ULID-style internal identifiers consistently once selected; business numbers remain separate human-readable identifiers.

Do not expose database tables directly as generic CRUD APIs.

Material state changes use intent/action endpoints backed by application services.

Approved artifacts and material decisions are versioned/superseded rather than silently overwritten.

Retained procurement and audit records are not hard-deleted through ordinary APIs.

Documents live in private object storage; MySQL stores metadata and object references.

Legal-sensitive rules use effective-dated configuration/reference data.

Every material workflow transition produces required audit evidence.

# 2. Logical Data Architecture

Identity & Scope → Planning → PPMP/APP → Budget → PR → Procurement Activity → Bidding → Award → Contract → NTP → Implementation

Documents / Workflow / Audit / Notifications / Reference Data support the lifecycle

# 3. Core Relational Model

# 4. Identity and Organization Tables

# 5. Planning Tables

# 6. PPMP/APP Tables

A PR must resolve to an eligible approved PPMP item and retain its APP/planning lineage. The supplied blueprint explicitly requires PR creation from an approved PPMP item and inheritance of PPMP/APP information.

# 7. Budget Tables

Budget balances must be protected against race conditions. Final implementation should choose the authoritative balance strategy and transaction/locking approach before coding.

# 8. Procurement Activity Tables

# 9. BAC and MYCA Tables

# 10. Supplier Tables

General supplier registration must not be treated as automatic eligibility for every procurement. Procurement-specific eligibility remains a separate decision/gate.

# 11. Bidding and Evaluation Tables

For sealed bids, the blueprint requires the bid amount to remain genuinely NULL until opening, not merely hidden by RBAC. The database/API design must preserve this property.

# 12. Contract and Post-Award Tables

# 13. Document Tables

Never overwrite an approved document version.

Object keys must not be guessable public paths.

Download authorization is checked before retrieval.

Retention/deletion behavior follows approved records policy.

Bid artifacts receive stronger access controls than ordinary documents.

# 14. Workflow, Gate, Audit and Notification Tables

# 15. Reference and Legal Policy Tables

The supplied blueprint explicitly requires rules to carry legal source, section/reference, effective date, replacement/expiry date, applicability and active status. Historical records must continue to resolve against the rule version applicable at the time.

# 16. Reporting Tables

# 17. Key Relationships and Lineage

Canonical traceability chain: PR → PPMP Item → Project Proposal → Division → Budget Allocation → Fund/GAA → APP → Procurement Activity → Supplier/Bid → Award → Contract → NTP.

# 18. Database Constraints and Integrity Rules

Business numbers must be unique within their defined scope/year/type.

Foreign keys must protect required lineage.

Approved versions must be immutable through application write paths.

Required one-to-one/one-to-many cardinalities must be enforced where practical.

Amounts must use fixed-precision DECIMAL types, not floating-point types.

Dates/timestamps must use a consistent storage/timezone policy.

Enum-like business states should use controlled reference/configuration or validated domain values rather than scattered database literals.

Soft-delete/archive flags must not be used to pretend deletion satisfies retention rules.

Bid submission plain amount remains NULL until authorized opening; encrypted amount/object is protected before then.

Audit event rows are append-only.

Concurrent funding updates use transactions/locking to prevent oversubscription.

Unique/idempotency keys prevent duplicate material commands.

# 19. Versioning and History Strategy

# 20. REST API Conventions

# 21. API Resource Groups

# 22. Command / Action Endpoints

Material operations should express business intent. Example command endpoints:

These are contract examples, not a final exhaustive endpoint list. The implementation API document must map every FR-ID and use case to an endpoint and permission.

# 23. Authorization and Scope Rules

Every protected endpoint checks authentication, permission, office scope and module enablement.

GET endpoints must also enforce scope; UI filtering is not sufficient.

Action endpoints require the permission appropriate to the business decision.

Supplier endpoints can only resolve supplier-owned records unless explicitly public.

Audit endpoints are restricted to authorized audit/reporting users.

Super Administrator does not automatically gain procurement approval permissions.

Never accept user_id, approved_by, office_id, state, or similar protected fields as blindly trusted client assignments.

# 24. File API Rules

POST document upload creates a new document version rather than replacing an approved version.

Upload endpoint validates file type, size, malware/scanning result where available, metadata and ownership.

Downloads require authorization and should use short-lived signed URLs or backend-mediated streaming.

Bid files are never returned through generic document list endpoints before authorized opening.

Object storage keys are opaque and non-public.

Every sensitive download/access may be audited according to policy.

# 25. Concurrency and Idempotency

Use database transactions for approval, allocation, CAF issuance, bid opening and other material transitions.

Use row locking or an equivalent concurrency strategy when two users could consume the same fund balance.

Use unique idempotency keys for commands where network retries could duplicate an action.

Use optimistic version checks for records that may be edited concurrently.

Never resolve a conflict by silently overwriting another user's approved or newer version.

# 26. Error Contract

403 for authenticated but unauthorized action.

404 where the record is genuinely unavailable to the caller; avoid leaking existence of restricted records.

409 for concurrency/state conflict.

422 for business validation failure.

429 for rate limits.

5xx only for unexpected server/infrastructure failure.

# 27. API Security Rules

Use HTTPS/TLS in all non-local environments.

Use secure authentication/session/token handling appropriate to the selected Next.js/Laravel deployment.

Apply CSRF protection where cookie-based authentication is used.

Rate-limit authentication, supplier registration, bid submission and other abuse-sensitive endpoints.

Validate and authorize file access server-side.

Never expose secrets, private object keys, encrypted bid material or internal audit details to unauthorized clients.

Use request correlation IDs and structured logs without logging sensitive bid/document contents.

Run dependency and security scanning in CI.

# 28. Migration and Laravel Persistence Rules

Use additive Laravel migrations and preserve production history.

Define foreign keys and indexes explicitly.

Keep migrations reversible where safely possible, but do not write destructive rollback logic that can violate retention requirements.

Use Eloquent models/repositories in Infrastructure rather than making Domain entities depend on persistence details.

Use Laravel Form Requests for transport validation and domain/application validation for invariants.

Use policies/authorization services for permission and office scope.

Use queue jobs for notifications and non-critical asynchronous work.

Never use database seeders to inject fake production procurement decisions.

# 29. Database/API Acceptance Criteria

# 30. Items Requiring Validation

Final database naming conventions and internal ID strategy (UUID/ULID/integer).

Exact fields for official BRHMC forms and reports.

Exact legal policy parameters, thresholds, timelines and document requirements.

Final office/organizational hierarchy and data-scope rules.

Exact integration contracts for PhilGEPS, DBM, identity/SSO, finance/accounting and email/SMS.

Exact retention and archival rules.

Expected data volume and indexing/performance targets.

Final API authentication strategy.

Final bid-vault encryption/key-management design.

Whether reporting requires a dedicated read replica/warehouse.

Whether public transparency/OCDS and framework agreements are in Version 1.

# Traceability

FR-ID → Use Case → API Action/Resource → Aggregate → Table(s) → Permission → Audit Event → Test Case

This chain must be maintained during implementation so that no endpoint, table or UI feature exists without a defined business purpose and testable requirement.

# Document Control

Source basis: supplied BRHMC Procurement Documentation.pdf, RA12009 Procurement Management System Blueprint, and the project documents 01–04. This is a logical database/API baseline, not a final migration script or legally validated API contract.



| Field | Value |

| --- | --- |

| Procuring Entity | Bicol Regional Hospital and Medical Center (BRHMC) |

| Architecture | DDD + Modular Monolith |

| Frontend | Next.js + TypeScript |

| Backend | Laravel 13 |

| Database | MySQL |

| Cache / Queues | Redis |

| File Storage | S3-compatible/private object storage |

| API | REST |

| Version | 1.0 |

| Date | 03 September 2026 |

| Status | Database/API Baseline — for technical and BRHMC validation |





| Domain | Primary Tables / Aggregates |

| --- | --- |

| Identity | users, offices, permissions, roles, user_roles, role_permissions, user_office_scopes |

| Planning | budget_calls, project_proposals, proposal_documents, hgdg_records, market_scopings, wfps, project_rankings, ranking_entries, selection_decisions |

| Planning/APP | ppmp_versions, ppmp_items, app_versions, app_items, app_revisions |

| Budget | funds, fund_allocations, budget_balances, funding_validations |

| Procurement | purchase_requests, purchase_request_items, cafs, procurement_activities, procurement_mode_decisions, procurement_calendars, procurement_calendar_events, bid_bulletins |

| BAC/MYCA | bac_committees, bac_members, twg_assignments, bac_activities, bac_resolutions, myca_requests, myca_records |

| Supplier | suppliers, supplier_accounts, supplier_documents, supplier_eligibility, supplier_participations |

| Bidding | bid_opportunities, bid_submissions, bid_submission_documents, bid_openings, bid_opening_observers, evaluations, evaluation_entries, rankings, post_qualifications, protests |

| Award/Contract | awards, performance_securities, contracts, contract_versions, contract_signatures, notices_to_proceed, milestones, deliveries, inspections, acceptances, payments, contract_amendments, supplier_performance |

| Documents | document_artifacts, document_versions, document_access_events |

| Platform | workflow_instances, workflow_transitions, workflow_assignments, gates, gate_results, gate_overrides, notifications, notification_deliveries |

| Audit | audit_events, audit_chain |

| Policy | legal_policies, legal_policy_versions, legal_rules, procurement_mode_rules, document_requirement_rules, approval_rules, timeline_rules, form_versions |

| Reporting | report_definitions, report_runs, optional read models/projections |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| users | id, name, email, auth_status, created_at | Internal user identity. |

| roles | id, code, name, status | Named permission bundle; not business authorization itself. |

| permissions | id, code, name | Atomic capabilities. |

| role_permissions | role_id, permission_id | Role-to-permission mapping. |

| user_roles | user_id, role_id, effective_from, effective_to | Effective role assignment. |

| offices | id, parent_id, code, name, type, status | Organization hierarchy. |

| user_office_scopes | user_id, office_id, scope_type, effective dates | Office/division access boundary. |

| supplier_accounts | id, supplier_id, auth_status | Separate supplier portal identity boundary. |





| Table | Key Fields | Relationships / Notes |

| --- | --- | --- |

| budget_calls | id, fiscal_year_id, title, opens_at, closes_at, status, version | Planning call. |

| project_proposals | id, budget_call_id, office_id, business_number, title, amount, state, version | Core planning aggregate. |

| hgdg_records | id, proposal_id, version, status | Proposal-linked HGDG information. |

| market_scopings | id, proposal_id, version, status | Proposal-linked market scoping. |

| wfps | id, proposal_id, version, status | Work/Financial planning information. |

| project_rankings | id, budget_call_id, ranking_method_version, status | Ranking round. |

| ranking_entries | id, ranking_id, proposal_id, rank, score | Project position/history. |

| selection_decisions | id, proposal_id, ranking_id, decision, decided_by, decided_at, reason | HoPE selection/non-selection history. |





| Table | Key Fields | Relationships / Notes |

| --- | --- | --- |

| ppmp_versions | id, office_id, fiscal_year_id, version, status, approved_at | PPMP version. |

| ppmp_items | id, ppmp_version_id, proposal_id, description, amount, quantity, category | Core planning item; source traceability. |

| app_versions | id, fiscal_year_id, app_type, version, status, approved_at | Indicative/final/supplemental APP version. |

| app_items | id, app_version_id, ppmp_item_id, amount, inclusion_status | APP inclusion linked to PPMP item. |

| app_revisions | id, app_version_id, supersedes_id, reason, created_by | Controlled APP revision history. |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| funds | id, fiscal_year_id, source_code, source_name, amount, status | GAA/fund source. |

| fund_allocations | id, fund_id, office_id, allocated_amount, status, approved_at | Division allocation. |

| budget_balances | id, fund_id/allocation_id, available_amount, reserved_amount, updated_at | Current balance projection/read model or controlled balance record. |

| funding_validations | id, source_type, source_id, checked_amount, available_amount, result, checked_at | Evidence of budget checks. |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| purchase_requests | id, ppmp_item_id, office_id, business_number, amount, state, version | PR aggregate. |

| purchase_request_items | id, purchase_request_id, description, quantity, unit_cost, amount | PR line details. |

| cafs | id, purchase_request_id, business_number, certified_amount, status, issued_by, issued_at, locked_at | CAF; printable numbered record. |

| procurement_activities | id, purchase_request_id, procurement_number, mode_id, state, started_at, closed_at | Procurement lifecycle. |

| procurement_mode_decisions | id, procurement_activity_id, recommendation, selected_mode, decided_by, decided_at, reason, policy_version_id | Human-confirmed mode decision. |

| procurement_calendars | id, procurement_activity_id, version, status | Single per-procurement calendar view. |

| procurement_calendar_events | id, calendar_id, event_type, planned_at, actual_at, deadline_at, status | Planned/actual dates. |

| bid_bulletins | id, procurement_activity_id, bulletin_number, version, issued_at, material_flag, revised_deadline | Addenda/bulletins. |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| bac_committees | id, name, effective_from, effective_to, status | Committee configuration. |

| bac_members | id, committee_id, user_id, assignment_type, effective dates | Membership. |

| twg_assignments | id, procurement_activity_id, user_id, assignment_type | TWG/evaluator assignment. |

| bac_activities | id, procurement_activity_id, type, occurred_at, minutes_document_id | Proceedings. |

| bac_resolutions | id, procurement_activity_id, resolution_number, decision, approved_at, document_id | Resolution. |

| myca_requests | id, project/procurement reference, status, submitted_at | MYCA workflow. |

| myca_records | id, request_id, authority_reference, valid_from, valid_to, document_id, status | Recorded authority/evidence. |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| suppliers | id, legal_name, registration identifiers, status | Supplier master identity. |

| supplier_accounts | id, supplier_id, email, verified_at, auth_status | Supplier portal authentication. |

| supplier_documents | id, supplier_id, document_artifact_id, type, issued_at, expires_at, validation_status | Required/valid supplier documents. |

| supplier_eligibility | id, supplier_id, scope, status, effective_from, effective_to, reason | Eligibility/suspension status. |

| supplier_participations | id, supplier_id, bid_opportunity_id, status, joined_at | Procurement-specific participation. |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| bid_opportunities | id, procurement_activity_id, published_at, opens_at, closes_at, status | Public/internal opportunity. |

| bid_submissions | id, bid_opportunity_id, supplier_id, submitted_at, receipt_hash, encrypted_amount, plain_amount, state | Sealed bid aggregate. |

| bid_submission_documents | id, bid_submission_id, document_version_id, type | Bid artifacts. |

| bid_openings | id, bid_opportunity_id, opened_at, authorized_by, quorum_status, video_reference | Official opening event. |

| bid_opening_observers | id, bid_opening_id, observer_type, identity/reference | Observer sign-in. |

| evaluations | id, bid_submission_id, evaluator_group, state, version | Evaluation aggregate. |

| evaluation_entries | id, evaluation_id, criterion_id, result, score, finding | Detailed evaluation. |

| rankings | id, procurement_activity_id, method_version_id, status | Ranking round. |

| post_qualifications | id, ranking_id, supplier_id, status, result, completed_at | Post-qualification. |

| protests | id, procurement_activity_id, supplier_id, type, filed_at, status, resolved_at | Protest/MR and suspension state. |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| awards | id, procurement_activity_id, supplier_id, decision, approved_at, document_id | Award decision. |

| performance_securities | id, award_id, type, amount, submitted_at, validity dates, document_id | Performance security. |

| contracts | id, award_id, contract_number, status, signed_at | Contract aggregate. |

| contract_versions | id, contract_id, version, document_id, status | Immutable contract versions. |

| contract_signatures | id, contract_version_id, signer_role, signer_id, signed_at | Signature ladder. |

| notices_to_proceed | id, contract_id, notice_number, issued_at, status | NTP; implementation clock source. |

| milestones | id, contract_id, due_at, completed_at, status | Implementation milestones. |

| deliveries | id, contract_id, delivered_at, quantity/reference, status | Delivery tracking. |

| inspections | id, delivery_id/contract_id, inspected_at, result, document_id | Inspection. |

| acceptances | id, inspection_id, accepted_at, result, document_id | Acceptance. |

| payments | id, contract_id, reference, amount, status, recorded_at | Payment tracking; not proof of bank disbursement unless integrated. |

| contract_amendments | id, contract_id, version, reason, approved_at, document_id | Controlled variations. |

| supplier_performance | id, contract_id, supplier_id, rating, findings, recorded_at | Performance record. |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| document_artifacts | id, owner_type/id, document_type, classification, retention_category | Logical document. |

| document_versions | id, document_artifact_id, version, object_key, file_hash, size, mime_type, status, created_by | Exact stored version. |

| document_access_events | id, document_version_id, user/account, action, occurred_at | Sensitive access evidence where required. |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| workflow_instances | id, workflow_type, entity_type/id, current_state, version | Workflow state. |

| workflow_transitions | id, workflow_instance_id, from_state, to_state, actor_id, reason, occurred_at | Transition history. |

| workflow_assignments | id, workflow_instance_id, assignee_type/id, assigned_at, completed_at | Work assignment. |

| gates | id, code, stage, behavior, policy_version_id, active_from, active_to | Configured gate. |

| gate_results | id, gate_id, entity_type/id, result, evaluated_at, details | Gate evaluation evidence. |

| gate_overrides | id, gate_result_id, overridden_by, reason, approved_at | Authorized override. |

| audit_events | id, actor_id, action, entity_type/id, old_data, new_data, occurred_at, reason | Append-only audit event. |

| audit_chain | id, audit_event_id, previous_hash, event_hash | Integrity chain. |

| notifications | id, event_type, recipient_id, entity_type/id, status, created_at | Notification. |

| notification_deliveries | id, notification_id, channel, status, attempted_at, provider_reference | Delivery tracking. |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| legal_policies | id, code, title, status | Policy family. |

| legal_policy_versions | id, policy_id, legal_source, section_reference, effective_from, effective_to, status | Versioned source. |

| legal_rules | id, policy_version_id, parameter, value, applicability | Rule parameter. |

| procurement_mode_rules | id, policy_version_id, procurement_type, mode, conditions | Mode determination configuration. |

| document_requirement_rules | id, policy_version_id, stage, document_type, requirement | Document gates. |

| approval_rules | id, policy_version_id, stage, permission, sequence | Approval configuration. |

| timeline_rules | id, policy_version_id, stage, clock_type, duration/configuration | Deadline/SLA configuration. |

| form_versions | id, form_code, version, effective_from, template_reference, status | Official form layout/version. |





| Table | Key Fields | Purpose |

| --- | --- | --- |

| report_definitions | id, code, name, query_handler, permissions | Registered report. |

| report_runs | id, report_id, user_id, filters, started_at, completed_at, row_count, status | Execution evidence. |

| read_model/projection tables | domain-specific | Optional optimized read models for dashboards/reporting; never second transactional source of truth. |





| Lineage | Required Relationship |

| --- | --- |

| Planning | budget_call → project_proposal → planning documents |

| PPMP | project_proposal → ppmp_item → ppmp_version |

| APP | ppmp_item → app_item → app_version |

| Budget | fund → fund_allocation → office/division |

| Procurement | app/ppmp eligibility → purchase_request → procurement_activity |

| Funding | purchase_request/procurement_activity → CAF → fund/allocation validation |

| Bidding | procurement_activity → bid_opportunity → bid_submission → evaluation → ranking → post_qualification |

| Award | ranking/post-qualification → award → performance_security → contract → NTP |

| Supplier | supplier → supplier_documents/eligibility → supplier_participation → bid_submission |

| Audit | material action → audit_event → audit_chain |

| Documents | business record → document_artifact → document_version → private object storage |





| Object | Strategy |

| --- | --- |

| Proposal/PPMP/APP | Versioned records; approved version remains immutable. |

| PR | Controlled revision/state history; material corrections audited. |

| CAF | Numbered issuance with locked amount after issuance. |

| Procurement Calendar | Versioned calendar; material bulletin changes produce a new controlled version. |

| Bid | Immutable after deadline; no replacement through normal APIs. |

| Evaluation | Versioned/corrected through audited changes; previous result remains reconstructable. |

| Contract | Contract versions and amendment records. |

| Documents | Document artifact + document version; approved versions immutable. |

| Legal Rules | Effective-dated policy versions; historical records retain applicable version. |





| Concern | Standard |

| --- | --- |

| Base path | /api/v1 |

| Resource naming | Plural nouns for read resources; explicit action endpoints for commands. |

| Authentication | Separate internal and supplier authentication boundaries. |

| Responses | JSON with stable resource representation and metadata. |

| Pagination | Cursor or page-based pagination for large collections; standardize one approach. |

| Filtering | Whitelisted filters only; never accept arbitrary SQL/query expressions. |

| Sorting | Whitelisted sortable fields. |

| Dates | ISO 8601 in API payloads; server remains authoritative for timestamps. |

| Amounts | Serialize monetary values consistently and preserve decimal precision. |

| Concurrency | Use version/ETag/idempotency mechanisms where needed. |

| Errors | Stable error code, message, field errors, and correlation/request ID. |





| Group | Example Read Resources |

| --- | --- |

| Identity | /users, /offices, /permissions |

| Planning | /budget-calls, /project-proposals, /project-rankings |

| Planning/APP | /ppmp, /ppmp-items, /apps, /app-items |

| Budget | /funds, /allocations, /funding-validations |

| Procurement | /purchase-requests, /cafs, /procurements, /procurement-calendars, /bid-bulletins |

| BAC | /bac-committees, /bac-members, /twg-assignments, /bac-activities, /bac-resolutions |

| MYCA | /myca-requests, /myca-records |

| Supplier | /suppliers, /supplier-documents, /supplier-participations |

| Bidding | /opportunities, /bids, /bid-openings, /evaluations, /rankings, /post-qualifications, /protests |

| Contract | /awards, /contracts, /ntps, /milestones, /inspections, /acceptances, /payments |

| Documents | /documents, /document-versions |

| Workflow | /workflow-instances, /workflow-transitions, /gates |

| Audit | /audit-events, /audit-exports |

| Reports | /reports, /report-runs |





| Action | Example Endpoint |

| --- | --- |

| Submit proposal | POST /api/v1/project-proposals/{id}/submit |

| Approve proposal | POST /api/v1/project-proposals/{id}/approve |

| Return proposal | POST /api/v1/project-proposals/{id}/return |

| Rank projects | POST /api/v1/project-rankings/{id}/complete |

| Record HoPE selection | POST /api/v1/project-proposals/{id}/selection |

| Approve APP | POST /api/v1/apps/{id}/approve |

| Allocate fund | POST /api/v1/fund-allocations/{id}/confirm |

| Create PR | POST /api/v1/purchase-requests |

| Submit PR | POST /api/v1/purchase-requests/{id}/submit |

| Issue CAF | POST /api/v1/cafs/{id}/issue |

| Decide mode | POST /api/v1/procurements/{id}/mode-decision |

| Publish opportunity | POST /api/v1/opportunities/{id}/publish |

| Submit bid | POST /api/v1/opportunities/{id}/bids |

| Open bids | POST /api/v1/bid-openings/{id}/open |

| Complete evaluation | POST /api/v1/evaluations/{id}/complete |

| Complete post-qualification | POST /api/v1/post-qualifications/{id}/complete |

| File protest | POST /api/v1/procurements/{id}/protests |

| Approve award | POST /api/v1/awards/{id}/approve |

| Approve contract | POST /api/v1/contracts/{id}/approve |

| Issue NTP | POST /api/v1/contracts/{id}/issue-ntp |

| Supersede document | POST /api/v1/documents/{id}/supersede |

| Override gate | POST /api/v1/gate-results/{id}/override |





| Field | Meaning |

| --- | --- |

| code | Stable machine-readable error identifier, e.g. PR_PPMP_NOT_ELIGIBLE. |

| message | Safe human-readable explanation. |

| details | Optional structured explanation. |

| field_errors | Validation errors keyed to input fields. |

| transition | Optional attempted transition/action. |

| gate_results | Optional safe list of failed/warning gates. |

| request_id | Correlation ID for support/audit. |





| ID | Scenario | Expected Result |

| --- | --- | --- |

| DB-API-001 | Create PR against unapproved PPMP item. | Transaction is rejected; no invalid PR lineage is persisted. |

| DB-API-002 | Two users allocate the same remaining balance concurrently. | Database/application concurrency control prevents oversubscription. |

| DB-API-003 | Client sends approved_by/state in create request. | Protected fields are ignored/rejected; server determines state/approval. |

| DB-API-004 | Bid amount is queried before opening. | plain_amount remains NULL and protected bid content is inaccessible. |

| DB-API-005 | Bid submitted after deadline. | API rejects submission; original deadline/submission records remain immutable. |

| DB-API-006 | Approved document is uploaded again as correction. | New document version is created; previous version remains. |

| DB-API-007 | Unauthorized office requests another division's PR. | API denies access. |

| DB-API-008 | Super Admin attempts award/NTP approval without permission. | API denies action. |

| DB-API-009 | Workflow transition succeeds. | State, business changes and required audit evidence are committed consistently. |

| DB-API-010 | Same command is retried with same idempotency key. | No duplicate material action is created. |

| DB-API-011 | Report query requests unauthorized records. | Scope filter is enforced server-side. |

| DB-API-012 | External submission fails. | System records truthful pending/failed state; no false completion status. |





| Role | Name | Signature / Approval | Date |

| --- | --- | --- | --- |

| Technical Lead / System Architect |  |  |  |

| Backend Lead |  |  |  |

| Frontend Lead |  |  |  |

| Database Lead |  |  |  |

| QA / UAT Representative |  |  |  |

| BRHMC Process Owner |  |  |  |


