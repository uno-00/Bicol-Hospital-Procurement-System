BICOL REGIONAL HOSPITAL AND MEDICAL CENTER

PROCUREMENT MANAGEMENT SYSTEM (BPMS)

04 — DOMAIN-DRIVEN DESIGN & SYSTEM ARCHITECTURE

Bounded Contexts, Domain Model, Application Architecture, Technology Stack, and Architectural Rules

This document converts the architecture direction and domain crosswalk in the supplied BPMS blueprint into a dedicated DDD and architecture baseline. It does not invent statutory rules. Legal-sensitive behavior remains configuration/reference data and must be validated against current official sources before production configuration.

# Document Contents

Architecture Purpose

Architectural Drivers

Architecture Principles

System Context and Surfaces

High-Level Architecture

Domain-Driven Design Strategy

Bounded Contexts

Context Map and Domain Dependencies

Core Domain Model

Aggregates and Aggregate Boundaries

Entities

Value Objects

Domain Services

Domain Events

Application Layer

Infrastructure Layer

Laravel Backend Structure

Next.js Frontend Structure

MySQL Persistence Strategy

Redis and Asynchronous Processing

Document/Object Storage

API Architecture

Authorization Architecture

Workflow and Gate Architecture

Audit Architecture

Reporting Architecture

Integration Boundaries

Deployment Architecture

Non-Functional Architecture Requirements

Architecture Decision Records

Implementation Rules

Architecture Validation Checklist

# 1. Architecture Purpose

The BPMS architecture must support a complex, sequential, audit-first procurement process rather than a collection of independent CRUD modules. The architecture therefore separates business domains, application orchestration, infrastructure concerns, and user interfaces while keeping the system deployable as one modular application.

The selected baseline is a Domain-Driven Design (DDD) modular monolith with a Next.js frontend, Laravel 13 backend, MySQL relational database, Redis for cache/queues, and private S3-compatible object storage. The modular monolith is the initial deployment model; bounded contexts establish boundaries without requiring microservices.

# 2. Architectural Drivers

Procurement data is highly relational and requires transactional consistency and traceability.

The lifecycle contains dependent planning, budget, procurement, bidding, supplier, award and contract records.

Workflow transitions must be controlled and auditable.

Legal-sensitive rules can change and therefore must not be scattered as hard-coded literals.

Different user populations require distinct access boundaries, including internal users and suppliers.

Sealed/restricted bid information requires stronger confidentiality controls than ordinary procurement records.

Historical records and approved artifacts must remain reconstructable.

Reports must consume authoritative transactional data without becoming the owner of business state.

The system must be maintainable by a development team without unnecessary distributed-system complexity.

# 3. Architecture Principles

# 4. System Context and Surfaces

The system has three conceptual surfaces identified in the blueprint:

The public and supplier surfaces must never become shortcuts into internal procurement endpoints. The Laravel backend is the authoritative enforcement point for all three surfaces.

# 5. High-Level Architecture

NEXT.JS / TYPESCRIPT
Internal Workspace | Supplier Portal | Public Portal
 ↓ REST API
LARAVEL 13 APPLICATION
Interface/API → Application → Domain Modules → Infrastructure
 ↓
MySQL | Redis | Private Object Storage
 ↓
External Systems / Services (only where verified integrations exist)

Logical backend layers:

# 6. Domain-Driven Design Strategy

DDD is used to make the procurement lifecycle understandable and maintainable. The system is organized around business capabilities and language rather than database tables alone.

Bounded Context: a boundary in which a model and vocabulary have a consistent meaning.

Aggregate: a transactional consistency boundary with one aggregate root.

Entity: an object whose identity persists over time.

Value Object: immutable descriptive data identified by value rather than identity.

Domain Service: business behavior that does not naturally belong to one entity/value object.

Application Service/Use Case: coordinates a business operation across domain objects and infrastructure.

Domain Event: records a business fact that occurred and can trigger downstream processing.

Repository: domain-facing abstraction for retrieving/persisting aggregate roots.

Read Model: optimized representation for queries/reporting without changing transactional ownership.

# 7. Bounded Contexts

The source blueprint's namespace crosswalk maps Planning, Budget, Procurement/NGPA, Supplier, Reporting, Contract, Inspection, Payment, Workflow, Transparency, Framework Agreement and AI concepts. This DDD baseline makes those boundaries explicit while retaining the ability to refine them during detailed design.

# 8. Context Map and Domain Dependencies

Identity & Access
 ↓ permissions/scope
Planning → Procurement Planning → Budget → Procurement Activity
 ↓
 MYCA / BAC / Supplier
 ↓
 Bidding & Evaluation
 ↓
 Contract

Documents / Workflow / Audit / Notifications support all domains
Reporting consumes read models from all operational domains
Transparency consumes explicitly publishable projections

Dependency rule: downstream contexts may depend on upstream facts, but should not directly mutate another context's aggregates.

# 9. Core Domain Model

The procurement lifecycle's central business model is:

Project Proposal → PPMP Item → APP → Fund Allocation → Purchase Request → Procurement Activity → Bid Opportunity → Supplier/Bid → Evaluation/Ranking → Award → Contract → NTP → Implementation

Key lineage:

PR → PPMP Item → Project Proposal → Division → Budget Allocation → Fund/GAA → APP → Procurement Activity → Supplier/Bid → Award → Contract → NTP

# 10. Aggregates and Aggregate Boundaries

Aggregate boundaries are deliberately not one-table-per-aggregate. Large collections such as all bids or all documents should not be loaded into a single aggregate transaction unless required by an invariant.

# 11. Entities

# 12. Value Objects

# 13. Domain Services

ProcurementModeRecommendationService — evaluates configured inputs and produces a recommendation; never approves the mode.

BudgetAvailabilityService — calculates/validates available funds using authoritative budget data.

RankingService — applies the configured ranking/evaluation methodology and returns deterministic results.

PostQualificationService — coordinates post-qualification checks without mutating supplier-submitted evidence.

GateEvaluationService — evaluates registered gates and returns block/warn/allow/override-required outcomes.

WorkflowTransitionService — validates and executes state transitions.

DocumentVersioningService — creates controlled versions/superseding relationships.

AuditChainService — creates protected audit entries and integrity links.

Deadline/SLA Service — calculates configured clocks using approved calendar/reference data.

ReportService — executes registered reports and persists ReportRun metadata.

# 14. Domain Events

Events communicate facts. They should not be used to hide synchronous invariants that must be completed before a transaction commits.

# 15. Application Layer

Application services represent user/business use cases and coordinate domain objects. Example commands:

OpenBudgetCall

SubmitProjectProposal

ReviewProjectProposal

CreateIndicativePPMP

RankProjects

RecordHoPESelection

ApproveIndicativeAPP

RecordFund

AllocateFund

ApproveFinalAPP

CreatePurchaseRequest

IssueCAF

DecideProcurementMode

CreateProcurementCalendar

PublishBidOpportunity

RegisterSupplier

ApproveSupplier

SubmitSealedBid

OpenBids

EvaluateBid

RecordRanking

CompletePostQualification

RecordProtest

ApproveAward

CreateContract

IssueNTP

RecordInspection

CloseContract

Application commands should validate authorization context, load the required aggregate(s), execute domain behavior, persist changes, publish required domain events, and return a stable result. They should not contain SQL-heavy business logic.

# 16. Infrastructure Layer

# 17. Laravel Backend Structure

Recommended Laravel structure: organize by bounded context, with consistent internal layers.

app/
 Domain/
 Planning/
 ProcurementPlanning/
 Budget/
 ProcurementActivity/
 BAC/
 MYCA/
 Supplier/
 Bidding/
 Contract/
 Documents/
 Workflow/
 Audit/
 Notification/
 Reporting/
 Application/
 Planning/
 Budget/
 Procurement/
 Supplier/
 Bidding/
 Contract/
 Infrastructure/
 Persistence/
 Storage/
 Messaging/
 Integrations/
 Http/
 Controllers/
 Requests/
 Resources/
 Policies/
 Providers/

Exact folder organization may be refined during implementation, but business domains must remain visibly separated. Do not create a giant app/Services directory containing unrelated procurement logic.

# 18. Next.js Frontend Structure

Next.js is the presentation/application client. It should consume Laravel APIs and should not duplicate authoritative domain rules.

src/
 app/ # routes/pages
 components/ # reusable UI
 features/ # feature-specific UI/application behavior
 lib/
 api/ # Laravel API clients
 auth/
 permissions/
 validation/
 types/ # API/domain-facing TypeScript types
 hooks/
 config/

UI may provide immediate validation and usability feedback.

Server-side Laravel validation and authorization remain authoritative.

Frontend should render valid actions returned by permissions/workflow state but must never be relied upon to enforce them.

Restricted procurement/bid data must not be prefetched into unauthorized browser contexts.

# 19. MySQL Persistence Strategy

MySQL is the authoritative relational store. The data model should use foreign keys, transactions, constraints and indexes to protect the highly connected procurement lifecycle.

Use InnoDB transactional tables.

Use foreign keys for important relational integrity.

Use explicit unique constraints for business numbers and other uniqueness requirements.

Use indexes based on workflow state, office scope, fiscal year, foreign keys and common report filters.

Use database transactions for material workflow transitions.

Avoid storing large document binaries directly in ordinary transactional tables when private object storage is available; store metadata and immutable object references.

Preserve version/history tables where approved artifacts or decisions can change through controlled supersession.

Avoid polymorphic relationships where a concrete relational design is clearer and safer for critical procurement lineage.

Do not use the database as a substitute for domain invariants; enforce critical rules in domain/application logic and database constraints together.

# 20. Redis and Asynchronous Processing

Queue email notifications and other non-critical asynchronous work.

Process report generation that is too expensive for synchronous HTTP requests.

Handle document processing/scanning hooks where supported.

Use cache for read-heavy reference data where safe.

Use distributed locks for narrowly defined concurrency problems where a database transaction alone is insufficient.

Never move a mandatory transactional invariant entirely into an asynchronous job if the user action must be atomic.

# 21. Document/Object Storage

Procurement documents should be stored in private S3-compatible/object storage. MySQL stores the document's business metadata, version, classification, ownership, retention information and object reference.

Private-by-default objects.

Short-lived authorized download URLs or backend-mediated downloads.

Document version receives an integrity hash.

Approved versions are immutable.

Supplier bid objects receive stronger access controls than ordinary documents.

Storage deletion must follow approved retention/legal policy, not ordinary CRUD behavior.

# 22. API Architecture

The API is a REST contract between Next.js and Laravel.

# 23. Authorization Architecture

The blueprint defines four authorization layers:

Authentication → Permission → Office Scope → Module Gate

Role names are not business authorization logic. Roles are collections of permissions and scope. A Super Administrator may configure the platform but must not automatically gain award, CAF, or NTP approval authority.

# 24. Workflow and Gate Architecture

Workflow should be a reusable platform capability while domain contexts retain ownership of domain-specific invariants.

Command → Authorization → Load Aggregate → Evaluate Gates → Domain Transition → Persist → Audit → Publish Events

The supplied blueprint specifically calls for one controlled transition operation inside one database transaction and one corresponding hash-chained audit entry for material state changes.

# 25. Audit Architecture

Audit events are append-only.

Each event identifies actor, action, entity, timestamp and applicable before/after information.

Audit records can be linked through an integrity/hash chain where configured.

Application endpoints do not expose ordinary update/delete operations for historical audit entries.

Audit exports are themselves auditable.

Audit visibility is permission- and scope-controlled.

Audit storage must be protected separately from ordinary user-editable business data.

# 26. Reporting Architecture

Reporting is a consumer of authoritative operational data. Reports should not directly mutate domain records.

Named reports are registered in a report registry.

ReportService executes the registered report/query.

ReportRun records who ran the report, when, and row count.

Complex reports may use optimized read models/materialized projections where justified.

Reports must enforce office/permission scope.

Exports to PDF/CSV/XLSX are generated from the authorized result set.

Red-flag reports read configured exception conditions and should not invent policy thresholds.

# 27. Integration Boundaries

The architecture deliberately separates external integration adapters from domain logic so integration availability does not change the meaning of the procurement domain model.

# 28. Deployment Architecture

Users / Browsers
 ↓ HTTPS
Web / Reverse Proxy
 ↓
Next.js Application Laravel 13 API / Workers
 ↓
 MySQL + Redis + Object Storage
 ↓
 Approved External Integrations

Production must use HTTPS/TLS and secure secrets management.

Laravel queue workers run separately from synchronous web requests.

Database backups must be automated and restoration rehearsed.

Object storage must have an approved backup/retention strategy.

Staging and production must be separated.

Production configuration must not use demo/test bypasses.

Monitoring and error logging must avoid exposing restricted bid/document contents.

# 29. Non-Functional Architecture Requirements

# 30. Architecture Decision Records

# 31. Implementation Rules

Do not create database tables first and infer the domain afterward.

Define the bounded context and aggregate boundary before implementing a feature.

A domain aggregate must enforce its own invariants.

Use application commands for material business actions.

Do not expose generic endpoints such as PATCH /records/{id} that allow arbitrary state/approval mutation.

Do not check authorization using strings such as if role == 'admin'; use permissions and policy context.

Do not put procurement rules in React components.

Do not put large procurement workflows directly in controllers.

Do not duplicate legal thresholds or day counts across controllers, models and frontend code.

Do not overwrite approved documents or evaluation decisions.

Do not hard-delete retained procurement/audit records.

Do not make the reporting layer a second source of transactional truth.

Do not expose sealed bids through normal list/detail APIs before the authorized opening event.

Do not allow Super Administrator status to bypass procurement approval authority.

Do not claim PhilGEPS publication, DBM submission or bank disbursement unless the integration/result exists.

Do not send sealed/restricted procurement content to an AI provider.

Every material workflow transition must have automated tests covering the happy path, an authorization bypass attempt, and at least one gate failure.

# 32. Architecture Validation Checklist

# Architecture Traceability

The architecture must remain traceable to the BRD, Process & Workflow Specification and Functional Requirements Specification.

BR-ID → Process Step → FR-ID → Bounded Context → Aggregate → Application Use Case → API → Database → UI → Test

# Items Requiring Technical / BRHMC Validation

Final BRHMC hosting/network architecture and whether cloud/object storage is permitted.

SSO/MFA/identity-provider requirements.

Exact agency organizational hierarchy and office-scope model.

Final approval/delegation matrix.

Exact integration requirements for PhilGEPS, DBM and finance/accounting systems.

Final document retention and records-management policy.

Expected concurrent users, annual procurement volume and document storage growth.

Required recovery point/recovery time targets.

Official security controls, penetration testing requirements and monitoring ownership.

Whether public transparency/OCDS and framework agreement modules are MVP or later release.

# Document Control

Source basis: BRHMC Bicol Procurement Documentation / Procurement Blueprint and Full SDLC materials. The supplied blueprint defines the audit-first workflow principles, technology direction, module dependency graph and namespace crosswalk used as the basis for this architecture document.



| Field | Value |

| --- | --- |

| Procuring Entity | Bicol Regional Hospital and Medical Center (BRHMC) |

| System | Procurement Management System (BPMS) |

| Architecture Style | Domain-Driven Design (DDD) + Modular Monolith |

| Frontend | Next.js + TypeScript |

| Backend | Laravel 13 |

| Database | MySQL |

| Cache / Queues | Redis |

| File Storage | S3-compatible/private object storage |

| API Style | REST API |

| Deployment Direction | Agency-approved infrastructure |

| Document Version | 1.0 |

| Date | 03 September 2026 |

| Status | Architecture Baseline — for technical and BRHMC validation |





| ID | Principle | Architectural Rule |

| --- | --- | --- |

| ARCH-001 | Domain ownership | Each bounded context owns its business rules and state; other contexts interact through explicit application/domain contracts. |

| ARCH-002 | Modular monolith | Deploy as one Laravel application initially, but preserve strong module boundaries so domains can evolve independently. |

| ARCH-003 | Workflow authority | Important state changes pass through a controlled workflow transition service; clients cannot assign arbitrary states. |

| ARCH-004 | Transactional transition | A material state transition, its domain changes, and required audit event execute atomically where the business transaction requires it. |

| ARCH-005 | Configuration over code | Thresholds, timelines, modes, checklists, approval chains and similar changeable policy data use effective-dated reference/configuration records where appropriate. |

| ARCH-006 | Permission over role names | Business authorization checks permissions and scope; domain logic must not depend on literal role names. |

| ARCH-007 | Immutable history | Never silently overwrite approved artifacts or historical decisions; use versions/superseding records. |

| ARCH-008 | No hard delete | Retained procurement/audit records are not hard-deleted through ordinary application paths. |

| ARCH-009 | Human decision authority | System recommendations do not replace authorized human decisions. |

| ARCH-010 | Audit-first | Material business actions create protected audit evidence. |

| ARCH-011 | Secure boundaries | Supplier, internal, restricted bidding, administration and audit access are separately controlled. |

| ARCH-012 | Truthful integrations | The application never claims an external action occurred unless an actual integration/result verifies it. |

| ARCH-013 | Read/write separation where useful | Complex reporting uses read models/query services rather than weakening transactional domain boundaries. |

| ARCH-014 | API as contract | Next.js communicates with Laravel through explicit API/application contracts; UI components do not own procurement business rules. |





| Surface | Purpose | Boundary |

| --- | --- | --- |

| Internal Workspace | Planning, budget, procurement, BAC, MYCA, contracts, reports, administration and audit functions. | Authenticated internal users; permission + office scope + module gate. |

| Supplier Portal | Supplier registration, document submission, opportunity participation and sealed bid submission. | Separate supplier authentication/security boundary. |

| Public Transparency Portal | Public opportunity/transparency information and optional OCDS-oriented outputs. | Disabled/off by default; exposes only explicitly publishable data. |





| Layer | Responsibility | Must Not Own |

| --- | --- | --- |

| Interface | HTTP controllers, request validation, API resources, authentication boundary. | Core procurement business rules. |

| Application | Use cases, orchestration, transactions, command/query handling, authorization context. | UI rendering or persistence details. |

| Domain | Entities, aggregates, value objects, domain services, policies, domain events and business invariants. | HTTP, framework-specific transport, direct UI concerns. |

| Infrastructure | Eloquent repositories/adapters, Redis, object storage, mail, external integrations, queues. | Business decisions. |





| Context | Primary Responsibility | Example Owned Concepts |

| --- | --- | --- |

| Identity & Access | Users, permissions, organizational scope and authentication boundaries. | User, Permission, OfficeScope, SupplierAccount boundary |

| Planning | Budget Call and project planning before funding. | BudgetCall, ProjectProposal, HGDG, MarketScoping, TOR, WFP, ProjectRanking, Selection |

| Procurement Planning | PPMP/APP planning artifacts and consolidation. | PPMP, PPMPItem, IndicativeAPP, FinalAPP, SupplementalAPP |

| Budget | GAA/fund records, allocations and availability. | Fund, Allocation, BudgetBalance, FundingValidation |

| Procurement Activity | PR and procurement lifecycle from funded planning to procurement closure. | PurchaseRequest, ProcurementActivity, CAF, ProcurementModeDecision, Calendar |

| BAC | BAC governance and committee/TWG assignments. | BACCommittee, Membership, TWGAssignment, BACActivity, Resolution |

| MYCA | Multi-Year Contract Authority records and applicability. | MYCARequest, MYCARecord, MYCAGate |

| Supplier | Supplier identity, registration, documents and eligibility. | Supplier, SupplierDocument, Eligibility, Suspension/Blacklist |

| Bidding & Evaluation | Bid opportunity, sealed submissions, opening, evaluation, ranking and post-qualification. | BidOpportunity, BidSubmission, BidOpening, Evaluation, Ranking, PostQualification |

| Contract | Award-linked contract and post-award lifecycle. | Award, Contract, NTP, Milestone, Variation, Inspection, Closeout |

| Documents | Controlled document artifact/version infrastructure. | DocumentArtifact, DocumentVersion, RetentionMetadata |

| Workflow & Policy | Generic workflow mechanics and effective-dated policy/reference data. | WorkflowInstance, Transition, Gate, ReferenceRule |

| Audit | Append-only audit evidence and integrity chain. | AuditEvent, AuditChain |

| Notification | Event-driven communication and delivery status. | Notification, DeliveryAttempt, Template |

| Reporting | Read models and registered reports. | ReportDefinition, ReportRun, ReadModels |

| Transparency | Optional public publication/transparency representations. | PublicationRecord, PublicSnapshot/OCDS representation |

| Framework Agreements | Optional framework agreement capability. | FrameworkAgreement, CallOff |





| Aggregate Root | Context | Consistency Boundary / Invariants |

| --- | --- | --- |

| BudgetCall | Planning | Call dates/configuration and open/closed lifecycle. |

| ProjectProposal | Planning | Proposal state, required planning information, source call, versions and approval state. |

| ProjectRanking | Planning | Ranking round, eligible project set, ordering and decision history. |

| SelectionDecision | Planning | Authorized HoPE selection and selected/non-selected outcome. |

| PPMP | Procurement Planning | Planning items, versions, approval and consolidation state. |

| APP | Procurement Planning | Indicative/final/supplemental plan version, inclusion and lock state. |

| Fund | Budget | Fund identity, source, amount and applicable allocation balance. |

| BudgetAllocation | Budget | Division allocation, amount, approval and balance. |

| PurchaseRequest | Procurement Activity | PR data, upstream linkage, amount, approval and gate state. |

| CAF | Budget/Procurement | CAF identity, linked PR, certified amount and issuance/lock state. |

| ProcurementActivity | Procurement Activity | Procurement state, mode decision, calendar and outcome. |

| BidOpportunity | Bidding | Opportunity publication, deadlines, bulletins and submission state. |

| BidSubmission | Bidding | Supplier bid package, immutable submission, timestamps and protected content. |

| BidOpening | Bidding | Official opening event, authorized opening conditions and revealed bid data. |

| Evaluation | Bidding | Evaluation results, evidence, versioning and evaluator decisions. |

| PostQualification | Bidding | Post-qualification findings and outcome. |

| Award | Bidding/Contract | Award decision, recommendation, approval and linked supplier/procurement. |

| Contract | Contract | Contract version, signature/approval, active state and linked award. |

| Supplier | Supplier | Supplier identity, registration, eligibility and account status. |

| DocumentArtifact | Documents | Document identity and lifecycle independent of file storage. |

| WorkflowInstance | Workflow | Current state, valid transitions, assignments and transition history. |

| AuditChain | Audit | Append-only audit entries and integrity relationships. |





| Entity | Identity | Examples of Mutable/Versioned Data |

| --- | --- | --- |

| ProjectProposal | proposal_id | title, objective, amount, division, implementation details, status/version |

| PPMPItem | ppmp_item_id | item description, category, quantity, amount, source proposal |

| PurchaseRequest | pr_id | request details, amount, status, approval history |

| ProcurementActivity | procurement_id | mode, calendar, stage, outcome |

| Supplier | supplier_id | legal name, registration data, eligibility state |

| BidSubmission | bid_id | submission metadata, encrypted/restricted artifact references, timestamp |

| Evaluation | evaluation_id | criteria results, findings, evaluator |

| Award | award_id | decision, supplier, recommendation, approval |

| Contract | contract_id | contract metadata, versions, status |

| WorkflowInstance | workflow_id | current state, assignment, transition history |

| DocumentArtifact | document_id | document type, classification, owner, retention |





| Value Object | Purpose |

| --- | --- |

| Money | Amount + currency; prevents ad hoc numeric handling across domains. |

| BusinessNumber | Validated human-readable identifier such as PR/APP/CAF number. |

| FiscalYear | Validated fiscal-year representation. |

| DateRange | Start/end date with domain validation. |

| Percentage | Validated percentage used in applicable calculations. |

| OfficeScope | Organization/unit scope attached to authorization context. |

| DocumentHash | Integrity identifier for an exact stored artifact/version. |

| Address | Structured supplier/organization address where applicable. |

| ContactInformation | Validated email/phone/contact representation. |

| LegalReference | Citation/source metadata for configurable policy rules. |

| WorkflowState | Typed state identifier within a specific workflow. |





| Event | Produced By | Potential Consumers |

| --- | --- | --- |

| ProjectProposalSubmitted | Planning | Planning reviewers, notifications, audit |

| ProjectProposalApproved | Planning | PPMP consolidation, notifications, audit |

| ProjectRankingCompleted | Planning | HoPE selection, reports, audit |

| ProjectSelectionRecorded | Planning | Indicative APP, reports |

| APPApproved | Procurement Planning | Budget/procurement eligibility, notifications |

| FundAllocated | Budget | Division notifications, final PPMP |

| FinalAPPApproved | Procurement Planning | PR eligibility |

| PurchaseRequestApproved | Procurement Activity | Procurement activity creation |

| CAFIssued | Budget | Procurement gate, audit, notification |

| ProcurementModeApproved | Procurement Activity | Calendar/bidding |

| BidOpportunityPublished | Bidding | Supplier/public portal |

| BidSubmissionReceived | Bidding | Audit, secure storage |

| BidOpeningCompleted | Bidding | Evaluation |

| EvaluationCompleted | Bidding | Ranking/post-qualification |

| PostQualificationFailed | Bidding | Next-ranked/alternative path |

| ProtestFiled | Bidding | Suspension workflow, notifications |

| AwardApproved | Bidding | Contract |

| ContractApproved | Contract | NTP |

| NTPIssued | Contract | Implementation, reporting |

| DocumentExpired | Documents | Supplier/procurement gate, notifications |





| Infrastructure Component | Responsibility |

| --- | --- |

| Eloquent Persistence | Map domain/application persistence needs to MySQL without exposing persistence details to the domain. |

| Redis Adapter | Cache, queues, locks and short-lived workflow/notification workloads. |

| Object Storage Adapter | Private procurement document storage and retrieval using an S3-compatible interface. |

| Mail Adapter | Email notifications through an approved mail service. |

| External Integration Adapters | PhilGEPS/DBM/other services only where actual supported integration is approved and implemented. |

| Clock/Calendar Adapter | Current time, working-day/holiday calendar and configured SLA calculations. |

| Numbering Adapter | Business numbering rules and sequence persistence. |





| API Concern | Rule |

| --- | --- |

| Versioning | Use an explicit API version boundary such as /api/v1 where appropriate. |

| Authentication | Internal and supplier authentication boundaries remain distinct. |

| Authorization | Every protected endpoint enforces permission and office/module scope server-side. |

| Validation | Form/request validation occurs at the API boundary; domain invariants are enforced in the domain. |

| State changes | Expose intent-based commands/actions rather than generic status update endpoints. |

| Idempotency | Use idempotency where repeated requests could create duplicate material actions. |

| Errors | Return stable machine-readable error codes plus safe human-readable messages. |

| Pagination | Paginate large collections and use stable ordering. |

| Files | Use controlled upload/download endpoints or signed storage access; never expose unrestricted object paths. |

| Audit | Material API actions trigger required audit events through application/domain mechanisms. |





| Layer | Question |

| --- | --- |

| Authentication | Who is this user/account? |

| Permission | Is this actor allowed to perform this capability? |

| Office Scope | Is the actor allowed to act on this record/office/division? |

| Module Gate | Is this module/capability currently enabled and applicable? |





| Component | Responsibility |

| --- | --- |

| WorkflowEngine | Validate legal/allowed transition from current state to requested state. |

| GateRegistry | Resolve configured gates applicable to the record/stage. |

| GateEvaluator | Return block/warn/allow/override-required result. |

| TransitionPolicy | Determine whether actor/context can request transition. |

| WorkflowInstance | Persist current state and workflow history. |

| OverrideRecord | Record authorized override, reason, authority and timestamp. |





| External System / Service | Architecture Position |

| --- | --- |

| PhilGEPS | Treat as external system of record where applicable. Record publication/reference/result only unless a verified integration is implemented. |

| DBM | Treat submission as an external process unless an approved integration exists. Never display 'submitted' as fact without evidence. |

| Email Provider | Infrastructure adapter; delivery result is recorded where supported. |

| SMS Provider | Optional infrastructure adapter subject to agency approval. |

| Identity Provider | Optional integration depending on BRHMC infrastructure/SSO decision. |

| Payment/Finance Systems | Track references/status if integrated; do not claim actual bank disbursement without verified integration. |





| Area | Architecture Requirement |

| --- | --- |

| Security | Defense-in-depth authorization, secure sessions, input validation, CSRF protection where applicable, restricted file access, dependency/security scanning. |

| Confidentiality | Sealed/restricted bids and sensitive documents must remain inaccessible until authorized process events. |

| Integrity | Database transactions, constraints, versioning and audit chain preserve business history. |

| Availability | Application, database, Redis and object storage require approved operational availability targets. |

| Performance | Common API operations should meet targets established in technical performance testing; reports may be asynchronous. |

| Scalability | Add application instances/workers and optimize read models without changing domain boundaries. |

| Maintainability | DDD boundaries, coding conventions, automated tests and documentation must remain current. |

| Observability | Application logs, queue status, database health, storage health and critical workflow failures are monitored. |

| Accessibility | Frontend follows approved accessibility standards and keyboard/error semantics. |

| Recovery | Backup and restore procedures must be tested before go-live. |





| ADR | Decision | Reason |

| --- | --- | --- |

| ADR-001 | Use modular monolith | Keeps deployment and operations manageable while preserving DDD boundaries. |

| ADR-002 | Use Laravel 13 backend | Provides a dedicated backend for workflow, authorization, transactions, queues and business rules. |

| ADR-003 | Use Next.js + TypeScript frontend | Provides a modern typed UI while keeping authoritative business logic in Laravel. |

| ADR-004 | Use MySQL | Core procurement data is relational/transactional, and MySQL is the selected agency-compatible database. |

| ADR-005 | Use Redis | Supports queues, caching and selected coordination needs without becoming a source of transactional truth. |

| ADR-006 | Use private object storage | Procurement documents are better handled as controlled objects with metadata/version records in MySQL. |

| ADR-007 | Use REST API | Creates a clear frontend/backend contract and keeps business rules centralized. |

| ADR-008 | Use effective-dated reference data | Legal-sensitive rules can change without scattering literals through code. |





| ID | Validation | Expected Result |

| --- | --- | --- |

| ARCH-V01 | Create a PR without an approved PPMP item. | Domain/application layer rejects request. |

| ARCH-V02 | Bypass frontend and call protected transition endpoint directly. | Laravel authorization/workflow layer rejects invalid action. |

| ARCH-V03 | Attempt to set approved state through mass-assignment/tampered request. | Protected state cannot be assigned directly. |

| ARCH-V04 | Attempt unauthorized sealed-bid retrieval before opening. | No bid content is returned. |

| ARCH-V05 | Change an approved document. | New version/superseding artifact is created; old version remains. |

| ARCH-V06 | Attempt to delete retained audit event. | Application rejects mutation. |

| ARCH-V07 | Trigger a material transition. | Business transaction and required audit event are atomic. |

| ARCH-V08 | Change an effective-dated policy rule. | Historical/in-flight records are not silently rewritten. |

| ARCH-V09 | Run a report as out-of-scope user. | Report excludes unauthorized data. |

| ARCH-V10 | Super Administrator attempts award/NTP/CAF approval without legitimate permission. | Action is rejected. |

| ARCH-V11 | External integration is unavailable. | System records truthful pending/failed state rather than false completion. |

| ARCH-V12 | Restore production backup in rehearsal environment. | Application and data can be restored according to approved recovery procedure. |





| Role | Name | Signature / Approval | Date |

| --- | --- | --- | --- |

| Product Owner / HoPE Designate |  |  |  |

| Technical Lead / System Architect |  |  |  |

| BAC Secretariat / Process Owner |  |  |  |

| Planning / Budget Representative |  |  |  |

| QA / UAT Representative |  |  |  |


