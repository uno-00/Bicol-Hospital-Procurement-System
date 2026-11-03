# BPMS Client Demo Storyboard

The demo follows one project, the radiography system, from the Budget Call to a closed contract in five acts and about 45 minutes, showing only the main flow. A second project, the chemistry analyzer, is held just before the bid opening so the opening can be done live. The demo runs on the presenter's laptop (local).

## The plan

Show the finished records for most steps, and do one key action live in each act. A full run from scratch takes hours, and bid intake only closes after a real deadline, so it cannot be done live.

1. **Planning (8 min):** Budget Call, project proposal, PPMP, Indicative APP. Live: switch from Radiology to Pathology to show each office sees only its own records.
2. **Budget (5 min):** funds, allocation, Final PPMP and Final APP. Live: print the Final APP in the GPPB form.
3. **Procurement and bidding (17 min):** Purchase Request, CAF, posting, the supplier portal, sealed bids, opening, evaluation. Live: open the sealed bids.
4. **Award and contract (8 min):** award, Notice of Award, contract, NTP, delivery and payment. Live: print the contract in the GPPB Contract Form.
5. **Oversight (5 min):** dashboard, reports and the audit trail of the whole project. Live: open the audit trail.

Three messages to repeat through the demo:

- **One thread from plan to contract.** Every record links back to the plan line and budget it came from.
- **Rules the system enforces.** Bids stay sealed until the opening, even for the administrator. Whoever drafts a record cannot approve it. Each office sees only its own records.
- **Every action is on record.** Who did what and when is kept, and approved records are never overwritten; changes become new versions.

Leave about 5 minutes for questions at the end.

## Before the demo

Prepare the data the day before, on the laptop used for the demo, by running `testing\setup.bat` once and then the Batch 1 test steps with two changes. Do not run `testing\setup.bat` again after this: it erases everything.

| Project | Run it up to | Why |
|---|---|---|
| A: Digital radiography upgrade (Radiology) | The end of Batch 1: contract closed out, supplier rated, activity closed | Shows every finished record in Acts 1 to 5 |
| B: Chemistry analyzer (Pathology) | Bids from Supplier A and B in, deadline passed, bid intake closed, attendance of Dr. Bautista, Engr. Navarro and the observer recorded. Stop before **Open bids** | The bid opening is done live in Act 3 |

The two changes from Batch 1:

- In P1-13, mark **both** projects Selected.
- In P2-01, make the Capital Outlay fund 8,000,000.00, enough for both projects (4,800,000.00 + 2,500,000.00).

On the day:

- [ ] Start BPMS with `testing\start.bat` (not setup.bat) and sign in once to check it runs
- [ ] Normal window: staff accounts. Private window: supplier portal, signed in as Supplier A
- [ ] Keep the account list open: every staff password is `password`, and actions such as opening bids ask for it again
- [ ] Zoom the browser to 110–125% so the room can read the screen
- [ ] Mute notifications on the laptop
- [ ] Keep the Batch 2 form PDFs open in another tab as a backup

## Storyboard

Each row is one scene. **Show** means open a finished record of Project A; **Live** means click it in front of the client. Every staff password is `password`.

### Act 1 — Planning (8 min)

| # | Sign in as | Screen | Show or do | Say |
|---|---|---|---|---|
| 1 | Budget — Joselito Ramos | Planning → Budget Calls | Show the FY 2027 Budget Call and its memorandum | Planning starts from the Budget Call. It cannot open without its memorandum. |
| 2 | Radiology — Dr. Joel Morales | Planning → Proposals | Show "Digital radiography upgrade": items, market scoping, TOR, then its History tab | The end-user writes the proposal once, in the official forms. Every step after this keeps a link back to it. |
| 3 | Radiology, then Pathology | Planning → Proposals | **Live:** sign out, sign in as Dr. Andrea Villanueva, open the same list | Each office sees only its own proposals. This is checked on the server, not just hidden on screen. |
| 4 | Budget — Joselito Ramos | Planning → PPMP, then BP202 / WFP | Show the agency PPMP, then **Print BP Form 202** | PPMPs roll up from office to division to agency, and the BP202 and WFP are generated from them. |
| 5 | HoPE — Dr. Victoria Lim | Planning → Ranking & Selection, then Indicative APP | Show the ranking and selection, then the approved and locked Indicative APP | The HoPE ranks and selects, and a reason is kept for each project left out. The Indicative APP holds only selected projects. |

### Act 2 — Budget and the Final APP (5 min)

| # | Sign in as | Screen | Show or do | Say |
|---|---|---|---|---|
| 6 | Planning — Liza Mercado | Budget → Funds, then Allocations | Show the two funds and the confirmed Medical Service allocation | Funds carry their legal basis and allotment reference. One person prepares an allocation and another confirms it. |
| 7 | Budget — Joselito Ramos | Budget → Final PPMP | Show the approved Final PPMP | The Final PPMP ties each project to a fund. A division cannot approve its own plan. |
| 8 | BAC Sec — Carmela De Guzman | Budget → Final APP | **Live:** open the Final APP, click **Print APP form** | The APP prints in the GPPB standard form, ready for posting and submission. |

### Act 3 — Procurement and bidding (17 min)

| # | Sign in as | Screen | Show or do | Say |
|---|---|---|---|---|
| 9 | Radiology — Dr. Joel Morales | Procurement → Purchase Requests | Show Project A's PR and its **PR form** tab | A PR starts from an approved plan line and cannot exceed it. |
| 10 | Budget — Joselito Ramos | Budget → CAFs, then Budget → Ledger | Show the issued CAF, then the ledger line | Issuing the CAF asks for the password again. The ledger shows the money moving from reserved to committed. |
| 11 | BAC Sec — Carmela De Guzman | Procurement → Activities → Project A | Show the mode decision, the Calendar of Activities and the posting | A person decides the mode; the system never picks it. The PhilGEPS entry shows as recorded by staff, because BPMS does not post to PhilGEPS itself. |
| 12 | Supplier A (private window) | Supplier portal → Opportunities | Show the portal: the opportunity, the joined status and the bid receipt with its hash | Suppliers register, upload their documents and submit sealed bids online. Each bid gets a receipt and a fingerprint (hash). |
| 13 | Admin — Kevin Dizon | Bidding → Openings → Project B | Show the received bids | Before the opening, nobody can read a bid amount, not even the system administrator. |
| 14 | BAC Chair — Dr. Eduardo Bautista | Bidding → Openings → Project B | **Live:** click **Open bids**, confirm the password | The bids open only with the quorum present, and only after the deadline. Now the amounts are readable. |
| 15 | BAC Sec — Carmela De Guzman | Bidding → Evaluations → Project A | Show the **Bid Abstract** tab, then Post-qualification | Evaluation goes step by step. When the first-ranked bidder failed post-qualification, the next one was checked. |

### Act 4 — Award and contract (8 min)

| # | Sign in as | Screen | Show or do | Say |
|---|---|---|---|---|
| 16 | HoPE — Dr. Victoria Lim | Award → Project A | Show the approved award and **Print NOA** | The award needs the BAC resolution, the legal check and the HoPE's approval. A pending motion blocks it. |
| 17 | Procurement — Rhea Salvador | Contracts → Project A → Signatures | **Live:** click **Print contract** | The contract prints in the GPPB Contract Form, filled in from the record. Once signed, it cannot be edited. |
| 18 | Procurement — Rhea Salvador | Contracts → Project A, tabs Notice to Proceed and Deliveries & inspection | Show the NTP, then the delivery and **View IAR** | Delivery is accepted only after inspection, and the IAR prints from the record. |
| 19 | Accountant — Teresita Aquino | Contracts → Project A → Payments | Show the payment and its evidence reference | Payments are recorded from accounting evidence. BPMS tracks them; it never claims to have paid. |

### Act 5 — Oversight (5 min)

| # | Sign in as | Screen | Show or do | Say |
|---|---|---|---|---|
| 20 | HoPE — Dr. Victoria Lim | Dashboard | Show the dashboard | Each role starts from what needs their action. |
| 21 | Auditor — Gloria Tan | Reports, then Reports → Audit trail | Show one report, then **Live:** open the audit trail for Project A | The auditor can read the whole chain, from Budget Call to closed contract, but cannot change anything. Every action is recorded with who and when. |

## What to leave out, and if a step fails

Leave these out; the client asked for the main flow only:

- The administration screens (users, reference data, settings)
- BAC meetings and resolutions, MYCA, variations and protests, unless the client asks
- The negative test cases, except the two in the storyboard: sealed bids (scene 13) and office scope (scene 3)
- The DBM package and the reports catalogue beyond one report

If the client asks about values marked "(test entry)" or "pending BRHMC", say they are placeholders until BRHMC confirms its rules and forms, and that changing them does not change the flow.

If a live step fails:

- **Bid opening refused (scene 14):** check the attendance on the Openings screen; two BAC members must be marked present. If it still fails, show Project A's opened bids instead.
- **Password prompt rejects:** the password is `password`, lower case.
- **Print shows a blank page:** use the browser's own print (Ctrl+P) from the same screen, or show the PDF saved during preparation.
- **Anything else:** say it will be checked after the demo, note the scene number, and move to the next scene. Every scene works on its own.
