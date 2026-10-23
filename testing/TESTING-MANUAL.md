# BPMS Testing Manual — Round 1

Bicol Regional Hospital and Medical Center — Procurement Management System
Covers Phases 1 to 6, run on your own computer against the test database `bpms_test`.

## Testers

| Name | Position | Phases assigned | Signature | Date |
|---|---|---|---|---|
| Ysa | | | | |
| Russelle | | | | |
| Angelo | | | | |
| Sir Resty | | | | |

## Before you start

1. **Reset and start.** Run `testing\setup.bat` (this resets `bpms_test`), then `testing\start.bat`. See `testing\README.md`.
2. **Sign in.** Every account uses the password `password`. The account for each step is given in the test case. Sign out before switching accounts, or use a second browser for the other person.
3. **Order matters.** Each phase builds on the one before it: Phase 3 needs the Final APP from Phase 2, which needs the Indicative APP from Phase 1. Run the cases in order within a round. Cases marked **(negative)** check that the system *refuses* something; there the refusal is the pass.
4. **Password re-check.** Some steps ask you to confirm your password before acting (issuing a CAF, opening bids, approving the award). Type `password`.
5. **Test entries.** Rules BRHMC has not decided yet are loaded as stand-ins and show "(test entry)", for example "Competitive Bidding (test entry)". Treat them as correct for testing.
6. **Supplier codes.** When a supplier registers or resets a password, run `testing\show-codes.bat` to see the code.
7. **The bid deadline is real.** Bid intake cannot be closed until the bid deadline has passed. So register and approve the test suppliers first (P3-07 and P3-08), and when you set the Calendar of Activities (P3-11), put the **bid deadline 15 minutes from now** and the **opening 2 minutes after it**. Submit the supplier bids before the deadline, then wait.

**How to record a result:** tick Pass or Fail, write your name and the date. If it fails, write what you saw in Remarks, add a line to the Defect log at the end, and keep going if you can.

## Accounts used in this manual

| Short name | Role | Email |
|---|---|---|
| Budget | Budget Officer | j.ramos@bpms.local |
| Planning | Planning Officer | l.mercado@bpms.local |
| Pathology | End user, Pathology | a.villanueva@bpms.local |
| Radiology | End user, Radiology | j.morales@bpms.local |
| Med Head | Division Head, Medical Service | r.castillo@bpms.local |
| BAC Sec | BAC Secretariat | c.deguzman@bpms.local |
| BAC Chair | BAC Chairperson | e.bautista@bpms.local |
| BAC Vice | BAC Member (Vice-Chairperson) | p.navarro@bpms.local |
| TWG | TWG Evaluator | m.reyes@bpms.local |
| Procurement | Procurement Officer | r.salvador@bpms.local |
| Legal | Legal Officer | b.cruz@bpms.local |
| HoPE | Head of the Procuring Entity | v.lim@bpms.local |
| Accountant | Accountant | t.aquino@bpms.local |
| Inspector | Inspection Officer | r.mendoza@bpms.local |
| Auditor | COA Auditor | g.tan@bpms.local |
| Observer | Observer | n.villareal@bpms.local |
| Admin | System Administrator | k.dizon@bpms.local |
| Supplier A, B, C | Test suppliers you register in P3-07 | your own test emails, e.g. alpha@test.local |

---

## Phase 1 — Planning and the Indicative APP

**P1-01 · Open a Budget Call needs its memorandum (negative)**
Role: Budget · Screen: Planning → Budget Calls
Steps: 1. Create a Budget Call for FY 2027 with a title, opening and closing dates, and instructions. 2. Try to open it without attaching anything.
Expected: The system refuses to open it and says the Budget Call memorandum is required.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-02 · Open the Budget Call**
Role: Budget · Screen: the Budget Call from P1-01
Steps: 1. Upload a PDF as the Budget Call memorandum. 2. Open the Budget Call.
Expected: The status becomes Open. The memorandum is listed under documents.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-03 · Only Budget creates Budget Calls (negative)**
Role: Planning · Screen: Planning → Budget Calls
Steps: Look for a way to create a Budget Call.
Expected: No create action is offered, or it is refused.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-04 · Create and submit a project proposal (Pathology)**
Role: Pathology · Screen: Planning → Proposals → New
Steps: 1. Create a proposal "Chemistry analyzer", PHP 2,500,000, Capital Outlay, in the open FY 2027 call. 2. Complete the required sections (market scoping, TOR and the others the form asks for). 3. Submit it.
Expected: A proposal number is assigned. The status moves to submitted and awaits the Division Head.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-05 · Create and submit a project proposal (Radiology)**
Role: Radiology · Screen: Planning → Proposals → New
Steps: Same as P1-04 with "Digital radiography upgrade", PHP 4,800,000.
Expected: As in P1-04.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-06 · Each office sees only its own proposal (negative)**
Role: Radiology · Screen: Planning → Proposals
Steps: Look at the proposal list.
Expected: Only the Radiology proposal is listed, not Pathology's.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-07 · Endorse both proposals**
Role: Med Head · Screen: each proposal
Steps: Endorse the Pathology proposal, then the Radiology proposal.
Expected: Both move to endorsed and await approval.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-08 · Planning cannot approve proposals (negative)**
Role: Planning · Screen: an endorsed proposal
Steps: Look for an approve action.
Expected: No approve action, or the system refuses it.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-09 · Approve both proposals**
Role: Budget · Screen: each proposal
Steps: Approve both.
Expected: Both are approved. The history shows submitted, endorsed and approved, with names and times.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-10 · Indicative PPMP, office level, and scope check**
Role: Pathology · Screen: Planning → PPMP
Steps: 1. Prepare the office PPMP for Pathology. 2. Try to prepare one for Radiology.
Expected: Step 1 works. Step 2 is not offered or is refused.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-11 · Division and agency PPMP**
Role: Med Head, then BAC Sec · Screen: Planning → PPMP
Steps: 1. As Med Head, prepare and consolidate the Medical Service division PPMP. 2. As BAC Sec, prepare and consolidate the agency PPMP.
Expected: The division PPMP holds both department projects; the agency PPMP rolls them up.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-12 · Generate the BP202 / WFP**
Role: Budget · Screen: the Budget Call
Steps: Generate the BP202 / WFP.
Expected: The package is generated from the approved proposals.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-13 · Rank and select projects**
Role: HoPE · Screen: Planning → Ranking
Steps: 1. Create the ranking round. 2. Rank Radiology 1 and Pathology 2. 3. Complete the ranking. 4. Record the selection: Radiology selected, Pathology not selected, with a reason.
Expected: The round shows the ranking and the selection, with the reason kept.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-14 · Generate and submit the Indicative APP**
Role: BAC Sec · Screen: Planning → Indicative APP
Steps: Generate the Indicative APP, then submit it for budget review.
Expected: It holds only the selected Radiology project.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-15 · HoPE cannot approve before the budget review (negative)**
Role: HoPE · Screen: the Indicative APP
Steps: Try to approve it.
Expected: Refused: the budget review comes first.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-16 · Budget review, approval and lock**
Role: Budget, then HoPE, then BAC Sec · Screen: the Indicative APP
Steps: 1. As Budget, mark it as reviewed. 2. As HoPE, approve it. When asked about the EPA condition, give "EPA checked (test)" as the reason, and confirm your password. 3. As BAC Sec, lock it.
Expected: Approved, then locked. Approving without the password check is refused.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-17 · DBM package**
Role: Budget · Screen: Planning → DBM packages
Steps: 1. Prepare the DBM package from the locked APP. 2. Attach a transmittal letter (PDF). 3. Record the DBM submission with a reference number and date.
Expected: The package lists its documents and the recorded submission. It says "recorded by staff"; it never claims BPMS sent anything to DBM.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P1-18 · The auditor reads but cannot change (negative)**
Role: Auditor · Screen: Planning screens
Steps: Open the Budget Call, a proposal and the Indicative APP. Look for any action.
Expected: Everything is visible, with history. No action is offered, or each is refused.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

---

## Phase 2 — Budget allocation and the Final APP

**P2-01 · Record the funds**
Role: Planning · Screen: Budget → Funds
Steps: Draft and record two FY 2027 funds: MOOE PHP 3,000,000 and Capital Outlay PHP 6,000,000.
Expected: Both are recorded with their legal basis.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P2-02 · Budget cannot record funds (negative)**
Role: Budget · Screen: Budget → Funds
Steps: Look for a way to record a fund.
Expected: Not offered, or refused.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P2-03 · Allocate to Medical Service and confirm**
Role: Planning, then Budget · Screen: Budget → Allocations
Steps: 1. As Planning, allocate PHP 3,000,000 MOOE and PHP 6,000,000 CO to Medical Service and submit for confirmation. 2. Try to confirm it as Planning (negative). 3. As Budget, confirm it.
Expected: Planning cannot confirm. Budget confirms; the allocation is in force.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P2-04 · No allocation beyond the fund (negative)**
Role: Planning · Screen: Budget → Allocations
Steps: Try to allocate more to Nursing than remains in a fund.
Expected: Refused, with the remaining balance shown.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P2-05 · Final PPMP**
Role: Med Head, then Budget · Screen: Budget → Final PPMP
Steps: 1. As Med Head, prepare the Medical Service Final PPMP and submit it. 2. As Budget, approve it.
Expected: It holds the selected Radiology project on the CO fund, and is approved.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P2-06 · A division cannot approve its own plan (negative)**
Role: Med Head · Screen: the submitted Final PPMP
Steps: Look for an approve action.
Expected: Not offered, or refused.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P2-07 · Final APP**
Role: BAC Sec, then HoPE, then BAC Sec · Screen: Budget → Final APP
Steps: 1. As BAC Sec, consolidate and submit the Final APP. 2. As HoPE, approve it. 3. As BAC Sec, lock it.
Expected: Locked. Consolidating again with no changes is refused.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P2-08 · Scope of budget records (negative)**
Role: Pathology · Screen: Budget → Allocations
Steps: Look for the Medical Service allocation.
Expected: Pathology does not see allocations outside its scope.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

---

## Phase 3 — From the Purchase Request to the Notice to Proceed

**P3-01 · Form the BAC**
Role: BAC Sec · Screen: BAC → Committees
Steps: 1. Create the BAC with its office order and effective date. 2. Seat the BAC Chair (e.bautista) as chairperson and the BAC Vice (p.navarro) as vice-chairperson. 3. Try to seat the Admin (k.dizon) as a member (negative).
Expected: Steps 1 and 2 work. Step 3 is refused: a platform administrator cannot sit on the BAC.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-02 · Purchase Request above its plan line (negative)**
Role: Radiology · Screen: Procurement → Purchase Requests → New
Steps: Start a PR from the approved Final PPMP line "Digital radiography upgrade" with a unit cost of PHP 4,800,000.01.
Expected: Refused: the PR is above its plan line.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-03 · Create and submit the Purchase Request**
Role: Radiology · Screen: Procurement → Purchase Requests → New
Steps: 1. Create the PR from the plan line at PHP 4,800,000 (1 lot). 2. Attach the TOR (PDF). 3. Submit PR.
Expected: A PR number is assigned and the status is Submitted.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-04 · Another office cannot act on the PR (negative)**
Role: Pathology · Screen: Procurement → Purchase Requests
Steps: Look for the Radiology PR.
Expected: Not visible, or no action is allowed.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-05 · Endorse and approve the PR**
Role: Med Head, then Procurement · Screen: the PR
Steps: 1. As Med Head, Endorse PR. 2. As Procurement, Approve PR.
Expected: Approved. Budget → Ledger shows a PHP 4,800,000 reservation for this PR.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-06 · Prepare and issue the CAF**
Role: Budget · Screen: the PR, then Budget → CAFs
Steps: 1. Prepare the CAF with an object of expenditure. 2. Issue CAF. Enter a wrong password first (negative), then `password`. 3. Open the printable CAF.
Expected: A wrong password is refused. The issued CAF has a CAF number. The ledger shows the reservation became a commitment. The printout says the official layout is not configured yet.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-07 · Register three suppliers**
Role: Supplier A and B (portal) · Screen: `/portal/register`
Steps: For each of three suppliers (A, B and C): 1. Register the company with an email you choose and a password of at least 12 characters. 2. Run `testing\show-codes.bat` and verify the email. 3. Sign in, upload the Business permit and the Tax clearance (test entries), and submit the registration.
Expected: Each registration is under review. Submitting before the email is verified is refused.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-08 · Validate and approve the suppliers**
Role: BAC Sec · Screen: Suppliers → Registrations
Steps: For each supplier: mark both documents valid, then Approve registration.
Expected: All three suppliers are approved and eligible.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-09 · Open the procurement activity**
Role: BAC Sec · Screen: Procurement → Activities
Steps: Open the procurement activity from the PR, then Request mode decision.
Expected: An activity number (PB-2027-…) is assigned. It waits for the mode decision.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-10 · The mode is decided by a person**
Role: BAC Chair · Screen: the activity
Steps: 1. Look at the mode recommendation. 2. Record the mode decision: Competitive Bidding (test entry), with a justification. 3. Approve procurement mode.
Expected: The system does not pick a mode by itself; the chair chooses from the configured list only.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-11 · Calendar of Activities and posting**
Role: BAC Sec · Screen: the activity
Steps: 1. Start preparation. 2. In the Calendar of Activities, set the **bid deadline 15 minutes from now** and the **opening 2 minutes after the deadline** (see "Before you start", item 7). 3. Record the PhilGEPS posting reference and date. 4. Publish opportunity. 5. Open bid intake.
Expected: The activity is receiving bids. The PhilGEPS entry shows as recorded by staff, not as published by BPMS.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-12 · Clarification and answer**
Role: BAC Sec · Screen: the activity
Steps: Record a clarification question and answer it.
Expected: The answer appears on the public opportunity page without the asker's name (check in P4-01).
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-13 · Close bid intake before the deadline (negative)**
Role: BAC Sec · Screen: the activity
Steps: Before the deadline, try Close bid intake.
Expected: Refused: intake cannot close before the deadline.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-14 · Join and submit sealed bids**
Role: Supplier A and B (portal) · Screen: Opportunities → the activity
Steps: 1. As Supplier A, try to submit a sealed bid before joining (negative). 2. Suppliers A, B and C each join the opportunity. 3. Suppliers A and B each submit a sealed bid with one PDF: A PHP 4,650,000, B PHP 4,700,000. Supplier C does not bid yet.
Expected: Bidding before joining is refused. Each bid gets a receipt number and a 64-character hash.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-15 · Bids stay sealed (negative)**
Role: BAC Sec, then Admin · Screen: Bidding → Openings
Steps: Look at the received bids before the opening.
Expected: Only receipt numbers and times are shown. No amount is readable by anyone, the Admin included.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-16 · A late bid is refused (negative)** *(after the deadline)*
Role: Supplier C (joined in P3-14) · Screen: portal → the opportunity
Steps: After the deadline, try to submit a bid.
Expected: Refused as late; the attempt is recorded.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-17 · Close bid intake** *(after the deadline)*
Role: BAC Sec · Screen: the activity or Bidding → Openings
Steps: Close bid intake.
Expected: Closed. Two bids received.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-18 · Bid opening needs the quorum (negative, then positive)**
Role: BAC Sec, then BAC Chair · Screen: Bidding → Openings → the activity
Steps: 1. As BAC Sec, record the chair as present. 2. As BAC Chair, try Open bids (negative). 3. As BAC Sec, record the vice-chair as present and the Observer (n.villareal) as attending. 4. As BAC Chair, Open bids and confirm your password.
Expected: Step 2 is refused for lack of quorum (2 members and 1 observer, test entry). Step 4 opens the bids; the amounts are now readable.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-19 · Evaluation**
Role: BAC Sec, BAC Chair, TWG · Screen: Bidding → Evaluations
Steps: 1. As BAC Sec, assign the TWG evaluator (m.reyes) and Start evaluation. 2. Record the completeness check (test entry items) and close it. 3. Record eligibility, technical and financial results for both bids (TWG and BAC as the screen asks). 4. As BAC Sec, generate the Abstract of Bids. 5. As BAC Chair, Record ranking.
Expected: Supplier A ranks first. The abstract lists both bids.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-20 · Post-qualification**
Role: TWG, then BAC Chair · Screen: the evaluation
Steps: 1. Move to post-qualification (BAC Chair). 2. As TWG, record findings for rank 1 and submit them to the BAC Chair. 3. As BAC Chair, Declare failed for rank 1 with a reason. 4. As TWG, record findings for rank 2. 5. As BAC Chair, Declare passed.
Expected: After rank 1 fails, rank 2 is post-qualified next. Rank 2 passes.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-21 · A pending motion blocks the award (negative, then positive)**
Role: BAC Sec, then BAC Chair · Screen: Bidding → Protests
Steps: 1. As BAC Sec, receive a motion for reconsideration from Supplier A. 2. Try to recommend the award (negative). 3. As BAC Chair, resolve the motion.
Expected: Step 2 is refused while the motion is pending. After step 3 it is allowed.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-22 · Recommend and approve the award**
Role: BAC Sec, Legal, HoPE · Screen: Award
Steps: 1. As BAC Sec, record the BAC resolution and recommend the award. 2. As Legal, record the conflict-of-interest check (test entry items). 3. As HoPE, Approve award and confirm your password.
Expected: The award is for Supplier B (the post-qualified bidder) at its bid amount. Approved.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-23 · Notice of Award**
Role: HoPE · Screen: the award
Steps: Issue Notice of Award. When asked about the EPA condition, give "EPA checked (test)" as the reason.
Expected: The NOA is issued with a number. Without the reason it is refused.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-24 · Contract, signatures, security and NTP**
Role: Procurement, Legal, HoPE · Screen: Contracts
Steps: 1. As Procurement, create the contract from the award. 2. As Legal, complete the legal review. 3. As HoPE, record the supplier's signature, then Sign as HoPE. 4. As Procurement, record the performance security and validate it. 5. As HoPE, Issue Notice to Proceed.
Expected: The contract is signed and hashed (it cannot be edited afterwards). The NTP is issued; the activity shows NTP issued.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P3-25 · Scope and read-only checks (negative)**
Role: Pathology, then Auditor · Screen: Procurement, Award, Contracts
Steps: 1. As Pathology, look for the Radiology procurement. 2. As Auditor, open the activity, award and contract and look for actions.
Expected: Pathology cannot see it. The Auditor sees the whole chain with history but cannot act.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

---

## Phase 4 — The supplier portal

**P4-01 · Public opportunity page**
Role: nobody signed in · Screen: `/opportunities`
Steps: Open the list and the activity's page.
Expected: Public fields only. No bid amounts and no bidder names. The answered clarification shows without the asker.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P4-02 · Award notices**
Role: Supplier B, then Supplier A · Screen: portal → Notices
Steps: Open the notices and mark one as read.
Expected: Supplier B was told it won; Supplier A was told it was not awarded. The read mark stays after reloading.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P4-03 · Returned registration and correction**
Role: a new test supplier, then BAC Sec · Screen: portal, Suppliers
Steps: 1. Register and submit a supplier with only one document. 2. As BAC Sec, Return for correction with a reason. 3. As the supplier, read the notice, upload the missing document, and Resubmit registration.
Expected: The supplier sees the reason, can edit its profile while returned, and the registration goes back to review. While under review, the profile cannot be edited.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P4-04 · Clarification question from the portal**
Role: a supplier that joined an open opportunity · Screen: the opportunity → Clarifications
Steps: Ask a question. As BAC Sec, answer it.
Expected: The supplier sees its own question with the answer; other suppliers see the answer without the asker.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P4-05 · Withdraw a bid before the deadline**
Role: a supplier with a bid on an open opportunity · Screen: the opportunity
Steps: Withdraw the bid, then submit a new one.
Expected: The first bid is marked withdrawn and will not be opened; the new bid gets a new receipt.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P4-06 · Password reset**
Role: any test supplier · Screen: `/portal/forgot-password`
Steps: 1. Request a reset for the supplier's email, and once for an email that does not exist. 2. Use the code from `show-codes.bat` to set a new password. 3. Sign in with the old password (negative), then the new one.
Expected: Both requests get the same answer (no hint whether the account exists). The old password stops working; the new one works.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P4-07 · Suppliers never reach staff screens (negative)**
Role: any test supplier · Screen: staff pages, e.g. `/dashboard`, `/procurement/activities`
Steps: While signed in as the supplier, open a staff page address.
Expected: The supplier is not let in; staff records are not shown.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

---

## Phase 5 — Reports, dashboards, search, notifications

**P5-01 · Report catalogue by role**
Role: Auditor, then Radiology · Screen: Reports
Steps: Open the catalogue as each.
Expected: The Auditor sees all six reports; Radiology sees only the operational ones.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P5-02 · Run reports and export**
Role: Auditor · Screen: Reports
Steps: 1. Run the Procurement pipeline. 2. Run the Budget utilisation for FY 2027. 3. Run the Audit trail with record type `contract`. 4. Export one of them as CSV, XLSX and PDF.
Expected: The pipeline lists the activity; the budget report shows the Medical Service allocation; the audit trail shows the contract and payment events with correct Manila times. The files download; the PDF says the official layout is pending.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P5-03 · Run history and restrictions (negative)**
Role: Auditor, then Radiology · Screen: Reports → Run history; Reports → Audit trail
Steps: 1. As Auditor, open the run history. 2. As Radiology, try to open the Audit trail report.
Expected: Every run and export is listed with who and when. Radiology is refused the audit trail.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P5-04 · Dashboards**
Role: Radiology, then HoPE · Screen: Dashboard
Steps: Open the dashboard as each.
Expected: Radiology sees its own work queue. The HoPE also sees management figures (procurements by stage, red flags, budget). The "Coming up" dates are correct.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P5-05 · Search respects scope**
Role: Auditor, then Pathology · Screen: the search bar
Steps: Search for the contract number as each.
Expected: The Auditor finds the contract; Pathology does not.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P5-06 · Notifications**
Role: BAC Sec · Screen: the bell, then Notifications
Steps: Open the bell and the notifications page, then Mark all as read.
Expected: Real notifications from the steps above (for example "Procurement mode approved"). After marking, the unread count is 0 and stays 0 after reloading.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

---

## Phase 6 — BAC proceedings and contract implementation

**P6-01 · BAC meeting and minutes**
Role: BAC Sec · Screen: BAC → Meetings
Steps: 1. Schedule a meeting. 2. Record attendance. 3. Record the meeting as held. 4. Record the minutes. 5. Record a second version of the minutes without a reason (negative), then with a reason.
Expected: A correction without a reason is refused; with a reason it is kept as a new version.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P6-02 · BAC resolution**
Role: BAC Sec, then BAC Chair · Screen: BAC → Resolutions
Steps: 1. As BAC Sec, draft a resolution and Submit for approval. 2. As BAC Sec, try to approve it (negative). 3. As BAC Chair, Approve resolution. 4. Try to edit the approved resolution (negative).
Expected: The drafter cannot approve. Once approved, it is frozen and cannot be edited.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P6-03 · Milestones and inspector assignment**
Role: Procurement, Radiology, BAC Sec, Inspector · Screen: Contracts → the contract
Steps: 1. As Procurement, add a milestone. 2. As Radiology, try to add one (negative). 3. As Inspector, try to record a delivery before being assigned (negative). 4. As BAC Sec, assign the Inspector (r.mendoza) to the procurement as inspector.
Expected: Steps 2 and 3 are refused. After step 4 the Inspector sees the contract but not the bids.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P6-04 · Delivery, inspection, acceptance**
Role: Inspector · Screen: the contract → Deliveries
Steps: 1. Record the delivery. 2. Try to accept it before inspecting (negative). 3. Record the inspection. 4. Accept the delivery.
Expected: Acceptance waits for the inspection; after it, the delivery is accepted.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P6-05 · Contract variation**
Role: Procurement · Screen: the contract → Variations
Steps: Record a time extension with an authority reference.
Expected: A new contract version is written; the signed version is unchanged and still visible.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P6-06 · Payment tracking**
Role: Accountant · Screen: the contract → Payments
Steps: 1. Try to record a payment above the contract amount (negative). 2. Record a payment within it. 3. Move it to voucher prepared, then paid (recorded), each with an evidence reference. 4. Try to move it back (negative).
Expected: Steps 1 and 4 are refused. The screen says the payment is recorded from accounting evidence; BPMS never claims to have paid.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P6-07 · Close-out and rating**
Role: Admin, Procurement, Radiology · Screen: the contract
Steps: 1. As Admin, try to close out (negative). 2. As Procurement, Record close-out with evidence. 3. As Radiology, rate the supplier (quality, timeliness, compliance; test scale of 5).
Expected: The Admin is refused. The contract is closed out; the rating is saved and averaged.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P6-08 · Close the procurement activity**
Role: BAC Sec · Screen: the activity
Steps: Close the activity.
Expected: The activity shows closed, with its full history.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

**P6-09 · Flows not yet tested by the developers** *(please try and report what happens)*
Role: as the screen asks · Screen: MYCA, BAC → Committees
Steps: 1. MYCA: create a multi-year request and record the issuance (this needs a multi-year project; set "requires MYCA" on a proposal in Phase 1). 2. BAC: change the composition of the committee (replace a member).
Expected: Each completes with a record and history. Report anything that blocks or looks wrong.
Result: ☐ Pass ☐ Fail · Tester: ________ · Date: ________ · Remarks: ________________

---

## Defect log

Severity: **High** (blocks the next step or shows something it must not), **Medium** (wrong result, but a way around exists), **Low** (wording, layout).

| No. | Test case | What happened (and the message on screen) | Screenshot | Severity | Reported by | Date | Status |
|---|---|---|---|---|---|---|---|
| 1 | | | | | | | |
| 2 | | | | | | | |
| 3 | | | | | | | |

## Sign-off

| Round | Cases passed | Cases failed | Not run | Tested by | Date |
|---|---|---|---|---|---|
| 1 | | | | | |
| 2 | | | | | |
