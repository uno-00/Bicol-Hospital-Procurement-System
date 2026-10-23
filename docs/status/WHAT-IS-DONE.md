# BPMS — What Is Done

Status as of 2026-10-20. This lists what is built and tested. What remains (BRHMC decisions, frontend connection and go-live work) is in `docs/status/BACKEND-COMPLETE-STATUS.md`.

## Test results (2026-10-20, backend completion pass)

| Check | Result |
|---|---|
| Backend automated tests on SQLite | 197 passed (one MySQL-only test skipped) |
| The same 197 tests on MySQL 8 | 197 passed |
| End to end over HTTP through the frontend, as the hospital directory's own people and three test suppliers | 331 checks passed (Phase 1: 55, Phase 2: 34, Phase 3: 153, Phases 4–6: 89) |
| Every screen opened in a browser (headless Chrome) as seven roles: HoPE, BAC Secretariat, Budget Officer, COA auditor, Radiology end user, Accountant, Inspector | 343 page loads (49 screens × 7 roles), no errors |
| Acceptance criteria FR-ACC-001 to 020 | Each has a test (`REQUIREMENTS_TRACEABILITY.md`) |
| Route security sweep | Every API route outside the 11 public ones refuses anonymous requests; supplier and staff sessions cannot cross |
| Clicking through the real screens against the real backend | PR created, submitted, endorsed, approved; CAF prepared and issued with password re-entry; procurement activity opened, mode decided, calendar set, posting recorded, published, bid intake opened |
| Frontend typecheck and lint | No errors |
| Frontend production build, connected | Builds |

## Platform (Phase 0)

- Sign-in for staff and a separate sign-in for suppliers. A supplier session can never read staff records.
- Permissions checked on the server for every action, never by role name. Office scope is enforced on the server.
- A platform administrator cannot approve, issue or decide anything in procurement.
- Every status change goes through one workflow engine:
  - permission check;
  - separation of duties;
  - required reasons;
  - gates;
  - one database transaction;
  - an audit entry.
- An append-only audit trail with hash chaining. The database refuses edits and deletions.
- Optimistic locking: two people cannot overwrite each other's changes.
- Concurrency-safe numbering.
- Versioned documents with malware scanning.
- In-app notifications.
- Effective-dated legal policies and reference lists.
- Re-entering the password for high-risk actions ("step-up"). Locally the password is re-checked; production waits for BRHMC's choice of second factor.
- Sign-in limits per account, so colleagues on one hospital network do not lock each other out.

## Phase 1 — Planning and Indicative APP

- Budget Call, with its memorandum, dates and documents. Only one call can be open at a time.
- Project proposals: HGDG, Market Scoping, TOR and WFP sections, discussion, and documents. They are submitted, endorsed by the Division Head and approved by the Budget Officer. A return or rejection needs a reason, and the same person cannot do two of these steps.
- PPMPs at office, division and agency level. Lines are built by the server from approved projects, and a consolidated PPMP changes only by revision.
- BP202 / WFP, versioned. It is fixed once ranking starts.
- Project ranking and HoPE selection, with no shared ranks and a reason for each project left out.
- Indicative APP: built from the selected projects only, then reviewed by Budget, approved by the HoPE with the EPA confirmation, and locked with a content hash.
- DBM package: recorded only with an evidence file. BPMS never claims to have sent anything to DBM.
- The database itself protects HoPE decisions, completed rankings, locked APPs and recorded DBM submissions.

## Phase 2 — Budget Allocation and Final APP

- Funds (GAA or income): drafted, amended until something is allocated from them, then recorded with the legal basis and allotment.
- Division allocations across funds. The Budget Officer confirms them; the person who drafted cannot. A revision needs a reason, and the old amounts stay in force until it is confirmed.
- A fund ledger written under locks, so an allocation can never exceed a fund, even when two people confirm at the same time. The ledger is append-only.
- Final PPMP per division:
  - built from the HoPE-selected projects in the locked Indicative APP;
  - every line is on a fund;
  - the fund, quarter, quantity and unit cost of a line can be edited on screen, and lines can be removed with a reason;
  - it must stay within the allocation in total and per fund;
  - an approved version changes only by revision.
- Final Consolidated APP: built from the current approved Final PPMPs, approved by the HoPE and locked with a hash. It cannot be approved if a source was revised, and a new version is refused when nothing changed.

## Phase 2.5 — Prerequisites for procurement

- **Supplier registration** through the supplier's own sign-in, with:
  - document uploads (scanned, versioned, with validity dates);
  - review by the BAC Secretariat: approve, return or reject with a reason;
  - validation of each document.
- **Supplier eligibility:** eligible, suspended or blacklisted, with the reason and the order's reference. Every change is kept permanently. It is checked when bidding and at award.
- **BAC and TWG committees** with effective-dated membership. A platform administrator cannot be a member.
- **TWG members and observers assigned per procurement.** An evaluator acts only on the procurements they are assigned to.
- **MYCA:** requested for a multi-year project, endorsed, and the issuance recorded with the official evidence and validity. The MYCA gate stops the Purchase Request and the procurement until a valid MYCA is on record.

## Phase 3 — Purchase Request to Notice to Proceed

- **Purchase Request:**
  - raised only from a line of the current approved Final PPMP that is in the locked Final APP;
  - the planning details are inherited and cannot be edited;
  - it must stay within the line and the remaining allocation;
  - submitted, endorsed by the Division Head and approved by the Procurement Unit;
  - approval reserves the amount on the ledger.
- **CAF:**
  - prepared and issued by the Budget Officer with password re-entry;
  - issuing numbers it, locks the amount (the database refuses changes) and turns the reservation into a commitment;
  - a printable record is produced;
  - a correction is a supersession, and cancelling the procurement releases the commitment.
- **Procurement mode:** the system lists the facts but never picks a mode. The BAC Chairperson chooses from the configured list with a written justification.
- **Calendar of Activities:**
  - a moved date keeps its old value and the reason;
  - after posting, the deadline and the opening move only by a bid bulletin;
  - times are stored exactly as entered in Manila time.
- **Postings, bid bulletins and clarifications:**
  - postings are recorded by staff with their reference, and BPMS sends nothing to PhilGEPS;
  - a material bulletin moves the deadline and keeps the old date.
- **Sealed bids:**
  - the amount and files are encrypted;
  - the amount is empty in the database until the opening, and never appears in the audit trail;
  - files are stored apart from ordinary documents;
  - late bids are refused and the attempt is kept;
  - intake closes only after the deadline.
- **Bid opening:**
  - BAC attendance, observers and the video reference are recorded;
  - the quorum and video rules are checked;
  - the person opening re-enters their password;
  - the opening record is hashed and is corrected only by a superseding version with a reason.
- **Evaluation:** completeness, eligibility (confirmed by a person), and technical and financial results, all kept as versions. A correction needs a reason. Then the Abstract of Bids, and the BAC's ranking of responsive bids only.
- **Post-qualification:** if the top-ranked bidder fails, the next-ranked bidder is post-qualified. It never jumps to an award.
- **Protests:** an open protest or motion for reconsideration blocks the recommendation, the award, the Notice of Award and the Notice to Proceed.
- **Award:**
  - the BAC resolution and the conflict-of-interest check are recorded;
  - the HoPE approves with password re-entry, and cannot be the person who recommended;
  - funding and supplier eligibility are checked;
  - the Notice of Award is then issued after the EPA confirmation.
- **Contract:**
  - created from the award and reviewed by Legal;
  - signed in the configured order, then hashed and locked;
  - the performance security is recorded and validated.
- **Notice to Proceed:** issued by the HoPE with password re-entry. The activity is then closed.
- **Cancellation** at any stage, with a reason. It releases the CAF commitment.

## Phase 4 — Supplier portal (backend)

- **Public listing:** opportunities can be browsed without an account. No bids, amounts or bidder names are shown.
- **Account security:**
  - email verification by a one-time code, required before a registration is submitted;
  - password reset that never reveals whether an account exists.
- **Participation:** a supplier joins an opportunity before it can bid or ask a question. Joining checks eligibility and the deadline.
- **Notices:** suppliers receive notices for:
  - registration decisions and returns for correction;
  - bulletins and the bid opening;
  - failure and cancellation;
  - the award, telling the winner and the bidders who were not awarded.
- **Expiry reminders:** sent to the supplier before its documents expire.

## Phase 5 — Reports (backend)

- **Six reports:** procurement pipeline, PPMP vs APP variance, budget utilisation, supplier compliance, audit trail and red flags.
  - Each is gated by its permission and filtered by office scope.
  - Each exports to CSV, XLSX or PDF.
  - Every run is recorded.
- **Dashboards:** an own dashboard and a management dashboard.
- **Search:** by record number, within permission and scope.

## Phase 6 — BAC proceedings and contract implementation (backend)

- **BAC meetings:** attendance and versioned minutes.
- **BAC resolutions:** approved by someone other than the drafter, then frozen with a hash. They can be linked to the award.
- **Conflict-of-interest declarations:** made per assignment.
- **Suspension:** an activity can be suspended and resumed, with a reason.
- **Contract implementation:**
  - milestones and deliveries;
  - inspection, then acceptance;
  - variations kept as contract versions;
  - payment tracking, which never claims a disbursement;
  - close-out and the supplier rating.
- **Inspectors** act only on contracts they are assigned to.

## Screens connected to the backend

When switched on, these screens read and write real backend records:

- **Phase 1:** all screens.
- **Phase 2:** all screens.
- **Phase 3:** all screens, Purchase Request to Notice to Proceed: suppliers, bidding, evaluation, post-qualification, protests, award, contract, BAC and MYCA.
- **Phase 4:** the supplier portal, on its own supplier sign-in.
- **Phase 5:** reports and exports, run history, dashboards, search, and the notifications bell.
- **Phase 6:** BAC meetings, minutes, resolutions and declarations; contract implementation from milestones to close-out and rating.
- **Password re-entry:** the prompt in the screens is checked by the server.
- **Clock:** the screens use the real date.

Without the switches, every screen runs on the built-in sample data, as before. The administration screens (users, roles, notification delivery log) still use sample data in both modes. What is not backed yet is listed in `docs/status/BACKEND-COMPLETE-STATUS.md` section 2.

## Running it

- Backend on <http://127.0.0.1:8000>.
- Frontend on <http://127.0.0.1:3000>. Sign in with any directory account; the password is `password`.
- The running copy uses the `bpms_e2e` database. It holds one procurement taken all the way from Budget Call through contract close-out and rating, made through the real system by the directory's people and three test suppliers. The rule values the open BRHMC decisions need are loaded as clearly labelled test configuration.
- Run instructions: `docs/status/BACKEND-COMPLETE-STATUS.md`, and per phase `docs/status/PHASE-1-BACKEND-STATUS.md`, `docs/status/PHASE-2-STATUS.md`, `docs/status/PHASE-3-STATUS.md`.
