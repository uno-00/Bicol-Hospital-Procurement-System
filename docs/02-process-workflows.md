BICOL REGIONAL HOSPITAL AND MEDICAL CENTER

PROCUREMENT MANAGEMENT SYSTEM (BPMS)

02 — PROCUREMENT PROCESS & WORKFLOW SPECIFICATION

Business Process, Workflow States, Gates, Responsibilities, and Exceptions

This specification translates the lifecycle and workflow material already captured in the BPMS blueprint and SDLC documentation into a dedicated process document. It preserves unresolved agency-specific rules as validation points instead of inventing them.

# Document Contents

Purpose and Workflow Objectives

Workflow Modeling Principles

End-to-End Procurement Lifecycle

Phase 1 — Planning and Indicative APP

Phase 2 — Budget Allocation and Final APP

Phase 3 — Procurement Activity

Phase 4 — Supplier Portal and Bid Participation

Phase 5 — Reporting and Compliance

Phase 6 — Related and Supporting Modules

Workflow State Model

Gate Model

Approval and Decision Model

Roles and Swimlane Responsibilities

Exceptions and Alternative Paths

Deadline and SLA Handling

Document and Version Workflow

Audit and Traceability Workflow

Cross-Domain Workflow Map

Workflow Acceptance Criteria

Items Requiring BRHMC Validation

# 1. Purpose and Workflow Objectives

This document defines how procurement business records move through the BPMS. It establishes the sequence of major business stages, responsible actors, required gates, approval points, state transitions, exceptions, deadlines, and traceability requirements.

The BPMS is intended to operate as a sequential, gated process. A record should expose its current stage, responsible owner, required documents, applicable deadline/SLA, and valid next action. The workflow is therefore a business control mechanism, not merely a status field.

# 2. Workflow Modeling Principles

Every important business state change must pass through a controlled workflow transition.

A downstream stage cannot bypass an upstream mandatory approval, gate, document, or funding condition.

The backend is authoritative for workflow enforcement; frontend validation is not sufficient.

State transitions and significant decisions must be auditable.

Approved records and artifacts are not silently overwritten; corrections use versioning or superseding records.

Hard deletes are not used for records that require historical traceability.

Users receive actions according to permissions and organizational scope, not merely role labels.

The system recommends where appropriate, but authorized humans make legally significant decisions.

Rules that may change because of procurement issuances should be represented as configurable/effective-dated reference data where appropriate.

External actions must not be represented as completed unless the system has actually performed or verifiably received the result.

# 3. End-to-End Procurement Lifecycle

BUDGET CALL
↓
PROJECT PROPOSAL
↓
HGDG / MARKET SCOPING / TOR / WFP
↓
INDICATIVE PPMP
↓
BP202 / WFP
↓
PROJECT RANKING
↓
HOPE SELECTION
↓
INDICATIVE APP
↓
DBM SUBMISSION
↓
GAA / FUND RECORDING
↓
FUND ALLOCATION
↓
FINAL PPMP / WFP
↓
FINAL APP
↓
PURCHASE REQUEST
↓
MARKET STUDY / TOR
↓
CAF
↓
PROCUREMENT MODE
↓
CALENDAR
↓
BIDDING / EVALUATION
↓
RANKING / POST-QUALIFICATION
↓
AWARD
↓
CONTRACT
↓
NTP / END OF PROCUREMENT ACTIVITY
↓
IMPLEMENTATION / MONITORING
↓
REPORTING / AUDIT

Supplier registration and bid participation feed the bidding portion of the lifecycle. BAC administration, MYCA, documents, workflow, notifications, audit and reporting support the lifecycle across phases.

# 4. Phase 1 — Planning and Indicative APP

## 4.1 Process Flow

Budget Call → Project Proposal → HGDG / Market Scoping / TOR / WFP → Indicative PPMP → BP202/WFP Consolidation → Project Ranking → HoPE Selection → Indicative APP → DBM Submission

## 4.2 Workflow Steps

## 4.3 Key Gates

Budget Call must be open before new proposals are accepted under that call.

Required project proposal information must be complete before submission.

Required planning documents must be completed where applicable.

Only eligible proposals may enter the ranking set.

Only authorized users may rank or modify ranking decisions.

HoPE selection must preserve selected and non-selected decision history.

Indicative APP generation must use the approved selected planning set.

# 5. Phase 2 — Budget Allocation and Final APP

## 5.1 Process Flow

GAA / Fund Recording → Fund Distribution → Division Allocation → Final PPMP / WFP → Final Consolidated APP

## 5.2 Budget Gate

The system must prevent a procurement commitment from proceeding when applicable authorized funds are unavailable. Where the agency defines an amendment, partial-funding, reallocation, or exception path, that path must be explicit and audited.

# 6. Phase 3 — Procurement Activity

## 6.1 Process Flow

Approved PPMP/APP Line → PR → Budget Validation → Market Study / TOR → CAF → Procurement Mode → Calendar → Bidding / Evaluation → Ranking → Post-Qualification → Award → Contract → NTP / End of Activity

## 6.2 PR-to-PPMP Gate

The Purchase Request is not a free-standing procurement request. The user selects an eligible approved PPMP item, and the system carries forward the applicable planning information. The baseline traceability chain is:

PR → PPMP Item → Project Proposal → Division → Budget Allocation → Fund/GAA

## 6.3 Procurement Mode Decision

The system may present applicable options or checks, but the authorized human decision remains authoritative. The selected mode, decision-maker, date, supporting basis, and any required approval must be preserved.

# 7. Phase 4 — Supplier Portal and Bid Participation

## 7.1 Process Flow

Public Opportunity → Supplier Registration → Supplier Documents → Secretariat Validation → Supplier Approval → Opportunity Participation → Secure Bid Submission → Bid Opening

## 7.2 Supplier Document Gate

Required supplier documents must be checked according to the applicable BRHMC and legal requirements. An expired or missing document must result in the configured block, warning, return, or other controlled outcome; it must not be silently ignored.

## 7.3 Bid Security

Where bid security is required, the system records the submission and applicable evidence. Evaluators must not silently delete or alter supplier-submitted files.

# 8. Phase 5 — Reporting and Compliance

Reporting does not represent a separate transactional stage of procurement. It consumes controlled information from the operational domains and provides management, compliance, monitoring, and audit visibility.

Planning and project status

PPMP/APP status and consolidation

Budget allocation and availability

Procurement activity and calendar

Supplier participation and document validity

Bid/evaluation/ranking status

Award and contract status

Audit trail and decision history

Compliance exceptions and red flags

Management dashboards and approved exports

# 9. Phase 6 — Related and Supporting Modules

# 10. Workflow State Model

A common state model may be reused where appropriate, but each domain must define its own valid transitions. The following is a baseline model, not a universal status list.

Draft → Submitted → For Review → Approved
For Review → Returned → Draft / Resubmitted
For Review → Rejected
Approved → Superseded / Cancelled / Closed

# 11. Gate Model

Each stage may have one or more gates. A gate determines whether a transition is permitted, warned, or requires an authorized override.

## 11.1 Baseline Gates

Budget Call open gate

Required planning data/document gate

Indicative PPMP eligibility gate

Ranking eligibility gate

HoPE selection gate

Indicative APP approval gate

Fund availability gate

Final PPMP/APP approval gate

PR-to-approved-PPMP gate

MYCA gate where applicable

CAF gate

Procurement mode authorization gate

Calendar/deadline gate

Supplier eligibility/document gate

Bid submission deadline gate

Bid opening authorization gate

Evaluation completion gate

Post-qualification gate

Award approval gate

Contract/NTP gate

# 12. Approval and Decision Model

Approval routes must be configurable according to the agency's current authority/delegation. The following reflects the baseline examples already identified in the project materials.

These routes are configuration baselines only. The final approval matrix must be validated against current BRHMC delegation and applicable rules.

# 13. Roles and Swimlane Responsibilities

# 14. Exceptions and Alternative Paths

The workflow must explicitly model exception paths instead of allowing users to bypass normal states. The following categories are required for detailed process analysis; exact triggers and outcomes must be validated.

# 15. Deadline and SLA Handling

Workflow stages may have configured due dates, deadlines, or SLA clocks. The system should calculate and display applicable deadlines using approved configuration rather than hard-coded legal values.

Record the start event that begins the applicable clock.

Record the due date/deadline used by the system.

Record any applicable calendar/holiday rules once confirmed.

Notify responsible users before and at configured deadline points.

Record overdue state or exception where applicable.

Prevent late actions when the applicable rule is a hard deadline.

Preserve the original timestamps for audit purposes.

# 16. Document and Version Workflow

Draft → Review → Approved → Superseded / Cancelled → Archived

Every controlled document must have a unique identity and version.

Document metadata should include author, date, status, approval reference, classification, retention information and access control as applicable.

Approved artifacts must not be silently overwritten.

A correction creates a new version or superseding artifact.

Supplier-submitted bid files become immutable after the applicable submission deadline.

Document access follows the business record's permissions and process stage.

# 17. Audit and Traceability Workflow

Material workflow actions should create audit records containing, as applicable:

Audit ID

Timestamp

User / actor

Role or permission context

Action

Entity and entity ID

Old value

New value

Reason

Document version

Approval reference

Relevant session/IP information subject to approved privacy policy

Example: PR creation → PPMP linkage recorded → PR approval → CAF issuance → procurement mode decision → bid posting → bid submission → bid opening → evaluation → ranking → post-qualification → award → contract → NTP.

# 18. Cross-Domain Workflow Map

PLANNING
 ↓ approved planning data
BUDGET
 ↓ funded Final APP/PPMP
PROCUREMENT
 ↓ procurement activity
BIDDING & EVALUATION
 ↓ award
CONTRACT
 ↓ NTP / implementation
CLOSE-OUT / REPORTING

Supporting domains:

Supplier Management supplies validated supplier identity and participation information to the bidding process.

BAC Administration supplies committee/TWG assignments and governance information.

MYCA supplies applicable authority information and a procurement gate.

Documents provide controlled artifacts and versions.

Workflow executes transitions requested by business domains.

Audit records significant actions across domains.

Notifications communicate assignments and deadlines.

Reporting consumes operational data without becoming the owner of transactional state.

# 19. Workflow Acceptance Criteria

# 20. Items Requiring BRHMC Validation

Exact current procurement workflow and actual office-to-office handoffs.

Current organizational structure, divisions, units and scopes.

Current approval/delegation matrix and authorized electronic approval/signature process.

Exact project ranking methodology, criteria, scoring and HoPE decision rules.

Mandatory documents at every workflow stage.

Exact legal thresholds, timelines, procurement modes and exception procedures.

Calendar/holiday/day-count rules used by BRHMC.

Detailed PR, CAF, PPMP, APP, bid, award, contract and NTP processes.

Failed bidding, no-bid, disqualification, cancellation, reconsideration and other exception paths.

Whether bidding is fully performed inside BPMS or whether PhilGEPS/external systems remain the system of record for specific actions.

Supplier eligibility and exact document requirements.

Electronic signature requirements and accepted approval evidence.

Records retention and legal-hold requirements.

Actual approved report formats and required exports.

MVP boundary versus later releases.

# Workflow Document Control

Source basis: BRHMC Procurement Blueprint / Bicol Procurement Documentation and Procurement Management System Full SDLC materials provided for this project. This document is a business-process baseline and does not itself constitute a legal interpretation of RA 12009.



| Field | Value |

| --- | --- |

| Procuring Entity | Bicol Regional Hospital and Medical Center (BRHMC) |

| System | Procurement Management System (BPMS) |

| Legal Spine | Republic Act No. 12009, applicable IRR, and current official GPPB/DBM/COA issuances |

| Architecture Direction | DDD + Modular Monolith |

| Frontend | Next.js + TypeScript |

| Backend | Laravel 13 |

| Database | MySQL |

| Cache / Queues | Redis |

| File Storage | S3-compatible/private object storage |

| Document Version | 1.0 |

| Date | 03 September 2026 |

| Status | Working Process Baseline — for BRHMC validation |





| Step | Primary Actor | Input / Condition | Action | Output / Next State |

| --- | --- | --- | --- | --- |

| 1. Budget Call | Planning/Budget | Approved call parameters | Open the Budget Call and publish/notify applicable users | Budget Call Open |

| 2. Proposal Creation | End User / Project Proponent | Open Budget Call | Create project proposal and required planning information | Proposal Draft |

| 3. Proposal Review | Division Head / Planning | Submitted proposal | Review completeness and business content | Approved / Returned / Rejected |

| 4. Planning Documents | End User / Authorized Staff | Proposal in applicable state | Complete HGDG, market scoping, TOR and WFP as applicable | Planning Package Complete |

| 5. Indicative PPMP | Planning/Budget | Eligible proposal(s) | Validate and consolidate proposal information | Indicative PPMP |

| 6. BP202/WFP | Planning/Budget | Consolidated planning data | Prepare required consolidated budget/WFP outputs | Planning Submission Package |

| 7. Ranking | Authorized Ranking Users | Eligible project set | Rank according to approved methodology | Ranked Project Set |

| 8. HoPE Selection | HoPE / Authorized Decision Maker | Ranked project set | Review and select projects | Selected / Non-selected |

| 9. Indicative APP | BAC Secretariat / BAC / HoPE | Selected projects | Consolidate and approve Indicative APP | Approved Indicative APP |

| 10. DBM Submission | Authorized Agency User | Approved submission package | Prepare/perform the approved submission process | Submission Record / External Reference if available |





| Step | Primary Actor | Condition | Action | Output / State |

| --- | --- | --- | --- | --- |

| 1. Fund Recording | Planning/Budget / Authorized User | GAA/fund information available | Record fiscal year, fund source, classification, amount and supporting documents | Fund Recorded |

| 2. Fund Distribution | Budget Personnel | Recorded/available fund | Allocate funds to divisions | Division Allocation Draft |

| 3. Allocation Confirmation | Authorized Budget User | Allocation validated | Confirm allocation and notify affected divisions | Allocation Confirmed |

| 4. Final PPMP/WFP | Division / End User | Allocation received | Prepare final planning documents within applicable funding | Final PPMP/WFP |

| 5. Final APP | BAC Secretariat / BAC / HoPE | Approved final PPMP data | Consolidate and approve Final APP | Final APP Approved |





| Step | Primary Actor | Gate / Dependency | Action | Result |

| --- | --- | --- | --- | --- |

| 1. Create PR | End User | Eligible approved PPMP line | Select PPMP item and create PR | PR Draft |

| 2. Validate PR | Authorized Reviewers | Required PR data | Review and route PR | PR Approved / Returned / Rejected |

| 3. Market Study | Authorized Procurement User | Applicable procurement requirement | Record market study | Market Study Complete |

| 4. TOR / Specifications | End User / Technical Team | Applicable requirement | Create or attach TOR/specifications | TOR Complete |

| 5. CAF | Budget Officer | Required budget information | Review and issue/print CAF | CAF Issued |

| 6. Procurement Mode | BAC Secretariat / BAC / Authorized Decision Maker | Applicable decision gate | Record/select procurement mode | Mode Decided |

| 7. Calendar | BAC Secretariat | Mode and procurement activity established | Set applicable activities and deadlines | Calendar Published/Active |

| 8. Bidding | BAC / Secretariat / Suppliers | Opportunity open | Receive and manage bids | Bids Received / Closed |

| 9. Evaluation | BAC/TWG / Evaluators | Bidding closed/opened according to process | Evaluate bids and record results | Evaluation Complete |

| 10. Ranking | BAC/TWG / BAC | Evaluation results available | Record ranking and decision history | Ranked Bids |

| 11. Post-Qualification | Authorized Evaluators | Applicable ranked supplier | Conduct post-qualification and record findings | Post-Qualification Result |

| 12. Award | BAC / HoPE | Required recommendation/approval | Recommend and approve award as applicable | Award Approved / Other Outcome |

| 13. Contract | Authorized Signatory / Contract Staff | Award outcome | Create/sign contract record | Contract Active / Completed as applicable |

| 14. NTP / End Activity | HoPE / Authorized Approver / Secretariat | Contract/decision conditions satisfied | Issue NTP or record applicable end-of-activity outcome | NTP Issued / Activity Closed |





| Step | Primary Actor | Condition | Action | Output |

| --- | --- | --- | --- | --- |

| 1. Public Opportunity | BAC Secretariat | Approved procurement activity/opportunity | Publish applicable opportunity information | Public Opportunity |

| 2. Supplier Registration | Supplier | Portal accessible | Create supplier account/profile | Supplier Pending |

| 3. Documents | Supplier | Registration initiated | Submit required supplier documents | Documents Submitted |

| 4. Validation | BAC Secretariat | Documents available | Validate completeness/validity | Approved / Returned / Rejected |

| 5. Participation | Supplier | Eligible opportunity | Access applicable opportunity and submit bid | Participation Record |

| 6. Secure Bid Submission | Supplier | Before applicable deadline | Submit required bid package | Sealed/Locked Bid |

| 7. Bid Close | System / Secretariat | Deadline reached | Close intake and preserve timestamp | Submission Closed |

| 8. Bid Opening | Authorized BAC Process | Opening conditions satisfied | Record opening and reveal according to authorized procedure | Opened Bids |





| Supporting Domain / Capability | Workflow Role |

| --- | --- |

| BAC Administration | Provides committee, membership, assignment, TWG and activity information used by procurement/bidding workflows. |

| MYCA | Captures MYCA-related requirements and provides an applicable gate before downstream procurement activity. |

| Contract Management | Continues the lifecycle after award through contract, NTP, milestones, implementation, acceptance and close-out as approved. |

| Document Management | Stores controlled document artifacts and versions without owning the business decision itself. |

| Workflow Engine | Executes controlled transitions requested by business domains. |

| Audit | Records material actions, decisions and changes. |

| Notifications | Delivers configured event/deadline notifications. |

| Reference Data | Stores effective-dated configurable values such as workflow rules, checklists, thresholds and other policy data where appropriate. |





| State | Meaning | Typical Allowed Next Actions |

| --- | --- | --- |

| Draft | Record is being prepared and has not entered formal review. | Edit, attach documents, submit. |

| Submitted | Record has been formally submitted for processing. | Review, return, reject, approve. |

| For Review | Record is assigned to an authorized reviewer/approver. | Approve, return, reject. |

| Returned | Record requires correction or additional information. | Edit/version, resubmit. |

| Approved | Required approval has been completed. | Proceed to next valid business stage; do not overwrite approved content. |

| Rejected | Record has been rejected under the applicable process. | Close or follow approved reconsideration/alternative path. |

| Superseded | A later approved version or record replaces this version. | View history; no destructive overwrite. |

| Cancelled | Record/activity has been cancelled through an authorized action. | Preserve reason and history. |

| Closed | Business activity is complete. | View/report/audit; no ordinary editing. |

| Archived | Record is retained for historical/retention purposes. | Read-only subject to authorized retention/legal processes. |





| Gate Type | Purpose | Example |

| --- | --- | --- |

| Hard Block | Transition cannot proceed until the condition is satisfied. | PR without an eligible approved PPMP line. |

| Warning | System informs the user but does not automatically prevent the action when policy permits. | Configured data quality warning. |

| Controlled Override | Authorized user may proceed only through an explicit, reasoned and audited override where policy permits. | Agency-approved exception path. |





| Business Record / Decision | Baseline Approval Route |

| --- | --- |

| Project Proposal | End User → Division Head → Planning/Budget or applicable authority |

| PPMP | End User → Division Head → Planning/Budget |

| Indicative APP | BAC Secretariat → BAC → HoPE |

| Final APP | BAC Secretariat → BAC → HoPE |

| CAF | Budget Officer → Authorized Approver |

| Procurement Mode | BAC Secretariat → BAC / Authorized Decision Maker |

| Award | BAC → HoPE |

| Contract | Authorized Signatory |

| NTP | Authorized Approver / HoPE as applicable |





| Actor | Planning | Budget | Procurement | Bidding | Post-Award / Support |

| --- | --- | --- | --- | --- | --- |

| End User / Implementing Unit | Proposal, HGDG, market scoping, TOR, WFP, PPMP | Final PPMP/WFP inputs | PR, market study, TOR | Technical/evaluation support where assigned | Implementation and acceptance inputs |

| Division Head | Review/endorse proposal and priority | Confirm allocation / final planning | Review as applicable | Participate where assigned | Monitor implementation |

| Planning/Budget Unit | Budget Call, consolidation, BP202/WFP | GAA/fund recording and allocation | Budget-related validation | Reports as applicable | Budget monitoring |

| Budget Officer | — | Funding validation, CAF, balances | CAF gate | — | Financial status as applicable |

| BAC Secretariat | Consolidation | Final APP coordination | Procurement record/calendar | Posting, coordination, records, supplier/bid workflow | Contract/report support |

| BAC | Review/endorsement as applicable | APP approval | Mode/strategy decisions | Proceedings, evaluation review, award recommendation | Contract-related decisions as assigned |

| BAC TWG / Evaluators | Technical input | — | Market/technical analysis | Evaluation, ranking, post-qualification assistance | — |

| HoPE | Selection, APP approval | Final APP / funding decisions as applicable | Assigned procurement decisions | Award / required approvals | NTP and management oversight |

| Supplier | — | — | — | Registration, participation, bid submission | Contract performance |

| Auditor / COA View | Read | Read | Read | Read | Read |





| Exception | Baseline Handling |

| --- | --- |

| Proposal Returned | Return to proposer with recorded reason; preserve submitted version/history; allow correction and resubmission. |

| Proposal Rejected | Record decision and reason; preserve history; prevent normal downstream use. |

| Insufficient Funding | Block or route to an approved amendment/partial-funding/reallocation workflow; never silently exceed authorized funds. |

| PPMP Revision | Create a controlled revision/version and re-run applicable approval/gates. |

| Supplemental PPMP/APP | Use a dedicated controlled workflow when authorized by agency policy and applicable rules. |

| Procurement Activity Cancelled | Record authorized cancellation, reason, affected records, and downstream consequences. |

| Failed / Unsuccessful Procurement | Route to the applicable legal/agency-defined next procedure; preserve all prior proceedings. |

| No Bids / Disqualified Bids | Record outcome and follow the applicable next procurement decision path. |

| Supplier Document Expired | Block, warn, return, or otherwise process according to configured applicable requirement. |

| Late Bid | Reject according to applicable rules and preserve immutable submission timestamp. |

| Bid File Issue | Do not replace or delete the original supplier-submitted file; record corrective handling separately. |

| Evaluation Correction | Create an auditable correction/version with old value, new value, actor, time and reason. |

| Award Not Approved | Record decision and follow the applicable alternative outcome. |

| Contract Not Executed | Preserve award outcome and route to the applicable next action. |





| ID | Scenario | Expected Workflow Result |

| --- | --- | --- |

| WF-001 | User creates a project during an open Budget Call. | Proposal receives an identifier and remains in Draft until formally submitted. |

| WF-002 | Required proposal information is missing. | Submission is blocked or routed to the configured validation outcome. |

| WF-003 | Proposal is returned. | Reason is recorded; proposer can correct and resubmit through a new/updated version. |

| WF-004 | HoPE selects projects after ranking. | Selected projects are clearly recorded and non-selected projects remain historically visible. |

| WF-005 | Division receives a budget allocation. | Affected users receive configured notification and can prepare Final PPMP/WFP. |

| WF-006 | User attempts PR against an unapproved PPMP item. | System blocks the transaction. |

| WF-007 | PR amount exceeds applicable available funding. | System blocks or routes to the approved exception/amendment path. |

| WF-008 | CAF is required but not issued. | Procurement cannot pass the applicable CAF gate. |

| WF-009 | Supplier has missing/expired required document. | System applies the configured eligibility outcome and preserves the validation record. |

| WF-010 | Supplier submits after the bid deadline. | System rejects the submission and preserves the immutable timestamp. |

| WF-011 | Evaluator changes an evaluation entry. | Old value, new value, actor, timestamp, reason and version are retained. |

| WF-012 | User attempts to directly edit an approved state. | System rejects the unauthorized transition and records the security/business event as appropriate. |

| WF-013 | User attempts to delete a historical procurement record. | System prevents hard deletion where retention/audit rules require preservation. |

| WF-014 | Workflow gate is overridden where policy permits. | System requires authorized override, reason and audit record. |





| Role | Name | Signature / Approval | Date |

| --- | --- | --- | --- |

| Product Owner / HoPE Designate |  |  |  |

| BAC Secretariat / Process Owner |  |  |  |

| Planning / Budget Representative |  |  |  |

| Technical Lead / System Architect |  |  |  |

| QA / UAT Representative |  |  |  |


