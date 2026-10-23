# Phase 2 — Status and Remaining Work

Updated 2026-10-20. Phase 3 and the full remaining list: `docs/status/PHASE-3-STATUS.md`. Covers Phase 2, Budget Allocation and Final APP: from recording the fund to a locked Final Consolidated APP. Phase 1 is in `docs/status/PHASE-1-BACKEND-STATUS.md`.

## Where Phase 2 stands

Phase 2 runs on the real backend, and its screens can be connected to it like Phase 1.

| Check | Result |
|---|---|
| Backend tests (SQLite) | 134 passed |
| Budget, Planning, Audit and Security tests on MySQL 8 | 88 passed |
| End-to-end run through the frontend proxy | Phase 1: 53 checks passed. Phase 2: 34 checks passed |
| Frontend build, sample-data mode and both phases on the backend | Both build |

Nobody has clicked through the connected budget screens in a browser yet.

## What was built

- **Funds.** Planning drafts a fund (GAA or income), amends it while nothing is allocated, and records it once the legal basis and allotment are known. Only recorded funds can be allocated.
- **Division allocations.** Planning drafts an allocation that draws on one or more funds, and the Budget Officer confirms it. The person who submitted cannot confirm. A confirmed allocation changes only through a revision with a reason, and the old amounts stay in force until the revision is confirmed.
- **Fund ledger.** Confirming an allocation writes ledger entries while the fund rows are locked. A revision posts only the difference. An allocation can never put more in force than a fund has left, even when two people confirm at the same moment. The ledger is append-only, and the database refuses edits to it.
- **Final PPMP.** The Division Head prepares it from the division's HoPE-selected projects in the locked Indicative APP. Each line is placed on the division's allocated fund of the matching class. Lines can be removed with a reason. Submission and Budget approval check the total and every fund against the division's allocation. An approved version changes only through a revision.
- **Final Consolidated APP.** The BAC Secretariat consolidates it from each division's current approved Final PPMP. The HoPE approves it, and the BAC Secretariat locks it with a content hash. A Final APP whose sources were revised cannot be approved. A new version is refused when nothing has changed. Locked versions are protected by database triggers.
- **Notifications.** In-app notices go to the Budget Officer, the Division Head, the BAC Secretariat and the HoPE at each step.
- **Screens.** Fund, allocation, Final PPMP and Final APP screens read from and write to the backend when connected. Two new buttons appear only in connected mode: "Prepare Final PPMP" and "Start a revision".

A fix found while testing on MySQL: the Phase 2 services had locked office rows, which deadlocked against the separately connected audit trail. They no longer lock office rows. Allocation numbers now come from the concurrency-safe number generator.

## How to run both phases connected

Follow the Phase 1 instructions, and add to `frontend/.env.local`:

```text
NEXT_PUBLIC_BUDGET_SOURCE=api
NEXT_PUBLIC_BUDGET_FY=2027
```

Phase 2 builds on Phase 1 records, so keep `NEXT_PUBLIC_PLANNING_SOURCE=api` as well.

## What still needs to be done

### Decisions only BRHMC can make

1. **Phase 1 items**, listed in the Phase 1 status note:
   - the ranking method;
   - the EPA rules under RA 12009;
   - who may give override confirmations;
   - written confirmation on separation of duties;
   - the missing forms;
   - the proposal, MYCA, eligibility and DBM clarifications.
2. **Supplemental APP:** the legal trigger, who authorises it, and the approval path. Nothing was built for it, because the rules must not be invented.
3. **Over-allocation exceptions:** the path when a division needs more than its allocation, such as amendment, partial funding or reallocation, and who approves each.
4. **Allocation revisions:** who may revise a confirmed allocation, and under what authority. Today the Budget Officer can, with a reason.
5. **Fund classifications and the chart of accounts.** The screens use sample classifications (MOOE, CO, Retained Hospital Income).
6. **Official layouts** for the Final PPMP, the WFP and the APP. The GPPB APP form calls for these columns:
   - Early Procurement Activity;
   - evaluation criteria;
   - procurement strategy;
   - the mode recommended by the BAC;
   - a BAC Chairperson recommendation step.
7. **Procurement mode per line.** The Final PPMP and APP show "For BAC recommendation", because no rule may be invented.

### Building work for Phases 1 and 2

1. **Browser walkthrough** of the connected Phase 1 and 2 screens with each role, then fixes.
2. **Editing Final PPMP lines on screen.** Done: fund, quarter, quantity and unit cost can now be edited on screen.
3. **WFP form rows.** The Final PPMP shows a quarter per line. The full Work and Financial Plan rows (physical targets and amounts per quarter) are not a separate part of the Final PPMP yet.
4. **BAC review step on the Final APP**, if BRHMC wants the BAC Chairperson's recommendation recorded. The GPPB form has a "Recommended by" signature.
5. **Server-side section checks** for proposals (Phase 1).
6. **Settings screens** for the ranking method and EPA (Phase 1).
7. **Notifications and the audit panel.** In connected mode, the bell and the "Audit events (this session)" panels still show sample data.
8. **Step-up confirmation.** Done for connected mode: the password prompt now checks with the server (interim provider; the real second factor is ADR-013).
9. **Smaller Phase 1 gaps:**
   - PPMP line rescheduling;
   - quotation file uploads;
   - supplemental ranking rounds.
10. **Housekeeping:**
    - OpenAPI and TypeScript types;
    - duplicate-request protection;
    - deadline reminders;
    - demo data for the BRHMC review.

### Next phases

1. **Phase 2.5, prerequisites for procurement:**
   - supplier registration;
   - supplier document validation with expiry;
   - supplier eligibility status;
   - MYCA records;
   - BAC and TWG assignments.
2. **Phase 3, procurement.** It is the largest and highest-risk phase:
   - the Purchase Request from an approved Final PPMP line;
   - Purchase Request reservations and CAF commitments on the ledger;
   - the CAF;
   - procurement mode;
   - the calendar;
   - bidding;
   - bid opening;
   - evaluation;
   - post-qualification;
   - award;
   - the contract;
   - the Notice to Proceed.

   **Sealed bidding** waits on BRHMC's decision about who holds the key, along with the quorum and observer rules.
3. **Phases 4 to 6:**
   - the supplier portal;
   - reports;
   - contract implementation, delivery, inspection, payment tracking and close-out.
4. **Go-live readiness:**
   - legal reference data loaded;
   - the delegation matrix;
   - security and penetration testing;
   - signed acceptance tests;
   - backup drills;
   - the Data Protection Officer's sign-off.
