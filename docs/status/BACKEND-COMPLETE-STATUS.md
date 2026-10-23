# Backend Completion — Status and Remaining Work

Updated 2026-10-23 (branch `backend-complete`). Earlier notes: `docs/status/PHASE-1-BACKEND-STATUS.md`, `docs/status/PHASE-2-STATUS.md`, `docs/status/PHASE-3-STATUS.md`. This note replaces the remaining-work list in the Phase 3 note.

## Where it stands

The backend now covers every phase in the build order, Phase 0 through Phase 6. Steps that depend on a BRHMC decision are built, but they stay blocked until that decision is loaded as configuration (section 1 below). Nothing was guessed.

| Check | Result |
|---|---|
| Backend tests, SQLite | 202 passed (one MySQL-only test skipped) |
| The same tests on MySQL 8 | 203 passed, none skipped |
| End to end over HTTP through the frontend, as the directory's own people and three test suppliers | 331 checks passed. Phase 1: 55. Phase 2: 34. Phase 3: 153. Phases 4–6: 89 |
| Every screen opened in headless Chrome as seven roles (HoPE, BAC Secretariat, Budget, COA auditor, Radiology end user, Accountant, Inspector), connected mode, 2026-10-23 | 406 page loads (58 pages × 7 roles), no errors. The only flag is the supplier-session check on the public and supplier sign-in pages, which answers 401 when no supplier is signed in, as intended |
| Frontend typecheck, lint, production build (sample-data and connected modes) | No errors (4 old lint warnings) |
| Dependency audits | `composer audit` and `npm audit` clean. Next.js 16.3.4 had a critical advisory (remote code execution in `next/og`) and others; upgraded to 16.3.8, with `sharp` 0.35.5 and `source-map-js` 1.2.2 |
| Audit chain on the e2e database | `audit:verify-chain` verified all 191 events |
| Acceptance criteria FR-ACC-001 to 020 | Each mapped to a test in `REQUIREMENTS_TRACEABILITY.md` |
| API routes | Every route outside the public list of 11 refuses an anonymous request. A supplier session never reaches a staff route, and a staff session never reaches a supplier route (`RouteSecuritySweepTest`) |
| OpenAPI | `docs/api/openapi.json`, 196 paths, generated with `php artisan api:openapi --output=../docs/api/openapi.json` |

Every Phase 1 to 6 screen now runs on the backend when the switches are on (section 2, connected 2026-10-23 and tested by clicking through the real screens). The administration screens still use sample data.

## What was built in this pass

**Phase 4: supplier portal**

- Public opportunity list and detail, with no sign-in. It shows public fields only: no bids, no amounts, no bidder names, and clarifications without the name of whoever asked.
- Email verification by a single-use code (24 hours). A registration cannot be submitted until the email is verified (`SUPPLIER_REQUIRE_VERIFIED_EMAIL`, on by default).
- Password reset (1 hour). The response never reveals whether an account exists, and a reset signs the account out everywhere.
- Codes are stored only as SHA-256 hashes.
- Participation: a supplier joins an opportunity before bidding or asking a question. Joining checks eligibility and the deadline.
- Clarification questions asked through the portal.
- Supplier notices: own notices only, marked read. They are sent for:
  - registration decisions and returns for correction;
  - bulletins and the bid opening;
  - failure and cancellation;
  - the Notice of Award, telling the winner it won and every other bidder that it was not awarded.

**Phase 5: reports, dashboards, search**

- Six reports: procurement pipeline, PPMP vs APP variance, budget utilisation, supplier compliance, audit trail, and red flags.
- Each report is listed and run only with its permission, and filtered by the runner's office scope.
- Exports to CSV, XLSX and PDF:
  - CSV cells cannot inject spreadsheet formulas;
  - the PDF has remote content off and is marked "Official layout pending validation".
- Every run is recorded in `report_runs` and the audit trail.
- Own dashboard (queue and counts) and a management dashboard.
- Search by record number, within permission and office scope.

**Phase 6: BAC proceedings and contract implementation**

- BAC meetings, in this order: scheduled, attendance recorded, held or cancelled, then minutes. Minutes are versioned, and a correction needs a reason.
- BAC resolutions:
  - drafted, then submitted;
  - approved by someone other than the submitter;
  - then frozen with a hash.
  - An award can be tied to an approved "recommend award" resolution of the same activity.
- Conflict-of-interest declarations: each person assigned to a procurement declares in their own name. The declaration is enforced once policy `bac.coi_declaration_required` is active.
- Suspend and resume a procurement activity, with a reason. A suspended activity cannot move forward.
- Contract implementation:
  - milestones;
  - deliveries (the first one moves the contract to implementing);
  - inspection, recorded once per delivery;
  - acceptance or rejection, after inspection only. A rejection needs a reason. The contract is completed when every milestone is accepted.
- Variations: time extension, variation order, scope clarification. Each needs an authority reference and writes a new contract version. The signed contract is never edited.
- Payment tracking: processing, then voucher prepared, then paid (recorded). The status only moves forward, each step needs an evidence reference, and the total cannot exceed the current contract amount. BPMS records `disbursed_by_bpms = false` and never claims to have paid.
- Close-out from completed, with evidence.
- Supplier performance rating, once the rating method is configured.
- Inspectors act on assigned contracts only (docs/10 §15). The BAC Secretariat assigns them to the procurement with the role `inspector`. That assignment covers the delivery, inspection and acceptance steps and nothing else. Inspectors see the contract but not the bids.

**Platform**

- Reminders run daily at 07:00 Manila time. They cover:
  - calendar dates;
  - supplier document expiry;
  - MYCA validity;
  - contract milestones.

  Each reminder is sent once per record and date, only to role holders whose office scope covers the record. Suppliers get a notice when their own document is expiring.
- Role notifications are scoped by office, so one department no longer receives notices about another department's records.
- Every staff and supplier command accepts an optional `Idempotency-Key`. Repeating a request with the same key acts only once. Replays are kept apart for staff and for suppliers.
- The database refuses hard deletion on 21 retained tables. Each one is tested.

## Defects found and fixed during QA

1. **Notifications reached other offices.** Role notifications went to every holder of the role, in every office. They are now filtered by office scope.
2. **Idempotency replays could cross accounts.** A staff id and a supplier id could share a replay key. Replays are now keyed per guard.
3. **Search leaked contracts across offices.** The first version of search did this; it was caught in review and rewritten before release.
4. **Unrelated people shared one sign-in limit.**
   - The limit on step-up, email verification and password reset counted every request without an email address as one account.
   - Two staff step-ups and three supplier verifications from the hospital's shared network address used up the limit for everyone.
   - These requests are now counted per signed-in user, or per endpoint.
5. **Accounting and inspection saw no contracts.** The procurement workspace listed contracts only to people who could see the bidding. Contracts now follow `contract.record.view` and office scope or assignment.
6. **An assigned-scope inspector could never be put on a contract.** Added the `inspector` assignment (docs/10 §15: "Assigned contracts").
7. **Some retained tables could be hard-deleted.** Added delete protection to the remaining core tables: purchase requests, activities, suppliers, documents, MYCA, openings, protests, post-qualification, committees and the calendar.
8. **A PR return did not notify the proponent.** The proponent was not in the recipients; now included.
9. **TWG evaluators and observers saw other procurements' BAC records.** They saw meetings and resolutions of every procurement, including award recommendations for ones they are not assigned to. Records tied to a procurement now follow that procurement's visibility. General BAC records need `bac.committee.view`.

Found while connecting the screens (2026-10-23):

10. **Staff could not read their own notifications.** Only the platform administrator held `notification.own.view`. Every role now has it, as in the frontend's every-role bundle (provisional with the rest of the role matrix, open item 11).
11. **Audit times read 8 hours off.** The audit table's `created_at` is filled by MySQL's own clock, which runs in the server's time zone (Manila), while the application reads times as UTC. The audit trail report and the record histories now use `occurred_at`, which the application writes. Changing the database session time zone was tried and rejected: existing rows would shift.
12. **The supplier profile left out the company details** that registration collects (city, province, category, line of business and others). It now returns them, the configured document list, the reasons the supplier cannot bid and whether the email is verified.
13. **A procurement officer got a 403 recording contract signatures.** The screen now offers the signature step only with `contract.sign`. Milestones also wait for signing, as the backend requires.
14. **Frontend:**
    - the public opportunities page failed to hydrate, because the browser and the server format a compact zero differently;
    - the posting date showed a day early;
    - day counts used the UTC date of a timestamp instead of the Manila date.

## Configuration that stays empty until BRHMC decides

These rules are built. Each step is refused, with a clear message, until its value is loaded as an effective-dated policy:

| Policy | What it unlocks |
|---|---|
| `bac.coi_declaration_required` | Requires a "no conflict" declaration before an assigned person acts |
| `contract.performance_rating` (`criteria`, `scale_max`) | Supplier performance ratings |
| `reports.red_flags` (for example `caf_pending_days`) | Time-based red flags. The factual ones are listed already |
| `SUPPLIER_REQUIRE_VERIFIED_EMAIL` (environment) | On by default. It can be switched off only by a deliberate setting |

These come on top of the Phase 1–3 policies, which are listed in `docs/status/PHASE-3-STATUS.md`:

- procurement modes;
- required supplier documents;
- quorum, video and evaluation method;
- signature ladder;
- EPA;
- ranking method.

## Running it

- Backend: from `backend/public`, run `DB_DATABASE=bpms_e2e PHP_CLI_SERVER_WORKERS=4 php -S 127.0.0.1:8000 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php`.
- Frontend: build with the connected-mode switches:
  - `NEXT_PUBLIC_PLANNING_SOURCE=api`
  - `NEXT_PUBLIC_BUDGET_SOURCE=api`
  - `NEXT_PUBLIC_BUDGET_FY=2027`
  - `NEXT_PUBLIC_PROCUREMENT_SOURCE=api`
  - `API_PROXY_TARGET=http://127.0.0.1:8000`

  Then run `npx next start -p 3000 -H 127.0.0.1`.
- Sign in with any directory account; the password is `password`.
- The `bpms_e2e` database holds one procurement taken from Budget Call through bidding, award, contract, delivery, payment, close-out and rating. It was made through the real system, and the open BRHMC rules are loaded as labelled test configuration.
- Local mail goes to `storage/logs/laravel.log` (`MAIL_MAILER=log`). Supplier verification and reset codes appear there.
- Tests:
  - SQLite: `php vendor/bin/phpunit`
  - MySQL: `DB_CONNECTION=mysql DB_DATABASE=bpms_phase1_check AUDIT_DB_CONNECTION=mysql DB_URL= php vendor/bin/phpunit`

---

# Everything that still needs to be done

## 1. Decisions only BRHMC can make

Every item in `docs/status/PHASE-3-STATUS.md` section 1 is still open: items 1 to 26, including:

- sealed-bid key custody;
- quorum and video;
- procurement modes;
- the evaluation method;
- EPA;
- required documents;
- the signature ladder;
- the protest procedure;
- what follows a failed procurement;
- official layouts;
- legal amounts;
- conflict-of-interest content;
- MYCA fields;
- CAF release authority;
- the production rules list;
- the second factor.

This pass adds:

27. **Supplier performance rating method:** criteria, scale and who rates.
28. **Red-flag thresholds:** which delays count as exceptions, and after how many days.
29. **Whether conflict-of-interest declarations are mandatory** before a TWG member, observer or inspector acts.
30. **Who inspects and accepts deliveries.** For example, an Inspection and Acceptance Committee, and whether one inspector may both inspect and accept.
31. **Payment evidence:** which accounting references are recorded for each status.
32. **The email channel for supplier codes and notices:** sender, provider and retention. Locally they go to the log.
33. **Reminder lead times** for documents, MYCA validity, calendar dates and milestones. The seeded values are operational defaults, not legal values: 30 and 7 days, 30 days, 3 and 1 days, and 7 and 1 days. BRHMC can change or disable them.

## 2. Frontend work

**Done 2026-10-23: every Phase 1 to 6 screen reads and writes through the backend** when the three switches are on (`NEXT_PUBLIC_PLANNING_SOURCE`, `NEXT_PUBLIC_BUDGET_SOURCE` with `NEXT_PUBLIC_BUDGET_FY`, `NEXT_PUBLIC_PROCUREMENT_SOURCE`). Without them the screens run on the sample data as before. Slices, each tested by clicking through the real screens in headless Chrome:

1. Supplier registry review and document validation.
2. Bidding: intake close, opening (attendance, observers, video reference, step-up), evaluation (completeness, eligibility, technical, financial, abstract, ranking), post-qualification, protests.
3. Award (recommendation, conflict check, HoPE decision, NOA), contract (legal review, signatures, performance security, NTP), and contract implementation (milestones, deliveries, inspection, acceptance, payments, rating, close-out).
4. BAC and MYCA: committees, members, TWG, assignments, declarations, meetings, attendance, minutes, resolutions, MYCA requests.
5. Supplier portal on its own supplier session: registration, email verification, password reset, profile, documents, submission, public and portal opportunities, join, sealed bid with files, receipt, withdrawal, clarifications, notices.
6. Reports (backend runs and exports), run history, dashboards, search, and the notifications bell.

In connected mode the screens show no sample legal values. Where BPMS has no configured value, the screen says so or points to the bidding documents:
- the bidding documents fee;
- bid security forms and percentages;
- the clarification cut-off;
- each opportunity's eligibility requirements and bid document list.

They use these configured lists and policies (empty until BRHMC loads them):
- lists `supplier.required_documents`, `bidding.completeness_items`, `bidding.postqual_items` and `award.conflict_check_items`;
- policies `contract.performance_rating`, `bidding.opening_quorum` and `bidding.opening_video`.

Not backed yet, so hidden or left out in connected mode:
- beneficial ownership declarations in the supplier portal;
- supplier acknowledgement of the NOA and NTP;
- bid security rejection and release;
- MYCA revision;
- BAC meeting agenda;
- file uploads on the BAC, opening, evaluation and contract screens (staff record references instead).

Still open:
1. **Administration screens** (users, roles, notification delivery log) still run on sample data. They are Phase 0 platform screens, outside the Phase 1 to 6 list.
2. **Report screens** show the backend's columns and rows as a table. The charts in the sample-mode report views are not drawn from backend data.
3. **Audit-trail export:** the sample screens asked for step-up before exporting the audit trail. The backend does not require it. Decide whether it should (docs/07).
4. **Not yet clicked through in the browser:** MYCA issuance (no multi-year proposal in the test data), contract variations, BAC composition change, closing an activity.
5. TypeScript types generated from `docs/api/openapi.json`.

## 3. Backend items still open

1. **Staff password reset and the identity provider.**
   - Staff accounts come from the directory seed, and identity staff can update them.
   - There is no self-service password reset for staff.
   - Single sign-on is a BRHMC decision.
2. **Bid modification before the deadline.** Withdraw and resubmit works; there is no modify-in-place flow.
3. **Redis queues and Docker Compose** (P0-005, deferred). Queues and cache run on the database locally.
4. **Module boundary checks in CI** (P0-020).
5. **Official printable layouts** for every document, once item 24 is answered.
6. **Transparency portal and framework agreements**, only if they are approved as in scope.

## 4. Go-live readiness

Unchanged:

- legal reference data loaded with sources;
- the delegation and separation-of-duties matrix;
- the second factor;
- sealed-bid key custody;
- security and penetration testing;
- accessibility check;
- backup and restore drill;
- signed UAT scripts;
- runbooks;
- Data Protection Officer sign-off;
- go-live approval;
- hypercare.
