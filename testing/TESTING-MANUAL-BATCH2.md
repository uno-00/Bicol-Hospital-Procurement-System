# BPMS Testing Manual — Batch 2: forms and items to confirm

Bicol Regional Hospital and Medical Center — Procurement Management System
Run after Batch 1 (Phases 1 to 6), on the same test database `bpms_test`.

## Before you start

1. **Do not run `testing\setup.bat`.** It resets `bpms_test` and deletes the records from Batch 1. The forms in Part 1 print those records. Start BPMS with `testing\start.bat` only.
2. **How to print.** Click the print button the case names. In the print window, choose **Save as PDF** as the printer and save the file. Send the PDF in the team chat with the case number (e.g. "B2-04").
3. **What to check on every form.** The layout, the field names and the numbers match the record on screen. Nothing is cut off at the page edge. Signature lines are empty: signatures are applied on paper.
4. **Part 2 is done with BRHMC.** Show the screen to the BRHMC person who decides the rule. Tick **Pass** if they accept it as it is, **Fail** if they want a change (write the change in Remarks), **Blocked** if there is no answer yet.

Sign in the same way as in Batch 1. Every staff account uses the password **`password`**.

---

## Part 1 — Printed forms

**B2-01 · Project Proposal**
Sign in as: Pathology — Dr. Andrea Villanueva (a.villanueva@bpms.local)
Screen: Planning → Proposals → the Pathology proposal from P1-04
Steps: 1. Open the proposal. 2. Click **Print**. 3. Save as PDF.
Expected: The proposal prints with its number, office, items and amounts as on screen.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-02 · Indicative PPMP form**
Sign in as: Pathology — Dr. Andrea Villanueva (a.villanueva@bpms.local)
Screen: Planning → PPMP → the Pathology PPMP from P1-10
Steps: 1. Open the PPMP. 2. Click **Print PPMP form**. 3. Save as PDF.
Expected: The GPPB PPMP form prints with the Indicative box ticked, every line, the mode of procurement and the total of the PPMP.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-03 · BP Form 202 and Work and Financial Plan**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: Planning → BP202 / WFP
Steps: 1. On a project tab, click **Print BP Form 202** and save as PDF. 2. Open the WFP tab, click **Print WFP form** and save as PDF.
Expected: One BP Form 202 profile prints per project. The WFP prints in the Annex C layout. Amounts match the screen.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-04 · Indicative APP form**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Planning → Indicative APP → the FY 2027 APP
Steps: 1. Open the APP. 2. Click **Print APP form**. 3. Save as PDF.
Expected: The GPPB APP form prints with columns 1 to 12, every project, and the total. Columns not recorded in BPMS (e.g. schedule dates) are blank, not filled with made-up values. The signature blocks read Prepared by (BAC Secretariat), Recommended by (BAC Chairperson) and Approved by (HoPE).
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-05 · Final PPMP form**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: Budget → Final PPMP → the Final PPMP from P2-05
Steps: 1. Open the Final PPMP. 2. Click **Print PPMP form**. 3. Save as PDF.
Expected: The same GPPB PPMP form as B2-02, with the **Final** box ticked and the final amounts.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-06 · Final APP form**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Budget → Final APP → the Final APP from P2-07
Steps: 1. Open the Final APP. 2. Click **Print APP form**. 3. Save as PDF.
Expected: The GPPB APP form prints as the Final APP, with the approved projects and total. If the APP was revised, it prints as the updated version.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-07 · Certificate of Availability of Funds**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: Budget → CAFs → the CAF from P3-06
Steps: 1. Open the CAF. 2. Click **Print certificate**. 3. Save as PDF.
Expected: The certificate prints with its CAF number, the PR, the amount and the fund. The page notes that the layout is pending BRHMC approval.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-08 · Purchase Request form**
Sign in as: Radiology — Dr. Joel Morales (j.morales@bpms.local)
Screen: Procurement → Purchase Requests → the PR from P3-03
Steps: 1. Open the PR and go to the **PR form** tab. 2. Click **Print PR**. 3. Save as PDF.
Expected: The PR prints with the PR number, office, item lines, unit cost, total and purpose, and the Requested by and Approved by blocks with the names from the record. The page notes that GPPB has no standard PR form and the layout is pending BRHMC approval.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-09 · Bid Abstract**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Bidding → Evaluations → the radiography activity → Bid Abstract
Steps: 1. Open the **Bid Abstract** tab. 2. Click **Print**. 3. Save as PDF.
Expected: The abstract prints with every bidder, the bid amounts read at the opening and the results, as on screen.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-10 · Notice of Award**
Sign in as: HoPE — Dr. Victoria Lim (v.lim@bpms.local)
Screen: Award → the award from P3-23
Steps: 1. Open the award. 2. Click **Print NOA**. 3. Save as PDF.
Expected: The Notice of Award prints with the supplier, the contract amount and the project, addressed to the winning bidder.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-11 · Contract**
Sign in as: Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Contracts → the radiography contract → Signatures
Steps: 1. Open the **Signatures** tab. 2. Click **Print contract**. 3. Save as PDF.
Expected: The contract prints in the GPPB Contract Form wording, filled with the supplier, the price in words and figures, and the NOA number. Witness and notary blocks are blank. A contract not yet signed by everyone prints with a "Draft" mark.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-12 · Notice to Proceed**
Sign in as: Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Contracts → the radiography contract → Notice to Proceed
Steps: 1. Open the **Notice to Proceed** tab. 2. Click **Print NTP**. 3. Save as PDF.
Expected: The Notice to Proceed prints with the supplier, the contract number and the date.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-13 · Inspection and Acceptance Report**
Sign in as: Inspector — Rolando Mendoza (r.mendoza@bpms.local)
Screen: Contracts → the radiography contract → Deliveries & inspection
Steps: 1. Open the **Deliveries & inspection** tab. 2. On the delivery from P6-04, click **View IAR**. 3. Click **Print IAR**. 4. Save as PDF.
Expected: The IAR prints with the IAR number, the delivery receipt number, the items and the inspection result.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

## Part 2 — Items BRHMC must confirm

**B2-14 · Form layouts BPMS made itself**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: the PDFs from B2-07 (CAF), B2-08 (PR), B2-09 (Bid Abstract) and B2-13 (IAR)
Steps: 1. Show the four PDFs to BRHMC. 2. Ask whether each layout can be used as it is, or which BRHMC form it must follow instead. 3. If BRHMC has its own form, ask for a blank copy and send it in the team chat.
Expected: BRHMC accepts each layout, or gives its own form. Write the answer for each of the four in Remarks.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-15 · Who signs each form**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: the PDFs from Part 1
Steps: 1. For each PDF, read the names and positions in the signature blocks to BRHMC. 2. Ask whether those are the right signatories, in the right order.
Expected: BRHMC confirms the signatories, or names the right ones. The IRR does not say who signs internally, so only BRHMC can answer. Write any change in Remarks with the form name.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-16 · Electronic approval or wet signature**
Sign in as: Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Contracts → the radiography contract → Signatures
Steps: 1. Show BRHMC the Signatures tab: BPMS records who approved and when, and the printed contract carries the wet signatures. 2. Ask whether a recorded approval in BPMS is enough, or whether every document still needs a wet signature.
Expected: BRHMC chooses one. Write the answer in Remarks.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-17 · Rules now taken from the IRR**
Sign in as: BAC Chair — Dr. Eduardo Bautista (e.bautista@bpms.local)
Screen: Procurement → Activities → the activity (mode); Bidding → Openings → the activity (quorum, video)
Steps: 1. Show BRHMC the list of modes: the 11 modes of IRR Sec. 26.1, with no "Shopping". 2. Show the opening quorum: a majority of the whole BAC, with the Chair or Vice-Chair present (Sec. 42.2); observers are invited but their absence does not stop the opening (Sec. 43.2). 3. Show that the opening video is required for Competitive Bidding of Goods above ₱10,000,000 (Sec. 38.3). 4. Ask BRHMC to confirm BPMS follows the IRR on all three.
Expected: BRHMC confirms, or names an exception (e.g. a stricter internal rule). Write any exception in Remarks.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-18 · Early Procurement Activities**
Sign in as: HoPE — Dr. Victoria Lim (v.lim@bpms.local)
Screen: Planning → Indicative APP; Award → an award
Steps: 1. Show BRHMC that approving the Indicative APP no longer asks for an EPA confirmation: under IRR Sec. 12.2, approval is what lets procurement start. 2. Show that the Notice of Award checks that the CAF is issued and the Final APP is approved (Sec. 12.4). 3. Tell BRHMC that BPMS still needs the Final APP before a Purchase Request, so bidding before the budget is final (true early procurement) is not supported yet. Ask whether BRHMC does early procurement and needs it.
Expected: BRHMC confirms the checks, and says whether early procurement before the final budget is needed. Write the answer in Remarks.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-19 · Values still shown as pending**
Sign in as: Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Contracts → the radiography contract
Steps: 1. Show BRHMC each note that says "pending BRHMC validation": the signing order (Signatures tab), the close-out checklist and the rating criteria (Close-out & rating tab). The performance security minimum and the variation limit now follow the IRR (Sec. 68.4, 71.1.1); ask only which security forms BRHMC accepts. 2. For each, ask for the value BRHMC uses and where it comes from (memo, office order, or law).
Expected: BRHMC gives each value with its source. Write them in Remarks, one per line.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

## Part 3 — New since Batch 1

Before Part 3: pull the latest version, close both BPMS windows, double-click `testing\update.bat` (it keeps your Batch 1 records), then `testing\start.bat`.

**B2-20 · Create a staff account with a role**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Administration → Users
Steps: 1. Click **New user**. Name "Test Budget Assistant", position "Administrative Assistant (test)", email test.budget@bpms.local, an office from the list, scope Own office. 2. Choose the role **Budget Officer**, basis "Office Order 2026-TEST", and click **Create account**; confirm your password. 3. Copy the one-time password shown. 4. Sign out. On the sign-in page, type test.budget@bpms.local and the one-time password, and click **Sign in**.
Expected: The account is created and a one-time password is shown once. The new person signs in and sees the Budget screens.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-21 · Nobody changes their own account (negative)**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Administration → Users → Kevin Dizon
Steps: 1. Open your own account. 2. Look for **Lock account**, **Disable account** or **Assign role**.
Expected: Lock and Disable are not offered and **Assign role** is greyed out: another administrator must change your account.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-22 · End a role, then disable the account**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Administration → Users → Test Budget Assistant
Steps: 1. On the Roles & permissions tab, click **End** on Budget Officer, give the reason "Test: role no longer needed" and confirm your password. 2. Click **Disable account**, reason "Test: account no longer needed". 3. Sign out and try to sign in as test.budget@bpms.local (negative).
Expected: The ended role stays listed with who ended it and why. The disabled account cannot sign in.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-23 · Record the supplier's receipt of the Notice of Award**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Award → the radiography award
Steps: 1. Click **Record supplier's receipt**. Received by "Juan Dela Cruz, Owner (test)", date today. Click **Record receipt**. 2. Click **Record PhilGEPS posting**, reference "PG-TEST-AWARD-01", and click **Record reference**. 3. Try to record the receipt again (negative).
Expected: Both are recorded with your name and the time. The screen says BPMS did not post to PhilGEPS. A second receipt is refused.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-24 · Record the supplier's receipt of the Notice to Proceed**
Sign in as: Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Contracts → the radiography contract → Notice to Proceed
Steps: 1. If the contract is still at "NTP issued", click **Record supplier's receipt**, received by "Juan Dela Cruz, Owner (test)", date today. 2. Click **Record PhilGEPS posting**, reference "PG-TEST-CONTRACT-01".
Expected: Both are recorded. If the contract has moved past "NTP issued", step 1 is not offered; record the PhilGEPS reference only.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-25 · Performance security minimum (IRR Sec. 68.4)**
Sign in as: Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Contracts → a contract not yet at "NTP issued" → Performance security
Steps: 1. Click to record the performance security and choose **Surety bond callable upon demand**. Note the amount that fills in. 2. Lower the amount by 1.00 and save (negative). 3. Choose **Bank draft/guarantee** and check the amount changes.
Expected: The amount fills in with 30% of the contract price for a surety bond and 5% for a bank guarantee (Goods). An amount below the minimum is refused with the IRR section.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-26 · Variation limit (IRR Sec. 71.1.1)**
Sign in as: Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Contracts → the radiography contract → Variations
Steps: 1. Click **Record variation**, type Variation order, increase the amount by 11% of the original price, with the other required fields, and save without ticking **The HoPE approved this increase** (negative). 2. Tick it and save again. 3. Record another increase that brings the total above 20% (negative).
Expected: Step 1 is refused: above 10% needs the HoPE. Step 2 is saved. Step 3 is refused: 20% is the limit.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-27 · Protest deadlines (IRR Sec. 83)**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Bidding → Protests → New filing
Steps: 1. Record a motion for reconsideration from a bidder of an activity under evaluation, with the date the bidder received the decision 5 days ago (negative). 2. Record it again with today's date. 3. Record a **protest** from the same bidder before the motion is resolved (negative). 4. Open the motion and check its decision due date.
Expected: Step 1 is refused as late (3 days). Step 2 is recorded with a decision due 7 days from today. Step 3 is refused: a protest needs a denied request for reconsideration first.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-28 · IRR deadline checks on the Calendar of Activities**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Procurement → Activities → an activity in preparation → Calendar of Activities
Steps: 1. Set the bid deadline only 2 days after today. 2. Look at the top of the Calendar of Activities. 3. Set it on a Saturday.
Expected: A warning lists the IRR rules not met: posting at least 7 days before the deadline (Sec. 50.3), and a deadline on a non-working day (Sec. 67.3). On this test computer it is a warning; on the real server, posting is blocked until fixed. The minimum bid security per form (Sec. 56.2) is shown.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-29 · Observer invitations (IRR Sec. 43)**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Bidding → Openings → an activity receiving bids → Observers
Steps: 1. Under Observer invitations, click **Record invitation**: COA representative, a name, an organization, a date 6 days ago, letter reference "BAC-INV-TEST-01". 2. Read the warning. 3. Try a date in the future (negative).
Expected: The invitation is kept. The warning names the private-group and CSO observers still to invite 5 days before the opening. A future date is refused.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-30 · Staff password: one-time password and change**
Sign in as: 1) Admin — Kevin Dizon (k.dizon@bpms.local), 2) the account from B2-20 (or any staff account other than your own)
Screen: Administration → Users → the account
Steps: 1. As Kevin Dizon, open the account and click **Issue a one-time password**; copy it. 2. Sign out and sign in with that account and the one-time password. 3. On **Change password**, enter the one-time password and a new one of 12 or more characters. 4. Sign out and sign in with the new password.
Expected: After step 2 the screen goes straight to Change password; nothing else works until it is changed. Step 4 signs in normally. (Afterwards, sign in to that account with its new password from now on.)
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-31 · Supplier beneficial ownership (IRR Sec. 82)**
Sign in as: 1) Supplier A at `/portal/login` (private window), 2) Legal — Atty. Benjamin Cruz (b.cruz@bpms.local)
Screen: Supplier portal → Company profile; then Suppliers → Supplier A
Steps: 1. As Supplier A, under Beneficial owners add one person with 60% and submit the declaration. 2. Try two people with 60% each (negative). 3. As Atty. Cruz, open Supplier A and look for the owners.
Expected: The declaration is saved; shares above 100% are refused. Legal staff see the owners.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-32 · Invitation to Bid form**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Procurement → Activities → the radiography activity → Invitation to Bid
Steps: 1. Open the **Invitation to Bid** tab. 2. Click **Print ITB** and save as PDF.
Expected: The ITB follows the GPPB Section I wording with the project, ABC in words and figures, delivery period, deadline and opening from the calendar. Office hours, the documents fee and the eligibility choice are blanks to fill in by hand.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-33 · New staff appear in people pickers**
Sign in as: 1) Admin — Kevin Dizon (k.dizon@bpms.local), 2) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Administration → Users; then BAC → Committees
Steps: 1. As Kevin Dizon, create an account "Test BAC Member" in the BAC office with the role BAC Member. 2. Sign out. As Carmela De Guzman, open BAC → Committees and add a member to the BAC.
Expected: "Test BAC Member" is in the list of people to choose.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-34 · Staff forgot password**
Sign in as: nobody (signed out)
Screen: the sign-in page → Forgot your password?
Steps: 1. Click **Forgot your password?**, enter c.deguzman@bpms.local and click **Send reset code**. 2. Double-click `testing\show-codes.bat` and copy the code for that email. 3. Enter the code and a new password of 12 or more characters. 4. Sign in with the new password. 5. Try the same code again (negative).
Expected: The password changes and sign-in works. A used code is refused. (Afterwards Carmela's password is the new one, not "password".)
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-35 · IRR due dates and late questions**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Procurement → Activities → the radiography activity → Calendar of Activities; Clarifications
Steps: 1. Read "IRR periods for this procurement". 2. On an activity receiving bids, issue a bid bulletin within 7 days of the deadline without moving the deadline. 3. Open Clarifications and look at a question received close to the deadline.
Expected: Step 1 lists due dates (bid validity, post-qualification, HoPE action, contract signing, award) with the IRR sections, marked done or overdue. Step 2 is shown as an IRR problem (on the real server it is refused). Step 3 marks the question as received less than 10 days before the deadline.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-36 · Bid forms on the supplier portal**
Sign in as: Supplier A at `/portal/login` (private window)
Screen: Supplier portal → Opportunities → an opportunity → Bid forms
Steps: 1. Open the **Bid forms** tab. 2. Click **Print bid forms** and save as PDF.
Expected: The Bid Form and the Bid Securing Declaration print in the GPPB wording with the project number and your company name; prices, signatures and the jurat are blank to complete.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-37 · Administration on the server**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Administration → Policies; Reference data; Modules; Audit trail
Steps: 1. Open Policies and find "procurement.modes" or "contract.performance_security": the versions show the IRR section. 2. In Reference data → Calendar, add a holiday "Test holiday" on a weekday next month. 3. In Modules, try to switch off Audit (negative), then switch off and on a non-core module with a reason. 4. Open the Audit trail and find the holiday and module changes.
Expected: Policies and lists show the IRR sources. The holiday is saved and later deadline checks treat that day as non-working. Audit cannot be switched off. The changes appear in the audit trail with your name.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-38 · Signatories**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Administration → Signatories
Steps: 1. For **Chief Accountant**, click **Designate**: Teresita Aquino, basis "Office Order 2026-TEST-01", from today; confirm your password. 2. For **Supply and/or Property Custodian**, designate Rolando Mendoza the same way. 3. Try to designate yourself (negative: you are not in the list). 4. Designate a different person as Chief Accountant from next month.
Expected: Each position shows its holder and basis. You cannot pick yourself. After step 4 Teresita's designation ends the day before the new one; both stay listed.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-39 · Forms use the signatories**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local), then Inspector — Rolando Mendoza (r.mendoza@bpms.local)
Screen: Budget → CAFs → a CAF; Contracts → the contract → Deliveries & inspection → View IAR
Steps: 1. Print the CAF. 2. Print the IAR.
Expected: The CAF "Certified correct" line names the Chief Accountant from B2-38 (PD 1445 Sec. 86). The IAR acceptance names the Supply and/or Property Custodian (COA GAM Appendix 62).
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-40 · Purchase Request in the COA format**
Sign in as: Radiology — Dr. Joel Morales (j.morales@bpms.local)
Screen: Procurement → Purchase Requests → New, then the PR form tab
Steps: 1. Create and submit a new PR. 2. Open the PR form tab and print it.
Expected: The PR number is serial-month-year (e.g. 0002-11-2027). The printout follows COA GAM Appendix 60: entity name, fund cluster, office/section, PR No., responsibility center code, date, stock/property no., unit, item description, quantity, unit cost, total cost, purpose, Requested by and Approved by.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-41 · Close-out with the IRR warranty**
Sign in as: Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Contracts → a completed contract → Close-out & rating
Steps: 1. Record the close-out without choosing the kind of goods (negative). 2. Enter retention 6% (negative). 3. Choose "Non-expendable supplies", leave retention blank, and record the close-out.
Expected: Steps 1 and 2 are refused with IRR Sec. 90.1. Step 3 closes the contract and shows the warranty running one year from acceptance with 1% retention.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-42 · Procurement Monitoring Report**
Sign in as: HoPE — Dr. Victoria Lim (v.lim@bpms.local)
Screen: Reports → Procurement Monitoring Report (PMR)
Steps: 1. Run it for fiscal year 2027 (and semester 2). 2. Export to Excel.
Expected: One row per procurement with the GPPB PMR columns and the actual dates from the records (opening, evaluation, post-qualification, NOA, contract signing, NTP, delivery), the fund, ABC and contract cost. BPMS does not submit it to the GPPB.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-43 · BRHMC settings**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Administration → BRHMC settings
Steps: 1. Open **Performance security forms accepted**, untick everything except "Performance Securing Declaration" and save (negative). 2. Tick cash and bank only, basis "Office Order 2026-TEST-02", confirm your password. 3. Change **How approvals count as signatures** to Electronic. 4. Sign in as Dr. Joel Morales and open the screen (read-only).
Expected: Step 1 is refused (at least one of cash, bank or surety). Each saved setting shows its basis and start date. Dr. Morales sees the settings but no Change buttons. IRR rules (rates, deadlines) are not on this screen.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-44 · Settings take effect**
Sign in as: Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Contracts → a contract → Performance security; then any printable form
Steps: 1. With B2-43 saved, record a surety bond. 2. Print any form (CAF, PR, APP).
Expected: The surety bond is refused ("BRHMC does not accept this form"); only cash and bank minimums are listed. The printout ends with the line "Approved and signed electronically in BPMS…". Set the signature method back to Wet and the line disappears.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-45 · Offices and roles on screen**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Administration → Offices; Administration → Roles & Permissions
Steps: 1. **Add office**: code TSTU, "Test Unit", type Unit, under Hospital Operations. 2. Edit it: rename to "Testing Unit" with a reason. 3. Try to deactivate Radiology (negative: staff still belong to it). 4. Deactivate Testing Unit. 5. Edit a role you do not hold (e.g. Planning Officer), remove one permission, give a reason and confirm your password. 6. Try to edit the System Administrator role (negative).
Expected: Steps 1, 2, 4 and 5 succeed and appear in the Audit Trail. Step 3 is refused (staff still assigned). Step 6 is refused: you hold that role, and an administrator role can never get procurement or approval permissions.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-46 · End a list item, withdraw a holiday**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Administration → Reference Data → Lists, then Calendar
Steps: 1. Add an item to a BRHMC list, then **End-date** it with a reason. 2. Look for End-date on an IRR item such as a procurement mode (it is not offered). 3. Add a holiday on a working day, then **Withdraw** it with a reason.
Expected: The ended item stays listed as ended. IRR items cannot be ended. The withdrawn holiday stays listed as withdrawn and that day counts as a working day again. Both actions are in the Audit Trail.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-47 · New role**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Administration → Roles & Permissions → New role
Steps: 1. Create "pharmacy_reviewer" — "Pharmacy reviewer". 2. In the editor that opens, tick "View the office hierarchy", give a reason and confirm your password. 3. Try creating the same code again (negative).
Expected: The role is created empty, then holds the one permission. Step 3 is refused (code taken). Both changes are in the Audit Trail.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-48 · Policy version from the screen**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Administration → Policies & Rules → a BRHMC setting policy (e.g. contract.performance_rating) → New draft version
Steps: 1. Prepare a draft with a legal source, change a rule value, effective today. 2. **Activate version** and confirm your password.
Expected: The new version is in force with the new value; the previous version shows as superseded, not overwritten. The activation is in the Audit Trail.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-49 · Supplier bid forms (GPPB PBD)**
Sign in as: a supplier account on the portal
Screen: Portal → Opportunities → a posted opportunity → Forms
Steps: 1. Tick all forms and print. 2. Change "Your kind of organization" and look at the Omnibus Sworn Statement. 3. Open an Infrastructure opportunity, if one is posted.
Expected: Goods: Bid Form, both Price Schedules, Omnibus Sworn Statement, Bid Securing Declaration, each on its own page in the GPPB wording, with BRHMC, the project ID and title and your company filled in; no prices filled in. The sworn-statement clauses change with the organization kind. Infrastructure: the Infrastructure Bid Form ("execute the Works", "Detailed Estimates") and the Bid Securing Declaration with the table of fines; no Price Schedules.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**B2-50 · Starting values and the close-out checklist**
Sign in as: Admin — Kevin Dizon (k.dizon@bpms.local), then Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Administration → BRHMC settings; then Contracts → a completed contract → Close-out & rating
Steps: 1. Run testing/update.bat, then open BRHMC settings. 2. As Rhea, record a close-out with one checklist item unticked (negative). 3. Tick every item and record it.
Expected: Every setting shows a value and its source (IRR section or "BPMS starting value"), none says "Not set". Step 2 is refused and names the unticked item. Step 3 closes the contract. Changing the checklist in BRHMC settings changes the items shown.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

