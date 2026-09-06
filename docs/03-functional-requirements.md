BICOL REGIONAL HOSPITAL AND MEDICAL CENTER

PROCUREMENT MANAGEMENT SYSTEM (BPMS)

03 — FUNCTIONAL REQUIREMENTS SPECIFICATION

System Functions, Inputs, Validations, Permissions, Outputs, and Acceptance Requirements

This FRS is derived from the supplied BRHMC Procurement Blueprint and Full SDLC material. It describes system behavior without inventing unverified statutory thresholds, deadlines, checklists, or agency-specific approval rules.

# Document Contents

Purpose and Requirements Model

Functional Requirement Conventions

Platform and Cross-Cutting Functions

FRS-PLN — Planning and Indicative APP

FRS-BUD — Budget Allocation and Final APP

FRS-PRC — Procurement Activity

FRS-SUP — Supplier Portal

FRS-BID — Bidding and Evaluation

FRS-CON — Contract and Post-Award

FRS-BAC — BAC Administration

FRS-MYCA — MYCA

FRS-DOC — Document Management

FRS-WFL — Workflow

FRS-AUD — Audit

FRS-NOT — Notifications

FRS-RPT — Reports and Monitoring

Security and Permission Functional Requirements

Common Validation and Error Handling

Functional Acceptance Criteria

Requirements Requiring BRHMC Confirmation

# 1. Purpose and Requirements Model

This document converts the approved business-process baseline into detailed functional requirements. Each requirement describes what the system must do. Architecture, database structures, API contracts, and screen designs will be specified in later documents.

The system is a sequential, gated procurement platform. The supplied blueprint explicitly requires that a Purchase Request come from an approved PPMP/APP line and pass applicable MYCA and CAF gates before opening the procurement record. It also requires immutable logging, document versioning, no silent overwrite, no hard deletion, and configurable legal-sensitive rules.

# 2. Functional Requirement Conventions

Requirement IDs are intentionally domain-prefixed so later API, database, UI, and test specifications can reference them directly.

# 3. Platform and Cross-Cutting Functions

# 4. FRS-PLN — Planning and Indicative APP

Planning functions manage Budget Call through project proposal, planning documents, Indicative PPMP, ranking, HoPE selection, and Indicative APP.

## Domain-specific functional rules

Project proposals must maintain a link to the originating Budget Call.

Ranking history must preserve who ranked, when, and the resulting order/decision.

HoPE selection must preserve selected and non-selected projects.

Indicative APP must be generated from approved planning records, not free-form entries.

Exact ranking criteria and official output formats remain BRHMC validation items.

# 5. FRS-BUD — Budget Allocation and Final APP

Budget functions record GAA/funds, allocate funds to divisions, notify affected users, support Final PPMP/WFP preparation, and produce the Final APP.

## Domain-specific functional rules

Budget allocations must preserve remaining balance visibility.

Final planning records must be linked to the applicable allocation.

Final APP locking must preserve the approved version.

Supplemental APP rules must not be invented; configure only after BRHMC/legal validation.

# 6. FRS-PRC — Procurement Activity

Procurement functions convert an approved planning line into a controlled procurement activity and prepare it for bidding, award, contract and NTP.

## Domain-specific functional rules

PR must maintain end-to-end traceability to the approved PPMP and fund source.

MYCA and CAF are explicit gates where applicable.

Mode recommendation is advisory; the authorized human decision must be recorded.

Calendar deadlines must be configurable and auditable.

Bid bulletins must preserve version history and applicable deadline changes.

# 7. FRS-SUP — Supplier Portal

Supplier functions provide public opportunity access, supplier registration, document submission/validation, approval, participation, and controlled bid submission.

## Domain-specific functional rules

Supplier accounts use a separate portal/security boundary from internal users.

Supplier-submitted bid files must not be silently replaced or deleted.

Blacklist/suspension handling must apply wherever the configured eligibility gate checks it.

Exact supplier document requirements must be confirmed before production configuration.

# 8. FRS-BID — Bidding and Evaluation

Bidding functions manage pre-bid activity, bulletins, sealed submissions, bid opening, evaluation, ranking, post-qualification, protest suspension, and award recommendation.

## Domain-specific functional rules

Bid opening must be a distinct auditable event.

Sealed bid contents must remain unreadable/restricted until the authorized opening process.

Post-qualification failure must not silently jump to award; the applicable next-ranked path must be explicit.

Protest/MR can suspend downstream actions where configured.

Evaluation methods and legal decision rules must be validated before configuration.

# 9. FRS-CON — Contract and Post-Award

Contract functions continue the procurement lifecycle after award through contract, NTP, implementation milestones, inspection/acceptance, variations, payment tracking and close-out where approved.

## Domain-specific functional rules

NTP starts the applicable contract/implementation clock when the approved process defines it.

Payment tracking is not a claim that money was actually disbursed unless a verified integration exists.

Contract changes use versioning and preserve previous approved versions.

# 10. FRS-BAC — BAC Administration

BAC Administration provides committee membership, assignments, TWG participation, activities and resolutions used by procurement workflows.

# 11. FRS-MYCA — MYCA

MYCA functions manage applicable Multi-Year Contract Authority records and expose the status needed by procurement gates.

# 12. FRS-DOC — Document Management

Document management provides infrastructure for controlled procurement artifacts without owning the business meaning of each document.

# 13. FRS-WFL — Workflow

Workflow provides controlled state transitions shared by business domains. Business domains remain responsible for whether a transition is valid.

# 14. FRS-AUD — Audit

Audit provides append-only evidence of material system and business actions.

# 15. FRS-NOT — Notifications

Notifications inform users of assignments, approvals, returns, deadlines, expirations and other configured events.

# 16. FRS-RPT — Reports and Monitoring

Reporting provides agency/office-scoped operational, management, compliance and audit visibility. Reports must use approved filters and formats.

## Domain-specific functional rules

Report definitions are named query/report classes rather than arbitrary client-side query DSLs.

Every report must respect office and permission scope.

Exact official report layouts remain subject to BRHMC validation.

# 17. Security and Permission Functional Requirements

# 18. Common Validation and Error Handling

Every failed business transition must return a clear reason that identifies the missing condition or required action without exposing restricted data.

Validation must run on the server even when the frontend has already validated the form.

A failed gate must not partially update the business record.

State transition, business changes, and corresponding audit event should execute atomically where the domain requires a single transaction.

Concurrency conflicts must not silently overwrite another user's changes.

File upload failures must not create a document record pointing to a missing/invalid file.

External integration failures must leave the business record in a truthful state such as Pending/Failed rather than claiming completion.

Errors must preserve sufficient audit information for material security/business events while avoiding unnecessary sensitive data exposure.

# 19. Functional Acceptance Criteria

# 20. Requirements Requiring BRHMC Confirmation

Exact field lists and required/optional status for every form.

Exact approval/delegation matrix and electronic signature requirements.

Exact project ranking criteria, scoring, tie handling and override rules.

Official PPMP, APP, BP202, WFP, CAF, bid, award, contract and NTP layouts.

Exact legal thresholds, day-count rules, procurement-mode conditions and SLA clocks.

Exact MYCA applicability, data requirements and external evidence.

Exact supplier document list, validity rules, blacklist/suspension process and beneficial ownership requirements.

Exact bidding/evaluation method variants and criteria.

Exact protest/MR process and suspension rules.

Whether PhilGEPS publication/submission is integrated or merely recorded as an external action.

Whether DBM submission is integrated or represented as a submission record only.

Contract, inspection, payment tracking and close-out depth required for Version 1.

Required report layouts and export formats.

Historical data migration requirements.

Retention, privacy, security, MFA and operational requirements.

# Functional Requirements Traceability

Each FR-ID must be carried into the later Process/Workflow, DDD, API, Database, UI/UX, Security, QA and UAT documents. A function is not considered implemented merely because a screen exists; the required validation, authorization, workflow, audit and acceptance behavior must also be implemented.

BRD Requirement → Process Step → FR-ID → Domain Aggregate → API → Database → UI → Test Case → UAT Result

# Document Control

Source basis: BRHMC Bicol Procurement Documentation / Procurement Blueprint and Procurement Management System Full SDLC materials. The supplied source identifies module goals, process flows, rules, data objects, screens, acceptance criteria, SDLC controls and known gaps. This FRS preserves those requirements while separating functional behavior from architecture and implementation detail.



| Field | Value |

| --- | --- |

| Procuring Entity | Bicol Regional Hospital and Medical Center (BRHMC) |

| System | Procurement Management System (BPMS) |

| Legal Spine | RA 12009, applicable IRR, and current official GPPB/DBM/COA issuances |

| Architecture | DDD + Modular Monolith |

| Frontend | Next.js + TypeScript |

| Backend | Laravel 13 |

| Database | MySQL |

| Supporting Infrastructure | Redis; S3-compatible/private object storage |

| Document Version | 1.0 |

| Date | 03 September 2026 |

| Status | Working Functional Baseline — for BRHMC validation |





| Field | Meaning |

| --- | --- |

| FR-ID | Stable identifier used for traceability. |

| Actor | User/system role that initiates or performs the function. |

| Precondition | Required condition before the function can execute. |

| Function | Required system behavior. |

| Validation / Rule | Conditions the system must check. |

| Output | Record, state, document, notification, or other result. |

| Acceptance | Observable result used for testing/UAT. |





| ID | Area | Actor | Precondition | Function | Validation / Rule | Output | Acceptance |

| --- | --- | --- | --- | --- | --- | --- | --- |

| FR-PLT-001 | Authentication | User | Valid account and authentication factors | Authenticate user and establish authorized session. | Invalid credentials/factor must not establish a session. | Authenticated session | Unauthorized user cannot access protected workspace. |

| FR-PLT-002 | Authorization | System | Authenticated user | Evaluate permission, office scope, and module gate before protected action. | Permission must be checked server-side on every protected write/action. | Allow/deny decision | HTTP/API bypass cannot execute unauthorized action. |

| FR-PLT-003 | Organization Scope | System | User has office/division assignment | Restrict records and actions according to configured organizational scope. | Scope rules must be enforced by backend policies, not UI filtering alone. | Scoped result/action | User cannot access out-of-scope records through direct API request. |

| FR-PLT-004 | Module Enablement | System | Module configured enabled/disabled | Prevent access to disabled modules. | Disabled module returns controlled authorization response. | Access denied | Disabled module cannot be reached by direct URL/API. |

| FR-PLT-005 | Numbering | System | Record creation authorized | Generate unique business identifier using configured numbering rules. | Number must be unique and auditable. | Record number | Concurrent creation cannot generate duplicate number. |

| FR-PLT-006 | Reference Data | Authorized Administrator | Reference category exists | Maintain effective-dated configurable values used by workflows and legal-sensitive rules. | Changes require authorization and audit; in-flight records must not be silently mutated. | Reference version | New effective rule does not rewrite historical records. |

| FR-PLT-007 | Search | Authorized User | Accessible records | Search/filter records according to scope. | Search must not reveal inaccessible records. | Filtered result set | Out-of-scope record is not returned. |

| FR-PLT-008 | Record History | Authorized User | Record exists | Display state, action, version, and decision history according to access rights. | History must be read from authoritative audit/version data. | History view | User can reconstruct material lifecycle events. |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-PLN-001 | Open Budget Call | Planning/Budget | Authorized user and configured fiscal/call data | Create/open a Budget Call with applicable dates, instructions and eligibility configuration. | Call must be configured before proposals are accepted. | Budget Call |

| FR-PLN-002 | Create Project Proposal | End User / Proponent | Open applicable Budget Call | Create proposal with project information, objective, estimated budget, division, target implementation and applicable planning data. | Required fields and applicable document requirements must be satisfied. | Proposal in Draft |

| FR-PLN-003 | Maintain HGDG | End User / Authorized Staff | Proposal exists | Capture or attach HGDG/GAD information as applicable. | Required fields/documents depend on configured process. | HGDG record/version |

| FR-PLN-004 | Maintain Market Scoping | End User / Authorized Staff | Proposal exists | Capture market scoping information and supporting evidence. | Required structure must follow approved agency process. | Market Scoping |

| FR-PLN-005 | Maintain TOR | End User / Technical Staff | Proposal exists | Create or attach applicable TOR/specifications. | Approved versions are not silently overwritten. | TOR artifact/version |

| FR-PLN-006 | Maintain WFP | End User / Planning | Proposal exists | Capture WFP information and supporting documents. | Validate required planning information. | WFP |

| FR-PLN-007 | Submit Proposal | End User / Proponent | Draft complete | Submit proposal into configured review workflow. | Required information/documents and open call conditions must pass. | Submitted Proposal |

| FR-PLN-008 | Review/Return Proposal | Reviewer | Submitted proposal in scope | Review, approve, return or reject with decision history. | Only authorized reviewer can decide; return/reject reason required where configured. | Decision + new state |

| FR-PLN-009 | Consolidate Indicative PPMP | Planning/Budget | Eligible approved proposals | Group and consolidate eligible proposals into Indicative PPMP. | Only eligible records included; source traceability preserved. | Indicative PPMP |

| FR-PLN-010 | Consolidate BP202/WFP | Planning/Budget | Planning data available | Generate required consolidated planning output. | Output must use approved agency format when defined. | Submission package |

| FR-PLN-011 | Rank Projects | Authorized Ranking User | Eligible project set | Display projects and record ranking according to approved methodology. | Ranking methodology must be configured/confirmed by BRHMC. | Ranking round/history |

| FR-PLN-012 | HoPE Selection | HoPE / Authorized Decision Maker | Ranked project set | Review ranked projects and record selected/non-selected decisions. | Decision history must be preserved. | Selection decision |

| FR-PLN-013 | Generate Indicative APP | BAC Secretariat / Authorized User | Selected planning set | Generate consolidated Indicative APP. | Only authorized source records may be included. | Indicative APP |

| FR-PLN-014 | Lock Indicative APP | Authorized Approver | APP complete and ready | Lock approved Indicative APP version. | Locked version is immutable; later changes use approved revision/supersession path. | Locked APP |

| FR-PLN-015 | Prepare DBM Package | Authorized Agency User | Approved planning outputs | Generate/prepare applicable submission package. | Exact submission format must be confirmed by agency. | DBM package record |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-BUD-001 | Record GAA/Fund | Authorized Budget User | Authorized fiscal year/fund information | Record fund source, GAA information, amount, fiscal year, classification and supporting documents. | Amount and required identifiers must be valid; supporting evidence as configured. | Fund record |

| FR-BUD-002 | Allocate Fund | Budget Personnel | Available fund record | Create division allocation. | Allocation must not exceed applicable available amount unless an approved exception process exists. | Allocation draft |

| FR-BUD-003 | Confirm Allocation | Authorized Budget User | Allocation reviewed | Confirm division allocation and record decision. | Decision is auditable. | Confirmed allocation |

| FR-BUD-004 | Notify Division | System | Allocation confirmed | Create configured notification to affected division/users. | Notification must reference the allocation. | Notification |

| FR-BUD-005 | Prepare Final PPMP/WFP | Division / End User | Confirmed allocation | Prepare final PPMP/WFP using approved planning information. | Amounts must comply with applicable allocation rules. | Final PPMP/WFP |

| FR-BUD-006 | Validate Budget | System / Budget User | Final PPMP/PR/procurement transaction | Check applicable budget availability and allocation linkage. | Do not allow unauthorized over-allocation. | Validation result |

| FR-BUD-007 | Consolidate Final APP | BAC Secretariat | Approved final PPMP data | Consolidate approved final PPMP information. | Source traceability preserved. | Final APP |

| FR-BUD-008 | Lock Final APP | Authorized Approver | Final APP ready | Lock approved Final APP version. | Locked version cannot be silently edited. | Locked Final APP |

| FR-BUD-009 | Supplemental APP Path | Authorized User | Approved trigger/authority | Create supplemental APP process when applicable. | Exact legal/agency trigger and approval path must be configured and validated. | Supplemental APP |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-PRC-001 | Create PR from PPMP | End User / Division | Eligible approved PPMP line | Select an approved PPMP item and create PR. | Free-text PR without required upstream linkage is not allowed. | PR Draft |

| FR-PRC-002 | Validate PR Linkage | System | PR created | Verify PPMP, project, division, allocation and fund lineage. | All required upstream links must exist and be accessible. | Validation result |

| FR-PRC-003 | MYCA Gate | System / Authorized User | MYCA applicable or not | Check MYCA requirement/status before downstream procurement activity where applicable. | Missing required MYCA blocks the configured transition. | Gate result |

| FR-PRC-004 | Submit PR | End User | PR complete | Submit PR into review workflow. | Required data/documents and gates must pass. | Submitted PR |

| FR-PRC-005 | Review PR | BAC Secretariat / Authorized Reviewer | Submitted PR | Review, return, reject or approve. | Decision authority and reason rules apply. | PR decision |

| FR-PRC-006 | Market Study | Authorized Procurement User | Approved/processable PR | Create and maintain Market Study information. | Approved records require versioned correction. | Market Study |

| FR-PRC-007 | TOR / Specifications | End User / Technical Team | Applicable requirement | Create or attach TOR/specifications. | Applicable document set must be satisfied. | TOR |

| FR-PRC-008 | Issue CAF | Budget Officer | Required funding information | Review funding data and issue CAF; provide printable output. | CAF amount must be locked after issuance according to configured control. | CAF issued |

| FR-PRC-009 | CAF Gate | System | CAF required | Prevent applicable downstream action if required CAF is missing/not valid. | Gate must be enforced server-side. | Gate result |

| FR-PRC-010 | Recommend Procurement Mode | System | Procurement activity eligible for mode decision | Evaluate configured reference rules and present recommendation/options. | Recommendation must not be treated as human approval. | Mode recommendation |

| FR-PRC-011 | Approve Procurement Mode | Authorized Decision Maker | Recommendation/analysis available | Record selected mode, decision, justification and supporting information. | Human decision is authoritative and auditable. | Mode decision |

| FR-PRC-012 | Create Procurement Record | BAC Secretariat | PR approved and applicable gates passed | Open procurement activity record. | Cannot open if mandatory upstream gates fail. | Procurement Activity |

| FR-PRC-013 | Calendar of Activities | BAC Secretariat | Procurement activity exists | Create/manage activity dates, deadlines and responsible parties. | Calendar rules must use configured/effective data. | Procurement calendar |

| FR-PRC-014 | Bid Bulletin | BAC Secretariat | Applicable procurement stage | Issue and record bid bulletin/supplemental material. | If amendment changes a deadline, record reason and effective deadline. | Bulletin/version |

| FR-PRC-015 | Procurement Closure | BAC Secretariat / Authorized User | Final procurement outcome | Record NTP or end-of-procurement outcome as applicable. | Closure must satisfy applicable downstream conditions. | Closed activity |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-SUP-001 | Browse Public Opportunities | Public User | Published opportunity | Display public bid opportunities and permitted information without supplier login. | Restricted/internal data must not be exposed. | Opportunity listing/detail |

| FR-SUP-002 | Register Supplier | Supplier | Registration available | Create supplier account/profile. | Required registration fields must be validated. | Pending supplier |

| FR-SUP-003 | Submit Supplier Documents | Supplier | Supplier registration | Upload required documents and metadata. | File type/size/security and validity rules must be applied. | Submitted document set |

| FR-SUP-004 | Validate Supplier Documents | BAC Secretariat | Submitted documents | Review completeness/validity and approve, return or reject as configured. | Decision/reason must be recorded. | Validation decision |

| FR-SUP-005 | Track Document Expiry | System / Secretariat | Approved supplier documents | Monitor configured validity dates and flag approaching/expired documents. | Action must follow configured block/warn/none behavior. | Expiry status/alert |

| FR-SUP-006 | Maintain Supplier Eligibility | BAC Secretariat | Supplier record | Record account-level eligibility/suspension/blacklist status where authorized. | Eligibility must be independent of a single bid when policy requires. | Supplier eligibility |

| FR-SUP-007 | Participate in Opportunity | Supplier | Eligible supplier and open opportunity | Allow supplier to access participation workflow. | Supplier eligibility and deadline checks apply. | Participation record |

| FR-SUP-008 | Submit Sealed Bid | Supplier | Open opportunity and before deadline | Accept required bid package and securely store submission. | After deadline submission is rejected; submitted content becomes protected/immutable according to process. | Sealed bid |

| FR-SUP-009 | Correction Loop | Supplier / Secretariat | Returned registration/documents | Allow controlled correction and resubmission. | Previous version remains auditable. | New document/profile version |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-BID-001 | Pre-Bid Activity | BAC Secretariat / BAC | Procurement activity scheduled | Record pre-procurement/pre-bid activity, minutes and applicable supporting media/documents. | Required participants and outputs depend on configured process. | Activity record |

| FR-BID-002 | Close Bid Intake | System | Deadline reached or authorized closure | Close submission intake and preserve deadline timestamp. | Late submissions cannot be accepted through normal path. | Closed intake |

| FR-BID-003 | Secure Bid Storage | System | Bid submitted | Encrypt/protect restricted bid information and maintain submission integrity. | Restricted bid content must not be exposed before authorized opening. | Protected bid |

| FR-BID-004 | Bid Opening | BAC / Authorized Opening Team | Bid intake closed and opening conditions satisfied | Record official opening event and unlock/reveal bid data according to authorized procedure. | Quorum/opening requirements must be configured; exact legal details require validation. | Bid opening record |

| FR-BID-005 | Bid Completeness | BAC/TWG / Evaluator | Bids opened according to process | Record completeness checks and findings. | Original supplier files remain unchanged. | Completeness result |

| FR-BID-006 | Bid Evaluation | BAC/TWG / Evaluator | Eligible bid data | Record technical/financial evaluation results and evidence. | Evaluation changes are versioned/audited. | Evaluation record |

| FR-BID-007 | Bid Ranking | BAC/TWG / BAC | Evaluation results complete | Generate/record ranking according to configured evaluation method. | Evaluation method must be configured and legally validated. | Ranking |

| FR-BID-008 | Post-Qualification | Authorized Evaluator | Applicable ranked supplier | Record post-qualification findings and supporting documents. | Failure must route to applicable next-ranked/alternative path rather than bypassing evaluation. | Post-qualification result |

| FR-BID-009 | Protest/MR Suspension | BAC Secretariat / System | Protest/MR filed where applicable | Record filing and suspend affected downstream action when configured. | SLA and suspension behavior must use validated rules. | Suspension/clock |

| FR-BID-010 | BAC Resolution | BAC | Evaluation/post-qualification complete | Prepare/record resolution recommending award or applicable outcome. | Decision history and supporting documents preserved. | BAC resolution |

| FR-BID-011 | Beneficial Ownership Check | Authorized User | Award decision stage where applicable | Record applicable conflict/ownership check. | Exact rule and data requirements require validation. | Check result |

| FR-BID-012 | NOA/Award | HoPE / Authorized Approver | Award prerequisites satisfied | Record award decision/NOA as applicable. | EPA/funding/protest/blacklist and other configured gates must pass before award where applicable. | Award/NOA |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-CON-001 | Create Contract | Authorized Contract User | Approved award | Create contract record linked to procurement and award. | Award linkage required; approved data is versioned. | Contract draft |

| FR-CON-002 | Contract Approval / Signature Ladder | Authorized Signatories | Contract ready | Route contract through configured approval/signature sequence. | Authority matrix and e-signature process must be validated. | Approved/signed contract |

| FR-CON-003 | Issue NTP | HoPE / Authorized Approver | Contract and required gates satisfied | Issue/record NTP and timestamp. | NTP must not be issued by unauthorized administrator accounts. | NTP record |

| FR-CON-004 | Implementation Milestones | Contract User | Active contract | Track milestones, deadlines, deliverables and status. | Dates and responsible parties are auditable. | Milestone records |

| FR-CON-005 | Inspection / Acceptance | Authorized Inspection / End User | Deliverable submitted | Record inspection, acceptance, deficiencies and supporting documents where in scope. | Acceptance decision must be authorized. | Inspection/acceptance record |

| FR-CON-006 | Variation Order | Authorized User | Active contract and approved trigger | Record controlled contract variation. | Exact authority and allowable conditions require validation. | Variation/version |

| FR-CON-007 | Payment Tracking | Accounting/Budget / Authorized User | Contract and financial process | Track payment/disbursement chain status without claiming actual bank disbursement unless integrated. | Status reflects recorded evidence/source. | Payment tracking |

| FR-CON-008 | Contract Close-out | Authorized Contract User | Completion conditions met | Record close-out and final status. | Required completion evidence must be present. | Closed contract |

| FR-CON-009 | Supplier Performance | Authorized User | Closed/completed contract | Record/aggregate supplier performance ratings where approved. | Rating methodology must be configured/validated. | Performance record |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-BAC-001 | Manage BAC Committee | Authorized BAC Admin | Authorized configuration access | Maintain committee composition and effective dates. | Changes are audited and effective-dated. | BAC committee |

| FR-BAC-002 | Manage Membership | Authorized BAC Admin | Committee exists | Maintain members, roles/assignments and validity. | Authority must be configurable, not hard-coded. | Member record |

| FR-BAC-003 | Manage TWG | Authorized BAC Admin | Applicable committee/process | Assign technical/evaluation members. | Assignments are auditable. | TWG assignment |

| FR-BAC-004 | Assign Activity | BAC Secretariat | Procurement activity exists | Assign BAC/TWG responsibilities to activity. | Assignment must respect scope and authority. | Activity assignment |

| FR-BAC-005 | Record BAC Activity | BAC Secretariat | Activity scheduled | Record meeting/proceeding, minutes and supporting documents. | Records are versioned/audited. | BAC activity |

| FR-BAC-006 | Record Resolution | BAC Secretariat / BAC | Decision required | Create and approve applicable resolution. | Resolution must link to decision and supporting evidence. | Resolution |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-MYCA-001 | Create MYCA Request | Authorized User | Project/procurement requires MYCA | Create request and capture required information. | Exact required fields must be validated against current applicable rules. | MYCA request |

| FR-MYCA-002 | Review/Endorse MYCA | Authorized Reviewer | Request submitted | Review and record endorsement/return/rejection. | Authority and decision path must be configured. | Decision |

| FR-MYCA-003 | Record MYCA Issuance | Authorized User | External/official evidence available | Record issuance details, validity window and covered PPAs/projects. | System must not claim external issuance if it did not perform integration. | MYCA record |

| FR-MYCA-004 | MYCA Gate | System | Procurement activity checks applicability | Block/warn/allow according to effective MYCA rule and status. | Gate configuration must be effective-dated and auditable. | Gate result |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-DOC-001 | Upload Artifact | Authorized User | Record accessible and upload permitted | Upload document and create artifact metadata. | Validate file security, size, type and access classification. | Document version |

| FR-DOC-002 | Version Artifact | Authorized User | Existing artifact can be corrected | Create new version instead of overwriting approved artifact. | Previous version remains preserved. | New version |

| FR-DOC-003 | Approve Artifact | Authorized Approver | Document in review | Record approval and approved version. | Only authorized approver may approve. | Approved artifact |

| FR-DOC-004 | Supersede Artifact | Authorized User | New approved version exists | Mark prior version superseded without deleting history. | Supersession reason/reference recorded. | Superseded version |

| FR-DOC-005 | Control Access | System | Artifact has classification/scope | Allow only authorized users to retrieve/download. | Access checks apply server-side. | Access decision |

| FR-DOC-006 | Retention Metadata | Authorized Records User | Artifact exists | Maintain retention category/dates where configured. | Retention policy must be validated. | Retention metadata |

| FR-DOC-007 | Document Hash | System | Artifact stored | Calculate/store integrity identifier for applicable artifacts. | Hash must remain associated with exact stored version. | Integrity metadata |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-WFL-001 | Transition Record | Application/Domain Service | Requested transition and current state | Validate transition, execute within transaction, update state and create audit event. | No arbitrary status assignment from UI/API. | New state + audit event |

| FR-WFL-002 | Assign Work | Workflow/System | State requires actor | Create assignment to authorized user/team. | Assignment must respect permission and office scope. | Work item |

| FR-WFL-003 | Return for Correction | Authorized Reviewer | Record in review | Return record with reason and next action. | Reason must be retained. | Returned state |

| FR-WFL-004 | Reject | Authorized Decision Maker | Record eligible for rejection | Reject through controlled transition. | Reason and authority recorded where required. | Rejected state |

| FR-WFL-005 | Approve | Authorized Approver | All gates satisfied | Approve through controlled transition. | All mandatory gates/documents must pass. | Approved state |

| FR-WFL-006 | Override Gate | Authorized Override User | Gate permits override | Record explicit override, reason and authority. | Only configured overrideable gates can be overridden. | Override + audit |

| FR-WFL-007 | Effective Workflow Template | Authorized Administrator | Workflow template exists | Apply effective-dated workflow template to new/in-scope records. | Template changes must not mutate in-flight records unless explicitly designed. | Workflow instance |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-AUD-001 | Record Audit Event | System | Material action occurs | Create audit event with actor, action, entity, timestamp and applicable before/after information. | Audit record must not be silently editable/deletable. | Audit event |

| FR-AUD-002 | Hash Chain | System | Audit event created | Link applicable audit entries through integrity hash chain. | Any integrity failure must be detectable. | Chained audit event |

| FR-AUD-003 | Audit Search | Auditor / Authorized User | Audit access permitted | Search audit by record, actor, action and period. | Results follow scope/access rules. | Audit results |

| FR-AUD-004 | Audit Export | Auditor / Authorized User | Export permission | Generate audit export for selected record/period. | Export itself is recorded as an auditable event. | Export |

| FR-AUD-005 | Audit Immutability | System | Audit record exists | Prevent ordinary mutation or deletion of audit events. | No application write path may alter historical audit content. | Protected audit log |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-NOT-001 | Create Notification Event | System | Configured event occurs | Create notification from event and recipient rules. | Recipient must be authorized for referenced record. | Notification event |

| FR-NOT-002 | In-App Notification | System | User has account | Deliver notification in internal workspace. | Do not expose restricted content to unauthorized recipient. | In-app notification |

| FR-NOT-003 | Email Notification | System | Email channel enabled | Send configured email notification through approved service. | Delivery result must be tracked where available. | Email notification/status |

| FR-NOT-004 | Deadline Reminder | System | Configured deadline exists | Send reminders at configured offsets. | Offsets must be configuration, not unexplained statutory literals. | Reminder |

| FR-NOT-005 | Document Expiry Alert | System | Tracked document has validity date | Notify responsible users according to configured expiry policy. | Action behavior follows block/warn/none configuration. | Expiry notification |





| ID | Function | Actor | Precondition | System Behavior | Validation / Rule | Output |

| --- | --- | --- | --- | --- | --- | --- |

| FR-RPT-001 | Shared Filters | Authorized Report User | Report access | Provide applicable fiscal year, division, category, mode and date filters. | Each report interprets only filters applicable to it. | Filtered report query |

| FR-RPT-002 | Run Report | Authorized Report User | Report registered | Execute named report/query class. | Reports must enforce user scope. | Report result |

| FR-RPT-003 | PDF Export | Authorized Report User | Report result | Generate approved printable PDF format. | Official layout must be validated where required. | PDF |

| FR-RPT-004 | CSV/XLSX Export | Authorized Report User | Report result | Generate structured export. | Export must respect scope and filters. | CSV/XLSX |

| FR-RPT-005 | Persist Report Run | System | Report executed | Record who ran report, when and row count. | Report run is itself auditable. | ReportRun |

| FR-RPT-006 | Procurement Pipeline | BAC Secretariat / HoPE | Procurement data exists | Show active procurement current stage versus calendar. | Data comes from authoritative workflow records. | Pipeline report |

| FR-RPT-007 | PPMP vs APP Variance | Planning / HoPE | Planning versions exist | Show indicative/final changes including added, dropped and changed amounts where data supports it. | Version history must remain available. | Variance report |

| FR-RPT-008 | Budget Utilization | Budget / Management | Fund data exists | Show appropriation/obligation/disbursement tracking to the level supported by source data. | Do not represent unverified payment as actual bank disbursement. | Budget report |

| FR-RPT-009 | Supplier Compliance | BAC Secretariat | Supplier data exists | Show document expiry and approval status. | Scope and privacy rules apply. | Supplier report |

| FR-RPT-010 | Audit Trail Report | Auditor / COA View | Audit access | Export immutable audit trail for selected record/period. | Audit export itself is recorded. | Audit report |

| FR-RPT-011 | Red Flag Report | HoPE / Auditor | Configured exception rules | Show SLA breaches, ownership conflicts, overdue items, expiring documents and other configured exceptions. | Rules must be configurable/effective-dated where appropriate. | Red-flag report |





| ID | Requirement | Functional Behavior | Acceptance |

| --- | --- | --- | --- |

| FR-SEC-001 | Permission-based writes | Every protected create/update/approve/issue action checks the required permission server-side. | Removing the permission prevents the action even if the UI is bypassed. |

| FR-SEC-002 | Office scope | Record access/actions are limited to configured organizational scope. | Direct API request for out-of-scope record is denied. |

| FR-SEC-003 | Separation of duties | System prevents or flags prohibited actor combinations according to the approved authority matrix. | Configured conflict cannot complete protected action. |

| FR-SEC-004 | Super Administrator boundary | Super Administrator can configure the platform but cannot automatically receive award/NTP/CAF approval authority merely because of administrator status. | Admin account fails protected approval action unless separately and legitimately authorized. |

| FR-SEC-005 | Supplier/internal boundary | Supplier portal authentication and internal workspace authorization are separated. | Supplier account cannot call internal procurement endpoints. |

| FR-SEC-006 | Restricted bid content | Sealed/restricted bids remain unreadable to unauthorized users until the authorized opening event. | Unauthorized access attempt does not reveal bid content. |

| FR-SEC-007 | Mass assignment protection | Client input cannot assign protected state, approval, ownership, or security fields. | Tampered request cannot set protected fields. |

| FR-SEC-008 | Audit protection | Audit records cannot be modified through ordinary application endpoints. | Mutation attempt is rejected. |





| ID | Test Scenario | Expected Result |

| --- | --- | --- |

| FR-ACC-001 | Create proposal with missing required data | Submission is blocked and missing requirements are identified. |

| FR-ACC-002 | Submit proposal then bypass workflow through HTTP/API | Server rejects bypass. |

| FR-ACC-003 | Rank eligible projects and record HoPE selection | Ranking and selection history is preserved. |

| FR-ACC-004 | Allocate funds above available balance | System blocks or routes to configured exception path. |

| FR-ACC-005 | Create PR from unapproved PPMP item | System rejects creation/submission. |

| FR-ACC-006 | Attempt PR without required MYCA | System applies configured MYCA gate. |

| FR-ACC-007 | Attempt procurement without required CAF | System blocks applicable transition. |

| FR-ACC-008 | Issue CAF then alter its protected amount | System prevents unauthorized modification. |

| FR-ACC-009 | Supplier submits expired/missing required document | Configured eligibility outcome is applied. |

| FR-ACC-010 | Supplier submits bid after deadline | Submission is rejected; deadline timestamp is preserved. |

| FR-ACC-011 | Unauthorized user tries to read sealed bid | Bid content remains inaccessible. |

| FR-ACC-012 | Authorized opening occurs | Opening event and authorized reveal are recorded. |

| FR-ACC-013 | Post-qualification fails | System preserves failure and routes to applicable next-ranked/alternative process. |

| FR-ACC-014 | Protest/MR is filed where configured | Affected downstream action is suspended according to configured workflow. |

| FR-ACC-015 | Admin tries to issue NTP without approval permission | Action is rejected. |

| FR-ACC-016 | User edits approved artifact | System requires new version/supersession. |

| FR-ACC-017 | User attempts hard deletion of retained record | System prevents deletion. |

| FR-ACC-018 | Material state transition occurs | One corresponding audit event is created within the required transaction. |

| FR-ACC-019 | Auditor exports audit trail | Export is produced and export action is audited. |

| FR-ACC-020 | Disabled module is accessed directly | Access is denied. |





| Role | Name | Signature / Approval | Date |

| --- | --- | --- | --- |

| Product Owner / HoPE Designate |  |  |  |

| BAC Secretariat / Process Owner |  |  |  |

| Planning / Budget Representative |  |  |  |

| Technical Lead / System Architect |  |  |  |

| QA / UAT Representative |  |  |  |


