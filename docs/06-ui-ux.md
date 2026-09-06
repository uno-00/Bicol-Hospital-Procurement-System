BICOL REGIONAL HOSPITAL AND MEDICAL CENTER

PROCUREMENT MANAGEMENT SYSTEM (BPMS)

06 — UI/UX & SCREEN SPECIFICATION

Internal Workspace, Supplier Portal, Public Transparency, Navigation, Screens, Forms, States, and Accessibility

This document converts the supplied BPMS blueprint and preceding requirements/architecture documents into a screen and interaction baseline. It does not define final visual branding or legally exact form layouts; official forms and agency-specific approval screens require validation.

# Document Contents

UI/UX Purpose and Principles

User Experience Surfaces

Navigation and Information Architecture

Global Application Shell

Design System Baseline

Authentication and Account Screens

Role-Based Dashboards

Planning Screens

PPMP and APP Screens

Budget Allocation Screens

Purchase Request and CAF Screens

Procurement Activity Screens

Procurement Calendar Screens

BAC and MYCA Screens

Supplier Portal Screens

Bidding and Secure Bid Screens

Evaluation and Ranking Screens

Award, Contract and NTP Screens

Documents and Versioning Screens

Workflow and Approval Screens

Notifications

Reports and Audit Screens

Administration and Reference Data

Public Transparency Screens

Common Form Behavior

Common Table Behavior

Accessibility Requirements

Security and Confidentiality UX

Responsive and Device Behavior

Loading, Empty, Error and Confirmation States

UI/API/Permission Traceability

Screen Acceptance Criteria

Items Requiring Validation

# 1. UI/UX Purpose and Principles

The BPMS interface must communicate a controlled procurement lifecycle rather than present unrelated CRUD pages. Users should always understand where a record is in its workflow, what action is available, what evidence is required, who owns the next step, and what will be recorded in the audit trail.

Workflow-first: screens expose permitted actions based on current state and authority.

Traceability-first: downstream records visibly link to their upstream planning, funding and procurement sources.

Permission-first: unavailable actions are not presented as executable controls.

Evidence-first: required documents, approvals and decisions are visible at the relevant stage.

Human decision points remain explicit; recommendations are visually distinguished from approvals.

Approved artifacts are read-only; corrections use controlled revision/version actions.

Sensitive/sealed content uses stronger visual and interaction controls.

Forms minimize manual re-entry by inheriting authoritative upstream values where appropriate.

Tables support filtering, sorting, pagination and clear status indicators without hiding authorization boundaries.

Accessibility and keyboard operation are requirements, not optional polish.

# 2. User Experience Surfaces

The blueprint defines three surfaces and specifically requires protected separation between public procurement information and confidential procurement/bid data.

# 3. Navigation and Information Architecture

Navigation is permission- and module-aware. Disabled modules should not expose active workflows; direct URL access must still be denied server-side.

# 4. Global Application Shell

# 5. Design System Baseline

# 6. Authentication and Account Screens

# 7. Role-Based Dashboards

Dashboards show actionable work and authorized data only; they are not alternative sources of transactional truth.

# 8. Planning Screens

# 9. PPMP and APP Screens

# 10. Budget Allocation Screens

# 11. Purchase Request and CAF Screens

The blueprint requires a PR to select an approved PPMP item and a CAF before procurement begins. These should be prominent UI gates rather than hidden validation messages.

# 12. Procurement Activity Screens

# 13. Procurement Calendar Screens

# 14. BAC and MYCA Screens

# 15. Supplier Portal Screens

General supplier registration is not displayed as automatic eligibility for every procurement. Procurement-specific requirements must remain visible and distinct.

# 16. Bidding and Secure Bid Screens

Before authorized opening, the UI must not display sealed bid amounts or confidential bid files even to administrators who otherwise have broad system permissions.

# 17. Evaluation and Ranking Screens

# 18. Award, Contract and NTP Screens

# 19. Documents and Versioning Screens

Approved document versions are visibly locked.

Correction creates a new version and records reason.

Restricted documents show classification and access warning.

File failures provide safe actionable error messages without exposing internal storage details.

# 20. Workflow and Approval Screens

# 21. Notifications

Notifications should point users to the authoritative record/action rather than reproduce sensitive procurement content in insecure channels.

# 22. Reports and Audit Screens

# 23. Administration and Reference Data

# 24. Public Transparency Screens

The public surface must never expose sealed bids, confidential evaluator information, protected personal data or other restricted content. It is off by default until enabled and approved.

# 25. Common Form Behavior

Show record state and whether the form is draft, submitted, approved, returned or locked.

Prepopulate inherited upstream values and identify them as inherited/authoritative.

Do not allow client-side edits to protected inherited fields.

Show required documents before final submission.

Validate both client-side for usability and server-side for authority.

On failed submission, preserve safe user-entered values without duplicating a material command.

Require reason/comments for configured returns, cancellations, overrides and material corrections.

Use confirmation for irreversible or high-impact actions.

After successful action, navigate to the authoritative record state and show the resulting audit/workflow event.

# 26. Common Table Behavior

Server-side filtering and authorization.

Visible state/status, owner/office and relevant business number.

Whitelisted sorting/filtering.

Pagination for large collections.

Bulk actions only where explicitly designed and safely authorized.

Export only through authorized report/export actions.

Never use UI filtering as the only security boundary.

Restricted records should not leak through counts, autocomplete, search suggestions or error messages.

# 27. Accessibility Requirements

Keyboard-operable navigation and actions.

Visible focus states.

Semantic labels for inputs and controls.

Error messages associated with fields and understandable without color.

Status conveyed through text/icon plus any visual treatment.

Accessible modal focus management.

Readable contrast and scalable text.

Tables have accessible headers and row/action semantics.

Uploads communicate validation errors and completion status to assistive technology.

Forms should support logical tab order and meaningful page titles.

# 28. Security and Confidentiality UX

Never display sealed bid amounts before authorized opening.

Do not expose confidential files in generic document lists.

Mask or omit sensitive data where the user does not need it.

Show explicit security warnings before sensitive actions such as bid opening or gate override.

Require re-authentication/step-up controls if mandated for high-risk actions.

Do not place sensitive bid/document content in notifications, URLs or browser-visible query strings.

Prevent cross-supplier access to another supplier's submission.

Audit high-risk document access and material actions as configured.

# 29. Responsive and Device Behavior

Desktop-first for internal procurement operations because workflows and tables are information-dense.

Responsive layouts for supplier/public screens and essential internal tasks.

Do not make critical approval actions inaccessible on supported screen sizes.

Complex evaluation and secure bid-opening workflows should have tested desktop layouts.

Printing must be supported for official CAF and configured official forms/reports.

# 30. Loading, Empty, Error and Confirmation States

# 31. UI/API/Permission Traceability

Every implemented screen should be traceable to the preceding Functional Requirements, DDD/API documents and the relevant workflow/state model.

# 32. Screen Acceptance Criteria

# 33. Items Requiring Validation

Final BRHMC branding, logo, typography and color palette.

Exact official form layouts and print specifications.

Exact dashboard KPIs and management preferences.

Final role-specific menu visibility and office-scope behavior.

Whether SMS/email/in-app notifications are enabled and which messages are permitted.

Exact supplier registration fields and document checklist.

Exact public transparency data fields and publication policy.

Exact accessibility standard/target adopted by BRHMC.

Mobile/tablet support expectations for each role.

Final report export formats and print requirements.

Whether electronic/digital signatures or external signing services are used.

# Document Control

Source basis: supplied BRHMC Procurement Documentation.pdf, RA12009 Procurement Management System Blueprint, and preceding BPMS documents 01–05. Final screen behavior must follow validated BRHMC processes, permissions, official forms and approved legal/policy configuration.



| Field | Value |

| --- | --- |

| Procuring Entity | Bicol Regional Hospital and Medical Center (BRHMC) |

| System | Procurement Management System (BPMS) |

| Architecture | DDD + Modular Monolith |

| Frontend | Next.js + TypeScript |

| Backend | Laravel 13 |

| Database | MySQL |

| API | REST |

| Primary Users | Internal procurement users, suppliers/bidders, authorized public users |

| Version | 1.0 |

| Date | 03 September 2026 |

| Status | UI/UX Baseline — for BRHMC validation |





| Surface | Primary Audience | Purpose | Default Exposure |

| --- | --- | --- | --- |

| Internal Workspace | BRHMC internal users | Planning, budget, procurement, BAC, contracts, reports and administration | Authenticated |

| Supplier Portal | Suppliers/Bidders | Registration, documents, opportunities, participation, bid submission and notices | Authenticated supplier + public entry points |

| Public Transparency Portal | Public/observers | Legally public procurement opportunities and disclosures | Off by default; enabled only when approved |





| Primary Navigation | Key Areas |

| --- | --- |

| Dashboard | My Tasks, deadlines, alerts, recent activity, exceptions |

| Planning | Budget Calls, Project Proposals, Ranking, PPMP, APP |

| Budget | GAA/Funds, Allocations, Balance/Utilization, Funding Checks |

| Procurement | Purchase Requests, CAF, Procurement Activities, Calendar, Opportunities |

| BAC | Committees, Members, TWG, Activities, Resolutions, MYCA |

| Suppliers | Supplier Directory, Registrations, Documents, Eligibility |

| Bidding | Opportunities, Bid Opening, Evaluations, Rankings, Post-Qualification, Protests |

| Contracts | Awards, Contracts, NTP, Implementation, Inspection, Acceptance, Payments |

| Documents | My Documents, Required Documents, Versions, Access History |

| Reports | Operational Reports, Compliance, Dashboards, Audit Views |

| Administration | Users, Roles, Permissions, Offices, Reference Data, Policy Versions, Forms |





| Element | Behavior |

| --- | --- |

| Header | Agency/system identity, current user, notifications, help/context link, logout. |

| Sidebar | Permission-aware navigation; collapsible on smaller screens. |

| Breadcrumbs | Show module → record → current subview. |

| Record header | Business number, title, state, office/scope, version and primary permitted action. |

| Workflow banner | Current state, next responsible role/office, deadlines and gate summary. |

| Audit indicator | Shows that material changes are recorded; opens authorized history. |

| Document panel | Required/submitted/approved versions and status. |

| Related records | Upstream/downstream lineage links. |

| Action bar | Only current authorized actions; destructive actions require confirmation/reason. |





| Component | Requirement |

| --- | --- |

| Typography | Clear hierarchy; readable body text; no information conveyed by size alone. |

| Status badges | Consistent semantic labels plus text; never color-only. |

| Buttons | Primary action, secondary action, safe destructive action; disabled when unavailable. |

| Forms | Labels, required indicators, helper text, inline validation and server-error handling. |

| Tables | Sticky headers where useful, column labels, pagination and accessible row actions. |

| Modals | Reserved for confirmations, focused short tasks and warnings; not for large workflows. |

| Drawers | Optional for supporting context without losing workflow page. |

| Timeline | Used for workflow transitions, procurement calendar and audit history. |

| File controls | Show document type, version, status, size, uploader and timestamp; downloads are authorized. |

| Notifications | Persistent in-app notification center plus configured delivery channels. |





| Screen ID | Screen | Purpose / Main Controls |

| --- | --- | --- |

| AUTH-01 | Internal Login | Email/username, password, MFA where enabled, sign in, recovery. |

| AUTH-02 | Supplier Login | Supplier account authentication; separate supplier boundary. |

| AUTH-03 | Supplier Registration | Company/account registration and verification. |

| AUTH-04 | MFA Setup | Enroll/verify MFA if enabled. |

| AUTH-05 | Account Profile | Allowed profile fields; identity changes subject to policy. |

| AUTH-06 | Session/Security | Recent sessions/security actions where supported. |

| AUTH-07 | Access Denied | Explain insufficient permission without leaking restricted record details. |





| Screen ID | Dashboard | Primary Content |

| --- | --- | --- |

| DASH-01 | End-User Dashboard | Draft/submitted proposals, PPMP items, PRs, required actions, deadlines. |

| DASH-02 | Division Head Dashboard | Division submissions, pending endorsements, allocations, PR/implementation overview. |

| DASH-03 | Planning Dashboard | Budget call progress, proposal consolidation, ranking, PPMP/APP progress. |

| DASH-04 | Budget Dashboard | Funds, allocations, availability, funding checks, CAF queue. |

| DASH-05 | BAC Secretariat Dashboard | Procurement pipeline, calendars, postings, bid activities, pending actions. |

| DASH-06 | BAC/Chair Dashboard | Proceedings, decisions, evaluation outputs, recommendations awaiting action. |

| DASH-07 | HoPE Dashboard | Decisions requiring HoPE action, project selection, APP, award/NTP approvals. |

| DASH-08 | Supplier Dashboard | Profile/document validity, opportunities, participations, bids and notices. |

| DASH-09 | Audit/Compliance Dashboard | Authorized audit trail, exceptions, overdue gates, reports. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| PLAN-01 | Budget Call List | Fiscal year, status, open/close dates, office scope, progress. |

| PLAN-02 | Budget Call Detail | Call rules/configuration, submissions, timeline, audit. |

| PLAN-03 | Project Proposal List | Filters by FY, office, state, amount, priority and owner. |

| PLAN-04 | Project Proposal Wizard | Needs, title, scope, amount, HGDG, market scoping, TOR/specs, WFP and supporting docs. |

| PLAN-05 | Proposal Detail | Summary, workflow, documents, lineage, decisions and audit. |

| PLAN-06 | Project Ranking | Ranking criteria/configuration, eligible projects, scores/ranks, exceptions. |

| PLAN-07 | HoPE Selection | Ranked projects, recommendations, selection decision, reason and confirmation. |

| PLAN-08 | Planning Consolidation | Division proposals and consolidated planning views. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| PLAN-09 | PPMP Workspace | Draft/version status, division scope, eligible proposal/line items. |

| PLAN-10 | PPMP Item Editor | Description, quantity, amount, category, timing, source proposal and validation. |

| PLAN-11 | PPMP Revision | Create controlled revision with reason; show before/after. |

| PLAN-12 | Indicative APP | Consolidated items, inclusion status, totals, version and approval. |

| PLAN-13 | Final APP | Fund-linked items, approvals, version, publication/readiness indicators. |

| PLAN-14 | Supplemental PPMP/APP | Controlled supplemental workflow where enabled. |

| PLAN-15 | APP Item Traceability | PPMP → proposal → budget → procurement readiness links. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| BUD-01 | Fund/GAA List | Fiscal year, source, total amount, status. |

| BUD-02 | Fund Detail | Source, amount, allocations, balances and related planning records. |

| BUD-03 | Division Allocation | Allocate/revise authorized funds with validation and approval. |

| BUD-04 | Allocation Review | Compare requested, allocated and available amounts. |

| BUD-05 | Funding Validation | Show checked amount, available amount, result and evidence. |

| BUD-06 | Utilization Dashboard | Authorized utilization and remaining balance views. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| PROC-01 | PR List | Filters by division, state, FY, PPMP/APP, amount, requester. |

| PROC-02 | PR Wizard | Select approved PPMP item first; inherit authoritative fields; enter request-specific details. |

| PROC-03 | PR Review | Validation summary, funding/APP gates, documents, routing and audit. |

| PROC-04 | PR Detail | Line items, source lineage, workflow, CAF, procurement activity and documents. |

| PROC-05 | CAF Preparation | Show certified amount, source, request details and required fields. |

| PROC-06 | CAF Preview/Print | Official printable layout with numbering and locked amount after issuance. |

| PROC-07 | CAF History | Issuance, revisions/supersession and audit evidence. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| PROC-08 | Procurement List | Procurement number, PR, mode, state, responsible unit, deadline. |

| PROC-09 | Procurement Workspace | Lifecycle timeline, gates, calendar, documents, decisions and current task. |

| PROC-10 | Mode Determination | Show recommendation separately from human selection/approval; capture reason. |

| PROC-11 | Method-Specific Checklist | Required stages/documents based on configured procurement mode. |

| PROC-12 | Posting/Invitation | Opportunity content, publication channels/status, dates and attachments. |

| PROC-13 | Clarifications | Questions, answers, responsible officer, timestamps. |

| PROC-14 | Bid Bulletin | Numbering, amendment content, material flag, revised deadline and posting. |

| PROC-15 | Procurement Exceptions | Failed bidding, cancellation, protest/suspension, disqualification and other configured exceptions. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| CAL-01 | Calendar List | All procurement calendars by FY, office, mode, state. |

| CAL-02 | Calendar Detail | Single authoritative per-procurement planned/actual date view. |

| CAL-03 | Event Editor | Event type, planned date, deadline, actual date, status and reason. |

| CAL-04 | Calendar Change History | Versioned changes and causes, including material bulletin deadline changes. |

| CAL-05 | Calendar Dashboard | Upcoming deadlines, overdue events, bottlenecks. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| BAC-01 | Committee Setup | Committee members, roles, effective dates. |

| BAC-02 | TWG Assignment | Assign authorized evaluators and record scope. |

| BAC-03 | BAC Activity | Meeting/proceeding type, attendees, agenda, minutes and linked procurement. |

| BAC-04 | Resolution | Draft/review/approve resolution with document/version linkage. |

| BAC-05 | MYCA Request | Submission, status, evidence, validity and authority reference. |

| BAC-06 | MYCA Validation | Validity window, applicable scope and gate result. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| SUP-01 | Supplier Dashboard | Profile state, document expiry, active opportunities, submissions, notices. |

| SUP-02 | Company Profile | Legal identity, contact information and required registration details. |

| SUP-03 | Supplier Documents | Upload, type, expiry, validation state and correction requests. |

| SUP-04 | Opportunity Search | Public/eligible opportunities, filters, dates, mode and status. |

| SUP-05 | Opportunity Detail | Bid documents, bulletins, clarifications, deadlines and participation. |

| SUP-06 | Participation | Procurement-specific participation/eligibility information. |

| SUP-07 | Bid Submission Wizard | Upload required bid documents, capture required declarations and final submission. |

| SUP-08 | Submission Receipt | Submission timestamp, receipt/reference and cryptographic hash where applicable. |

| SUP-09 | Notices | Supplier notices and status changes. |

| SUP-10 | Document Correction | Secretariat return reason and resubmission flow. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| BID-01 | Bid Opportunity Workspace | Opportunity status, deadline, participants, bulletins and controls. |

| BID-02 | Bid Submission Monitor | Authorized staff see submission metadata without exposing sealed content prematurely. |

| BID-03 | Secure Opening Preparation | Opening time, authorization, quorum, observers and required controls. |

| BID-04 | Bid Opening | Controlled opening action, recorded time, authorized users, observer sign-in and evidence. |

| BID-05 | Opening Record | Immutable/controlled opening record, submitted bids and opening results. |

| BID-06 | Bid Security | Bid security records and validation. |

| BID-07 | Bid Access | After authorized opening only; evaluators receive access appropriate to assignment. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| EVAL-01 | Evaluation Assignment | Assigned evaluators, scope, conflict declarations and deadlines. |

| EVAL-02 | Technical Evaluation | Criteria, evidence, pass/fail or score, comments and attachments. |

| EVAL-03 | Financial Evaluation | Authorized financial fields, calculations and findings. |

| EVAL-04 | Bid Abstract | Authorized abstract after opening; source/version indicators. |

| EVAL-05 | Ranking | Ranked bidders, eligibility state and evaluation evidence. |

| EVAL-06 | Post-Qualification | Checklist, findings, documents, pass/fail and next-ranked fallback workflow. |

| EVAL-07 | Protest/MR | Filing, status, suspension indicator, resolution and restart controls. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| AWD-01 | Award Recommendation | Winning bidder, ranking evidence, post-qualification and recommendation. |

| AWD-02 | Award Approval | Authorized decision, reason/notes and required gates. |

| AWD-03 | Notice of Award | Generate/preview official artifact, version and issuance. |

| CON-01 | Contract Workspace | Award, supplier, amount, versions, signatures, milestones, documents. |

| CON-02 | Contract Version | Draft/version comparison, approvals and signed artifact. |

| CON-03 | Signature Ladder | Contractor → Witness → HoPE or configured authority sequence. |

| CON-04 | Performance Security | Submission, amount, validity and validation. |

| NTP-01 | NTP Preparation | Validate signed contract and required gates. |

| NTP-02 | NTP Issue | Number, issue date, recipient, official artifact and confirmation. |

| NTP-03 | Implementation | NTP-started clock, milestones, delivery, inspection, acceptance and payment tracking. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| DOC-01 | Document Panel | Required/submitted/approved documents by stage. |

| DOC-02 | Upload | Type, metadata, classification, file validation and upload. |

| DOC-03 | Version History | Version list, status, creator, timestamp, reason and supersession. |

| DOC-04 | Document Preview | Authorized preview/download only. |

| DOC-05 | Access History | Authorized users see sensitive access events. |

| DOC-06 | Required Documents | Checklist driven by configured stage/mode requirements. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| WF-01 | Workflow Timeline | Current state, completed transitions, actor, timestamp, next step. |

| WF-02 | Approval Queue | Items requiring current user's authorized action. |

| WF-03 | Approval Review | Record summary, gates, documents, comments/reason and approve/return/reject controls as authorized. |

| WF-04 | Gate Summary | Pass/warn/block results, policy version and override availability if authorized. |

| WF-05 | Override Dialog | Explicit permission, reason, warning and audit confirmation. |

| WF-06 | Exception/Suspension | Reason, start/end, authority and resume conditions. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| NOTIF-01 | Notification Center | Unread/read notifications, priority, source record and action link. |

| NOTIF-02 | Notification Preferences | Allowed channels and preferences subject to agency policy. |

| NOTIF-03 | Delivery Status | Authorized staff view delivery attempt/status where required. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| REP-01 | Report Catalog | Authorized report list, description, scope and export options. |

| REP-02 | Report Filters | Fiscal year, office, mode, state, dates and other whitelisted filters. |

| REP-03 | Report Viewer | Paginated results, totals, source timestamp and export. |

| REP-04 | Dashboard/Analytics | Authorized KPIs, procurement pipeline, deadlines, exceptions. |

| REP-05 | Audit Search | Filter by actor, record, action, date, module and event. |

| REP-06 | Audit Detail | Old/new values where permitted, reason, timestamp, hash-chain information. |

| REP-07 | Compliance Exceptions | Failed gates, overdue steps, missing documents and unresolved exceptions. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| ADM-01 | Users | Create/disable/manage users subject to policy. |

| ADM-02 | Roles & Permissions | Permission bundles; never rely on role-name checks. |

| ADM-03 | Office Tree | Organization hierarchy and scopes. |

| ADM-04 | Module Management | Enabled/disabled modules and access behavior. |

| ADM-05 | Legal Policy Versions | Effective dates, source references, active/replaced states. |

| ADM-06 | Rules | Mode, document, approval and timeline rules. |

| ADM-07 | Reference Data | Fiscal years, procurement types/modes, categories and controlled lists. |

| ADM-08 | Form Versions | Official form templates/layout versions and effective dates. |

| ADM-09 | Numbering | Approved numbering schemes and scopes. |

| ADM-10 | Holiday/Calendar | Configured non-working days where used by timeline rules. |





| Screen ID | Screen | Required UX |

| --- | --- | --- |

| PUB-01 | Public Opportunities | Legally public opportunities and key dates. |

| PUB-02 | Opportunity Detail | Public documents, bulletins, clarifications and permitted disclosures. |

| PUB-03 | Public Results | Legally public awards/results/disclosures. |

| PUB-04 | Search | Reference number, title, procurement type, mode and dates. |





| State | UI Requirement |

| --- | --- |

| Loading | Show progress/skeleton without allowing duplicate commands. |

| Empty | Explain why there are no records and show authorized next action. |

| Validation error | Field-level guidance plus summary for complex forms. |

| Business rule failure | Explain failed gate/rule safely and identify required correction/action. |

| Unauthorized | Do not expose protected record details. |

| Conflict | Explain that the record changed; offer refresh/review rather than overwrite. |

| Success | Confirm action and resulting state/reference. |

| Destructive action | Require explicit confirmation and reason where configured. |

| Timeout/network | Allow safe retry with idempotency where the action is material. |

| External integration failure | Show truthful pending/failed state; never claim external completion. |





| Screen Layer | Must Trace To |

| --- | --- |

| Screen | FR-ID / business capability |

| Action button | Use case / API command |

| API command | Permission + policy/gate |

| Record state | Workflow definition |

| Field | Database/domain attribute |

| Document requirement | Document requirement rule |

| Status/decision | Audit event |

| Notification | Workflow/event trigger |

| Report | Authorized report definition |





| ID | Scenario | Expected Result |

| --- | --- | --- |

| UI-001 | End-user opens PR creation. | Approved PPMP items are selectable; free-text bypass is not the normal path. |

| UI-002 | User lacks permission for an approval. | Approval control is absent/disabled and API still denies unauthorized action. |

| UI-003 | PR is returned. | Return reason and correction path are visible. |

| UI-004 | CAF is issued. | Amount and official number are clearly locked; printable artifact is available to authorized user. |

| UI-005 | Mode recommendation appears. | Recommendation is clearly separated from human approval/selection. |

| UI-006 | Bid is sealed. | Amount/confidential files are not visible before authorized opening. |

| UI-007 | Bid opening begins. | Quorum/authorization/observer controls are explicit and confirmation is required. |

| UI-008 | Material bulletin is issued. | Revised deadline and calendar impact are clearly shown. |

| UI-009 | Supplier uploads expired document. | System identifies invalid/expired state and prevents use where required. |

| UI-010 | Contract lacks required signature. | NTP action is unavailable/rejected with clear reason. |

| UI-011 | Approved document correction requested. | New version workflow is shown; old approved version remains available as history. |

| UI-012 | User views audit. | Authorized user can see material history without altering it. |

| UI-013 | Public user opens opportunity. | Only legally public information is shown. |

| UI-014 | Record belongs to another office. | Unauthorized user cannot discover or view it through list, search or direct URL. |





| Role | Name | Signature / Approval | Date |

| --- | --- | --- | --- |

| UX/Product Lead |  |  |  |

| Frontend Lead |  |  |  |

| Backend/Architecture Lead |  |  |  |

| QA/UAT Representative |  |  |  |

| BAC Secretariat / Process Owner |  |  |  |

| BRHMC Approver |  |  |  |


