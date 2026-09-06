BICOL REGIONAL HOSPITAL AND MEDICAL CENTER

PROCUREMENT MANAGEMENT SYSTEM (BPMS)

01 — BUSINESS REQUIREMENTS DOCUMENT

Requirements Baseline for System Design and Development

This document consolidates the business requirements already captured in the BPMS blueprint and SDLC material. Agency-specific process details, official forms, approval delegations, legal citations, thresholds, timelines, and exception rules remain subject to validation before implementation.

# Document Contents

1. Purpose and Document Objective

2. Business Context and Problem Statement

3. Business Objectives

4. Scope

5. Stakeholders and Business Actors

6. End-to-End Business Lifecycle

7. Major Business Capabilities

8. Business Requirements

9. Business Rules and Control Principles

10. Information and Traceability Requirements

11. Reporting and Management Requirements

12. Non-Functional Business Requirements

13. Assumptions, Constraints, and Items Requiring Validation

14. Out of Scope / Future Capabilities

15. Success Criteria

16. Requirements Traceability Baseline

# 1. Purpose and Document Objective

The Business Requirements Document (BRD) defines what BRHMC requires from its Procurement Management System. It establishes the business purpose, scope, stakeholders, lifecycle, major capabilities, business controls, information requirements, and success criteria that will guide the subsequent process, functional, architecture, database, UI/UX, security, testing, and development documents.

The BPMS is intended to digitize and connect the agency procurement lifecycle rather than provide a collection of disconnected CRUD screens. The requirements are organized around the real procurement process and its approvals, dependencies, documents, gates, decisions, and auditability.

# 2. Business Context and Problem Statement

BRHMC requires a controlled procurement platform that connects planning, budget allocation, procurement activity, supplier participation, bidding, contract-related activities, reporting, and audit. The system must preserve the relationship between upstream planning decisions and downstream procurement transactions.

The current blueprint identifies three defining business characteristics: the process is sequential and gated; auditability is a functional requirement; and legal/compliance-sensitive behavior should be configurable rather than hard-coded because applicable rules can change.

The business problem can therefore be summarized as:

Procurement information must move through defined stages instead of being independently encoded in unrelated records.

Downstream transactions must be traceable to approved upstream planning and funding information.

Approvals, decisions, document versions, and important changes must be recorded and auditable.

Required documents and controls must be enforced at the appropriate stage.

Management needs consolidated visibility through reports, dashboards, and compliance monitoring.

Supplier participation requires controlled registration, document validation, and bid submission handling.

# 3. Business Objectives

Digitize the procurement lifecycle from Budget Call through procurement, bidding, award, contract-related activity, reporting, and audit.

Create a single connected procurement record across planning, budget, procurement activity, supplier/bid participation, and contract execution.

Enforce sequential workflow gates so that records cannot bypass required business controls.

Provide reliable traceability from a Purchase Request back to the approved PPMP/project, division, budget allocation, and fund source.

Provide controlled project ranking and HoPE selection during planning.

Provide controlled supplier registration and validation before supplier participation where required.

Protect procurement records and submitted bids through versioning, access control, and immutability rules appropriate to the process.

Provide management, BAC Secretariat, audit, and compliance visibility through standardized reports and audit trails.

Allow legally sensitive rules such as thresholds, timelines, checklists, approval chains, and procurement modes to be maintained as configurable reference data where appropriate.

Provide a maintainable architecture that can evolve as procurement rules, agency procedures, and system requirements change.

# 4. Scope

## 4.1 In-Scope Business Lifecycle

The baseline system covers six operational phases:

## 4.2 Supporting Business Capabilities

Identity and access management

Role and permission management

Office/division scope

Workflow and approval engine

Document and version management

Numbering and reference data

Notification and deadline alerts

Audit trail

Reporting/read models

Configuration of compliance-sensitive rules

## 4.3 Technical Direction

The agreed implementation direction is Next.js + TypeScript for the frontend, Laravel 13 for the backend/application and domain implementation, MySQL for relational persistence, Redis for cache/queues, and S3-compatible/private object storage for procurement documents. The system will use a DDD-based modular monolith rather than beginning with microservices.

# 5. Stakeholders and Business Actors

The exact organization chart, roles, delegated authorities, office scope, and approval matrix must be confirmed with BRHMC.

# 6. End-to-End Business Lifecycle

The baseline lifecycle is:

Budget Call → Project Proposal → HGDG / Market Scoping / TOR / WFP → Indicative PPMP → BP202/WFP → Project Ranking → HoPE Selection → Indicative APP → DBM Submission → GAA/Fund Recording → Fund Allocation → Final PPMP/WFP → Final APP → PR → Market Study/TOR → CAF → Procurement Mode → Calendar → Bidding → Evaluation/Ranking → Post-Qualification → Award → Contract → NTP / End of Procurement Activity → Implementation / Monitoring → Reporting / Audit

Core data lineage requirement:

PR → PPMP Item → Project Proposal → Division → Budget Allocation → Fund/GAA → APP → Procurement Activity → Supplier/Bid → Award → Contract → NTP

# 7. Major Business Capabilities

# 8. Business Requirements

The following requirements form the initial business baseline. Detailed functional specifications will be produced in Document 03.

# 9. Business Rules and Control Principles

These are business control principles, not a substitute for the agency's final legal/operational rules.

A downstream transaction should reference the approved upstream record from which it derives.

State changes must follow an authorized transition; users must not freely edit status fields to bypass workflow.

Approved artifacts should not be overwritten. Corrections should create versions or superseding records with audit history.

Records should not be hard-deleted when retention or auditability requires historical preservation.

The system should recommend where useful, but authorized humans make procurement mode, eligibility, evaluation, award, disqualification, and other legally significant decisions.

Permissions should be evaluated by capability and organizational scope, not by hard-coded role-name checks.

Bid submissions should become immutable after the applicable deadline and remain protected until the authorized opening process.

Audit records should be append-only and protected from silent alteration.

Legal/compliance-sensitive rules should use effective-dated reference/configuration data where appropriate.

The system must preserve decision history for rankings, approvals, returns, rejections, evaluations, awards, and other material actions.

# 10. Information and Traceability Requirements

The system must preserve a reliable chain of evidence across the procurement lifecycle.

# 11. Reporting and Management Requirements

Reporting requirements will be finalized using actual BRHMC report samples and approved reporting formats.

Planning and project proposal status

Indicative and Final PPMP/APP summaries

Budget allocation and utilization visibility

Procurement activity status and cycle monitoring

Procurement calendar and deadline monitoring

Supplier registration and document validity

Bid participation and evaluation summaries

Ranking and post-qualification status

Award and contract status

Audit trail and change history

Compliance/red-flag monitoring

Management dashboards

Exportable reports and approved printable formats

# 12. Non-Functional Business Requirements

# 13. Assumptions, Constraints, and Items Requiring Validation

The following items must not be treated as final until confirmed with BRHMC and, where applicable, validated against current official issuances.

# 14. Out of Scope / Future Capabilities

The following may be implemented after the core lifecycle is validated and released, depending on BRHMC priorities:

Advanced AI-assisted procurement analytics or policy assistance

Expanded transparency/public portal capabilities

Framework agreement capabilities where applicable

Observer portal enhancements

Advanced supplier performance analytics

Risk and sustainability analytics

Expanded external integrations

Additional post-award and contract-management capabilities beyond the approved initial scope

A feature is not considered part of the committed MVP solely because it appears in a conceptual or future module. Release scope must be explicitly approved.

# 15. Success Criteria

Users can execute the approved end-to-end procurement lifecycle without relying on disconnected shadow records for core system-of-record information.

A Purchase Request can be traced to its approved planning line, project, division, budget allocation and fund source.

Required approvals, gates and documents are enforced at the correct stages.

Material decisions and changes can be reconstructed from the audit trail.

Supplier and bid information is protected according to the approved process.

Management can obtain current procurement, budget, planning and compliance information without manually rebuilding core reports.

The system can accommodate approved changes to configurable rules without unnecessary rewrites of unrelated business domains.

UAT users from Planning, Budget, Supplier, Procurement/BAC, Audit and Management can execute representative real-world scenarios successfully.

# 16. Requirements Traceability Baseline

Each business requirement will be traced through the subsequent project documents using a stable requirement ID.

Business Requirement → Use Case / Process → Functional Requirement → Domain / Aggregate → API → Database → UI → Test Case → UAT Result

# Document Status and Approval

This BRD is a requirements baseline for review. It should be approved or amended by the designated BRHMC product owner, business process owners, BAC Secretariat, Budget/Planning representatives, and other required stakeholders before the corresponding detailed requirements are treated as final.

Source basis: BRHMC Bicol Procurement Documentation / Procurement Blueprint and Procurement Management System Full SDLC materials provided for this project. This document intentionally preserves unresolved items as validation points rather than inventing agency-specific answers.



| Field | Value |

| --- | --- |

| Procuring Entity | Bicol Regional Hospital and Medical Center (BRHMC) |

| System | Procurement Management System (BPMS) |

| Primary Legal Spine | Republic Act No. 12009 (New Government Procurement Act), applicable IRR and current GPPB/DBM/COA issuances |

| Architecture Direction | Domain-Driven Design (DDD) + Modular Monolith |

| Frontend | Next.js + TypeScript |

| Backend | Laravel 13 |

| Database | MySQL |

| Cache / Queues | Redis |

| File Storage | S3-compatible/private object storage |

| Document Version | 1.0 |

| Date | 03 September 2026 |

| Status | Working Requirements Baseline — for BRHMC validation |





| Phase | Primary Business Scope | Primary Output / Result |

| --- | --- | --- |

| 1. Planning & Indicative APP | Budget Call, Project Proposal, HGDG, Market Scoping, TOR, WFP, Indicative PPMP, BP202/WFP consolidation, Project Ranking, HoPE Selection, Indicative APP | HoPE-approved indicative planning package and applicable DBM submission package |

| 2. Budget Allocation & Final APP | GAA/fund recording, fund distribution, division allocation, Final PPMP/WFP, Final APP | Funded and approved final procurement plan |

| 3. Procurement Activity | PR, Market Study, TOR, CAF, Procurement Mode, Calendar, Bidding/Evaluation, Ranking, Post-Qualification, Award, Contract/NTP or end of activity | Procurement activity through award and applicable completion/NTP stage |

| 4. Supplier Portal | Public opportunities, supplier registration, document validation, approval, participation, secure bid submission | Eligible supplier participation and bid intake |

| 5. Reports & Compliance | Reports, dashboards, monitoring, red flags, audit/export requirements | Management and compliance visibility |

| 6. Related / Supporting Modules | BAC administration, MYCA, contracts, framework agreements, transparency, shared engines | Supporting controls and post-award capabilities |





| Actor / Stakeholder | Primary Business Responsibility |

| --- | --- |

| HoPE | Management and approval decisions, project selection, APP approval, procurement decisions assigned by law/delegation, award/NTP approvals as applicable, compliance visibility |

| End-User / Implementing Unit | Needs identification, project proposal, planning documents, PPMP, PR, implementation and acceptance inputs |

| Division Head | Review and endorsement of division proposals, PPMP/WFP, funding allocation validation, implementation monitoring |

| Planning / Budget Unit | Budget Call, budget ceilings, planning consolidation, BP202/WFP, GAA/fund recording, allocation and utilization monitoring |

| Budget Officer | Funding availability validation, CAF processing/issuance, fund certification and balance monitoring |

| BAC Secretariat | PPMP/APP consolidation, BAC coordination, procurement calendar, posting, procurement records, bidding coordination, supplier/bid workflow |

| BAC | Procurement strategy/mode review, procurement proceedings, evaluation outputs, rankings, award recommendations and applicable declarations |

| BAC TWG / Technical Evaluation Team | Technical evaluation, detailed examination, technical/market analysis, post-qualification assistance |

| Procurement Unit / Secretariat Staff | Administrative processing, posting, communications, document control, calendar and procurement monitoring |

| Legal Office | Where applicable: legal review, contract review, protest/reconsideration support, legal risk and conflict-of-interest documentation |

| Accounting / Finance | Obligation/payment processing, contract/payment linkage, disbursement status, financial reports |

| Inspection / Property / End-User Acceptance | Inspection, delivery/implementation acceptance, deficiencies, warranty/retention monitoring where applicable |

| Supplier / Bidder | Registration, profile and document submission, opportunity participation, bid submission, post-qualification responses |

| Auditor / COA View | Read-only visibility into records, audit trail, documents, decisions and reports as authorized |

| System Administrator | System configuration, user administration, technical operations; must not bypass business audit controls |





| Capability | Business Requirement |

| --- | --- |

| Planning | Manage Budget Call, project proposals, HGDG, market scoping, TOR, WFP, PPMP, ranking, HoPE selection and Indicative APP. |

| Budget | Record GAA/funds, allocate funds to divisions, monitor balances, and produce Final PPMP/WFP/APP. |

| Procurement Activity | Create PRs from eligible approved planning lines and manage procurement preparation and mode selection. |

| Bidding & Evaluation | Manage procurement calendars, opportunities, secure bid intake/opening, evaluation, ranking, post-qualification and award. |

| Supplier | Register suppliers, validate documents and control supplier participation. |

| Contract | Manage award, contract, NTP, implementation milestones, inspection/acceptance and close-out capabilities as approved. |

| BAC Administration | Manage BAC committee, assignments, TWG and BAC activities/resolutions. |

| MYCA | Capture and manage MYCA-related information and use it as an applicable procurement gate. |

| Documents | Manage document identity, version, status, approvals, storage, retention and access control. |

| Workflow | Enforce controlled state transitions and approval routing. |

| Audit | Maintain append-only records of significant business actions and changes. |

| Notifications | Notify users about assignments, deadlines, returned records, approvals, expirations and other configured events. |

| Reporting | Provide consolidated operational, management, compliance and audit reporting. |





| ID | Area | Requirement |

| --- | --- | --- |

| BR-001 | Lifecycle Integration | The system shall connect the procurement lifecycle from planning through downstream procurement and contract-related activity. |

| BR-002 | Sequential Processing | The system shall prevent a business record from advancing when required upstream gates, approvals, documents, or conditions are not satisfied. |

| BR-003 | Project Proposal | Authorized project proponents shall be able to create and maintain project proposals containing required project information, objectives, estimated budget, division, target implementation, HGDG, market scoping, TOR, WFP and MYCA indicator where applicable. |

| BR-004 | Indicative PPMP | The system shall consolidate eligible project information into the applicable Indicative PPMP and preserve project-to-PPMP traceability. |

| BR-005 | Ranking | The system shall provide a controlled ranking interface, preserve ranking history, and allow authorized management users to review results. The ranking methodology must be confirmed by BRHMC. |

| BR-006 | HoPE Selection | The system shall allow the HoPE or authorized decision-maker to review ranked projects, record selections, and preserve selection history. |

| BR-007 | Budget Recording | Authorized users shall record GAA/fund information, fiscal year, fund classification, amount and supporting documents. |

| BR-008 | Fund Allocation | Authorized budget users shall allocate funds to divisions, view remaining balances, confirm allocations, and notify affected divisions. |

| BR-009 | Final PPMP/APP | The system shall support preparation and consolidation of Final PPMP/WFP and Final APP based on approved allocations. |

| BR-010 | PR Traceability | A Purchase Request shall be created against an eligible approved PPMP item and shall preserve traceability to the upstream project, division, allocation and fund. |

| BR-011 | Budget Validation | The system shall validate applicable budget availability before allowing a procurement transaction to proceed. |

| BR-012 | Market Study/TOR | Authorized users shall create or attach applicable Market Study and TOR information. |

| BR-013 | CAF | The Budget Officer shall be able to review required information and issue/print the CAF using the approved agency format. |

| BR-014 | Procurement Mode | The system shall record the applicable procurement mode through an authorized decision workflow and shall not treat the system recommendation as a substitute for the authorized human decision. |

| BR-015 | Procurement Calendar | The system shall manage procurement activities and their applicable dates, deadlines and responsible parties. |

| BR-016 | Bid Opportunity | The system shall support publication/management of public bid opportunities as approved by BRHMC and applicable external procedures. |

| BR-017 | Supplier Registration | Suppliers shall be able to register and submit required information and documents for validation. |

| BR-018 | Supplier Document Validity | The system shall track required supplier documents and prevent or flag participation when applicable requirements are missing or expired. |

| BR-019 | Secure Bid Submission | The system shall protect submitted bids from unauthorized access or alteration and enforce the applicable submission deadline. |

| BR-020 | Bid Opening | The system shall record the official bid opening event, preserve the submitted content, and expose bid information only according to the authorized opening process. |

| BR-021 | Evaluation | Authorized evaluators shall be able to record evaluation results and supporting evidence without silently altering supplier-submitted documents. |

| BR-022 | Ranking/Post-Qualification | The system shall support controlled ranking and post-qualification activities and preserve decision history. |

| BR-023 | Award | The system shall support award recommendation and approval workflows appropriate to the authorized process. |

| BR-024 | Contract/NTP | The system shall support contract-related records and NTP processing, including linkage to the procurement activity. |

| BR-025 | Documents | Procurement documents shall have identity, version, author/date, status, approval, classification, retention and access controls, with auditability. |

| BR-026 | Workflow | Important state changes shall occur through controlled workflow transitions rather than arbitrary status edits. |

| BR-027 | Audit | Important actions and changes shall generate an append-only audit record containing actor, action, entity, timestamp and applicable before/after information. |

| BR-028 | Notifications | The system shall provide configurable in-app and email notifications, with SMS where approved and supported. |

| BR-029 | Reporting | The system shall provide operational, management, compliance and audit reports based on approved report requirements and formats. |

| BR-030 | Configuration | Compliance-sensitive thresholds, timelines, checklists, modes, approval chains and other changeable rules shall be configurable where appropriate rather than embedded as unexplained literals. |

| BR-031 | Access Control | Users shall receive only the permissions and organizational scope necessary for their functions. |

| BR-032 | Segregation of Duties | The system shall prevent or flag prohibited combinations of actions and approvals according to the approved authority matrix. |

| BR-033 | No Silent External Claims | The system shall not represent an external action as completed unless the system actually performed or received a verifiable result for that action. |





| Traceability Area | Required Relationship |

| --- | --- |

| Planning | Project Proposal ↔ PPMP Item ↔ Indicative/Final APP |

| Budget | PPMP/APP ↔ Budget Allocation ↔ Fund/GAA |

| Procurement | PR ↔ Approved PPMP Item ↔ Project Proposal ↔ Division ↔ Budget/Fund |

| Bidding | Procurement Activity ↔ Bid Opportunity ↔ Supplier ↔ Bid Submission ↔ Evaluation ↔ Ranking |

| Award | Evaluation/Ranking ↔ Award Recommendation ↔ Award Decision |

| Contract | Award ↔ Contract ↔ NTP ↔ Implementation / Milestones |

| Documents | Business Record ↔ Document Artifact ↔ Version ↔ Approval ↔ Retention |

| Audit | Business Action ↔ Actor ↔ Timestamp ↔ Before/After Data ↔ Reason/Reference |





| Category | Business Requirement |

| --- | --- |

| Security | Access to procurement data and documents must be restricted according to role, permission, organizational scope and process stage. |

| Auditability | Material actions and decisions must be traceable and retained according to approved policy. |

| Integrity | Financial, procurement, evaluation and approval records must maintain transactional consistency and historical integrity. |

| Availability | The system must be available during the agency's operating and procurement periods according to the approved service target. |

| Performance | Common user operations and reports must perform within targets to be established during technical requirements analysis. |

| Scalability | The architecture must accommodate expected users, procurement volume and document growth without redesigning the business domains. |

| Usability | Users must be able to understand the current stage, required action, missing requirements and next valid action. |

| Accessibility | The system should meet the agency's approved accessibility requirements and applicable standards. |

| Maintainability | Changes to configurable procurement rules should be possible without unnecessary changes to unrelated domains. |

| Backup/Recovery | Procurement records and documents must be protected by approved backup and restoration procedures. |





| Item | Current Baseline | Validation Required |

| --- | --- | --- |

| Exact organizational structure | Divisions, units and offices participate in the workflow. | Confirm actual offices, scopes and reporting structure. |

| Approval hierarchy | Example approval paths are identified in the blueprint. | Confirm current delegation, signatories and electronic approval authority. |

| Ranking methodology | Controlled ranking portal is required. | Confirm criteria, scoring/ordering method, tie handling and HoPE override rules. |

| Official forms | System must generate/print applicable forms. | Collect current approved BRHMC templates and layouts. |

| Legal rules | RA 12009 and applicable issuances form the legal spine. | Verify every compliance-sensitive citation, threshold, timeline and checklist against current official sources. |

| External systems | DBM/PhilGEPS and other external procedures may be involved. | Confirm integrations, system-of-record boundaries and whether publication/submission is manual or API-based. |

| Supplier requirements | Supplier registration and document validation are in scope. | Confirm exact document list, validity periods, approval process and beneficial ownership requirements. |

| Notifications | In-app/email and possibly SMS are envisioned. | Confirm approved channels and message templates. |

| Historical data | Traceability and reporting are required. | Determine whether legacy procurement records must be migrated and to what depth. |

| Hosting | Agency-approved infrastructure is expected. | Confirm server/cloud/network/security architecture and operational ownership. |

| Retention | Long-term auditability is required. | Confirm official records-retention schedules and legal holds. |

| MVP boundary | The blueprint covers six phases and supporting modules. | Confirm which capabilities are mandatory for Version 1 and which are later releases. |





| Business Requirement | Primary Domain | Future Detailed Specification |

| --- | --- | --- |

| BR-003 Project Proposal | Planning | FRS / Planning workflow / Planning domain |

| BR-009 Final PPMP/APP | Budget | FRS / Budget workflow / Budget domain |

| BR-010 PR Traceability | Procurement | FRS / Procurement domain / DB schema |

| BR-019 Secure Bid Submission | Bidding + Supplier | Security spec / Bidding domain / API |

| BR-025 Document Management | Documents | Document spec / storage design |

| BR-026 Workflow | Workflow + Business Domains | Process & Workflow Specification |

| BR-027 Audit | Audit | Security/Audit Specification |

| BR-030 Configuration | Reference Data / Policy | Architecture + Functional Requirements |

| BR-031/032 Access & SoD | Identity & Access | Security Specification |

| BR-029 Reporting | Reporting | FRS / Reporting read models / QA |





| Role | Name | Signature / Approval | Date |

| --- | --- | --- | --- |

| Product Owner / HoPE Designate |  |  |  |

| Business Process Owner / BAC Secretariat |  |  |  |

| Planning / Budget Representative |  |  |  |

| Technical Lead / System Architect |  |  |  |

| QA / UAT Representative |  |  |  |


