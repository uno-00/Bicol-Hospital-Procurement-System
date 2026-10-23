# Phase 2.5 and Phase 3 — Status and Remaining Work

Updated 2026-10-20. Covers Phase 2.5 (suppliers, BAC and TWG, MYCA) and Phase 3 (Purchase Request through Notice to Proceed). Earlier phases: `docs/status/PHASE-1-BACKEND-STATUS.md` and `docs/status/PHASE-2-STATUS.md`.

**Superseded in part:** Phases 4 to 6 and several items in "Building work" below (meetings, resolutions, suspension, email verification, reminders, OpenAPI, idempotency) are now built. The current remaining-work list is in `docs/status/BACKEND-COMPLETE-STATUS.md`. Section 1 (BRHMC decisions) below still stands.

## Where it stands

The whole procurement path, from a Purchase Request on an approved Final PPMP line to the Notice to Proceed, runs on the backend. It is tested, and it was run end to end as the directory's own people and three registered suppliers.

| Check | Result |
|---|---|
| Backend tests (SQLite) | 144 passed |
| Phase 3 tests on MySQL 8 | 7 passed. The Phase 1 and 2 suites passed on MySQL in the same session |
| End to end through the frontend proxy | Phase 1: 56 checks. Phase 2: 35. Phase 3: 144. All passed |
| Browser walkthrough (headless Chrome, real screens, real backend) | PR created, submitted, endorsed and approved. CAF prepared and issued with the password step-up. Activity opened, mode decided, calendar set, posting recorded, published, bid intake opened. No errors |
| Frontend build, sample data and connected | Both build |

The Phase 3 screens for bidding, award, contract, suppliers and BAC still show sample data. Their backend is complete and tested, but those screens are not connected yet (see "Building work").

## What was built

**Phase 2.5**

- **Suppliers.** Suppliers register through their own sign-in, which is separate from staff sign-in. They upload documents, which are scanned and versioned and carry validity dates, then submit for review. The BAC Secretariat validates each document and approves, returns or rejects the registration with a reason. The Secretariat also sets eligibility (eligible, suspended or blacklisted) with the reason and the order's reference. Every status change is kept as a permanent event.
- **BAC and TWG.** Committees and members are effective-dated. A change ends the old membership instead of editing it, and platform administrators cannot sit on a committee. TWG members and observers are assigned to each procurement. An evaluator acts only on the procurements they are assigned to.
- **MYCA.** A division requests MYCA for a project flagged as multi-year, and the Division Head endorses it. The Budget Officer then records the issuance with the official evidence and the validity window. BPMS never claims it issued the MYCA. The MYCA gate stops a PR or an activity for that project until a valid MYCA is on record.

**Phase 3**

- **Purchase Request.** A PR can only be raised from a line of the division's current approved Final PPMP that is also in the locked Final APP. The planning details come from that line and cannot be edited on the PR. The total must stay within the line and within the division's remaining allocation. The PR goes from submitted to endorsed (Division Head) to approved (Procurement Unit). Approval reserves the amount on the fund ledger.
- **CAF.** The CAF sits with Budget, as decision register item 4 recommends. The Budget Officer prepares it and issues it after re-entering their password. Issuing numbers the CAF, locks the amount (the database refuses any change), and turns the reservation into a commitment. A correction is a supersession, and cancelling the procurement releases the commitment. The printable output is the structured record only, because the official layout is item 24.
- **Mode.** The system lists the facts it would consider but never picks a mode, because no mode rules are configured. The BAC Chairperson chooses from the configured list of modes and records a justification.
- **Calendar, postings, bulletins, clarifications.**
  - Every date is in the Calendar of Activities, and a moved date keeps its old value and the reason.
  - Once the opportunity is posted, the deadline and the opening move only by a bid bulletin.
  - Postings are recorded by staff with their reference. BPMS sends nothing to PhilGEPS.
- **Sealed bids.**
  - Bids are encrypted through a vault. The amount column in the database stays empty until the opening, and the database refuses to fill it earlier. The amount never appears in the audit trail.
  - Bid files are stored encrypted, apart from ordinary documents.
  - A late bid is refused, and the attempt is kept.
  - Intake closes only after the deadline.
- **Opening.** Before the opening, the BAC records attendance, observers and the video reference. The opening requires the quorum and observer rule and the video rule, and the person opening re-enters their password. Opening unseals the bids and writes a hashed opening record, which can only be corrected by a superseding version with a reason.
- **Evaluation.** Completeness, eligibility (confirmed by a person), technical and financial results are kept as versions. A correction needs a reason, and only the assigned TWG records technical and financial results. Then come the Abstract of Bids and the BAC's ranking of the responsive bids. If the top-ranked bidder fails post-qualification, the next-ranked bidder is post-qualified; it never jumps to an award.
- **Protests and award.**
  - An unresolved protest or motion for reconsideration blocks the recommendation, the award, the Notice of Award and the Notice to Proceed. This is enforced by the system, not just shown.
  - The BAC records its resolution, and the conflict-of-interest check is recorded by a person.
  - The HoPE approves with a password re-entry. The HoPE cannot be the person who recommended, and funding, the conflict check and supplier eligibility are checked first.
  - The Notice of Award waits on the EPA confirmation.
- **Contract and NTP.**
  - The contract is created from the awarded bid and goes through legal review. Signatures follow the configured order. Once fully signed, the contract is hashed and locked.
  - The performance security is recorded and validated.
  - The HoPE issues the Notice to Proceed with a password re-entry. The activity is then closed.
- **Step-up re-authentication.** High-risk actions now require it everywhere: issuing the CAF, opening bids, reading opened bids, approving the award, issuing the NTP, and gate overrides. Overrides include the Phase 1 EPA confirmation.
  - Locally, the user re-enters their password, and the screens' password prompt now checks it on the server.
  - In production this stays off until BRHMC chooses the second factor (ADR-013).
- **Screens connected (opt-in).** Purchase Requests, CAFs, the ledger and the procurement activity up to bid intake are connected. Final PPMP lines can now be edited on screen (Phase 2 gap).

Fixes found while testing:

- times entered in Manila time were stored eight hours off;
- supplier actions in a history showed a staff member's name;
- a foreign key name exceeded MySQL's 64-character limit;
- the tests now ignore a developer's local `.env`.

## How to run it connected

Follow the Phase 1 and 2 notes. Then add:

- in `backend/.env`, for local and acceptance environments only:
  ```text
  STEP_UP_PROVIDER=password_reconfirm
  BID_KEY_CUSTODY=local_test
  ```
- in `frontend/.env.local`:
  ```text
  NEXT_PUBLIC_PROCUREMENT_SOURCE=api
  ```

Several gates block until BRHMC's rules are configured: the procurement modes, required supplier documents, quorum, video, evaluation method, signature ladder and EPA. To try the full path, load clearly labelled test configuration first. Test values must never reach production.

---

# Everything that still needs to be done

## 1. Decisions only BRHMC can make

Each of these blocks a step. The system enforces the step as soon as the answer is loaded. Nothing below was guessed.

**Blocking Phase 3 steps**

1. **Who holds the sealed-bid key** (decision register item 3). One server-held key, or shares split among BAC members. Until then, no real bid can be accepted. The `local_test` custody is for development only and is refused in production.
2. **Opening quorum and observers** (item 7) and **whether the opening video is required** (item 6). The opening is blocked until both are configured.
3. **Procurement modes and their legal conditions** (item 12, questions A4). These are needed before any mode can be chosen. They are also needed for any automatic recommendation.
4. **Evaluation and ranking method** (FR-BID-007). Ranking is blocked until it is configured and legally validated.
5. **What EPA means and checks** (item 1). It blocks Indicative APP approval and the Notice of Award, and is then confirmed by override until the rule is defined.
6. **Required supplier documents** (questions A9). No supplier can be approved or bid until the list is loaded. Also needed: what happens when a document expires (block, warn, or nothing).
7. **Contract signature order and acceptable e-signature evidence** (items 11 and 15, questions D1 and D2).
8. **Protest and motion for reconsideration procedure**: periods, who decides, and what is suspended (questions A8).
9. **What follows a failed procurement** (questions A7). Failure is recorded; the next procedure is not.
10. **Official layouts** (item 24): CAF, Notice of Award, contract, Notice to Proceed, Abstract of Bids, plus the APP, PPMP and WFP from Phase 2.
11. **Performance security, bid security and any amounts or day counts set by law** (item 12, item 13 for the working-day calendar). None are computed; people record them.
12. **Conflict-of-interest and beneficial-ownership check content** (FR-BID-011).
13. **MYCA required fields and the two MYCA gate definitions** (items 26–27).
14. **Who may release a CAF commitment** after a failed or cancelled procurement (questions B4). Today it is released automatically on cancellation, and not on failure.

**Technical choices made by following the register's recommendation (confirm or change)**

15. The CAF is in the Budget context (item 4), and the award is in the Bidding context (item 9).
16. A supplier account can sign in before approval, to complete its documents; it cannot bid until approved.

**From Phases 1 and 2 (still open)**

17. Ranking method, override authority, and written confirmation on separation of duties.
18. Missing forms, plus the proposal, MYCA, eligibility and DBM clarifications.
19. Supplemental APP trigger, authority and approval path.
20. Over-allocation exceptions, allocation revision authority, fund classes and the chart of accounts.
21. The BAC Chairperson's recommendation step on the Final APP.

**Before production (decision register Part 2, items 10–25)**

22. Office hierarchy and visibility; the delegation and separation-of-duties matrix.
23. All legal reference data with sources and dates.
24. Holiday calendar; PhilGEPS and DBM integration status; e-signature approach; records retention and backups.
25. Storage vendor; accessibility target; performance targets; legacy data; notification channels; reporting infrastructure; transparency portal scope; data privacy rules.
26. The second factor for step-up (ADR-013).

## 2. Building work on Phases 1 to 3

1. **Connect the remaining Phase 3 screens.** The opening, evaluation, post-qualification, protests, award, contract, supplier review and BAC/MYCA screens still use sample data. Their backend endpoints are complete and tested. Each screen needs the same treatment as Phase 3A: read the backend records, send its actions, and drop the sample-data rules.
2. **The supplier portal screens for bidding.** Suppliers can register, upload, submit for review, see opportunities, bid, withdraw and see receipts through the API. The portal screens are not connected (this is Phase 4 work, but bid submission is needed to finish Phase 3 in the browser).
3. **Browser walkthrough of Phases 1 and 2** with every role. A harness now exists: it drove the Phase 3A flow above. Run it over the planning and budget screens.
4. **Sample-data rules to review.** These exist only in sample mode and are not confirmed rules:
   - at least three quotations per PR;
   - a 6 to 10 digit PhilGEPS reference;
   - a "standard timeline" of day counts for the calendar;
   - sample mode thresholds.

   They are switched off when connected. Confirm, replace or remove them.
5. **Meetings, minutes, BAC resolutions as documents, and conflict-of-interest declarations per TWG assignment.** The screens have them on sample data; the backend records the award resolution only.
6. **Suspend and resume** an activity outside a protest (the permissions exist; there is no general suspension yet).
7. **Withdrawn bid replacement and bid modification** before the deadline. A supplier can withdraw and bid again; there is no modification flow.
8. **Supplier email verification, password reset, and account approval** by identity staff.
9. **Expiry reminders** for supplier documents, MYCA validity and calendar deadlines (the deadline reminder foundation exists).
10. **Notifications and the audit panel in connected mode.** The bell and the "this session" audit panel still show sample data.
11. **Section checks on the server** for proposals; settings screens for the ranking, EPA and Phase 3 policies; PPMP line rescheduling; quotation file uploads; supplemental ranking rounds (Phase 1).
12. **WFP form rows** in the Final PPMP (waiting on the official layout).
13. **Housekeeping:**
    - OpenAPI and TypeScript types;
    - duplicate-request protection on commands;
    - demo data for the BRHMC review;
    - the old `window.location` redirect warning.

## 3. Later phases

1. **Phase 4, supplier portal (remainder):**
   - public opportunity listing;
   - the participation workflow;
   - clarifications asked through the portal;
   - notices;
   - the profile correction loop on screen.
2. **Phase 5, reports:**
   - the catalogue;
   - operational, budget, compliance and audit reports;
   - exports;
   - a record of who ran each report.
3. **Phase 6, related modules:**
   - contract milestones, deliveries, inspection and acceptance;
   - variations;
   - payment tracking (never claiming a disbursement);
   - close-out;
   - supplier performance ratings;
   - the remainder of BAC and MYCA.
4. **Go-live readiness:**
   - legal reference data loaded with sources;
   - the delegation matrix;
   - the second factor;
   - sealed-bid key custody in production;
   - security and penetration testing;
   - signed acceptance tests;
   - backup and restore drills;
   - the Data Protection Officer's sign-off.
