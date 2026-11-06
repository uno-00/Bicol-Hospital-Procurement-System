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

1. **Reset and start.** Double-click `testing\setup.bat` (this resets `bpms_test`), then `testing\start.bat`. The browser opens BPMS. See `testing\README.md` if something fails.
2. **Run the cases in order.** Each phase builds on the one before it. Phase 3 needs the Final APP from Phase 2, which needs the Indicative APP from Phase 1.
3. **Negative cases** (marked "negative") check that the system *refuses* something. There, the refusal is the pass.
4. **Stand-ins.** Rules only BRHMC can decide (such as the supplier rating criteria and the contract signing order) are loaded as local stand-ins. Treat them as correct. Rules the IRR fixes (modes, BAC quorum, opening video, Early Procurement, performance security, variation limits, protest periods, and the bid, post-qualification, conflict-of-interest and supplier document checklists) are loaded from the IRR.
5. **The bid deadline is real.** Bid intake can only be closed after the bid deadline passes. That is why the suppliers are registered first (P3-07, P3-08) and the deadline is set 15 minutes ahead (P3-11).

### How to sign in as someone

Every staff account uses the password **`password`**.

1. Go to `http://127.0.0.1:3000`.
2. Under **Sign in with a role account**, open **Choose an account…** and pick the person the case names, for example "Joselito Ramos — Budget Officer". The form fills in by itself.
3. Click **Sign in as Joselito Ramos**.
4. **To switch person:** click your name at the top right, then **Sign out**, and pick the next person.

**Suppliers sign in somewhere else:** `http://127.0.0.1:3000/portal/login`, with the email and password you gave when registering them. Use a **private or incognito window** for suppliers, so the staff account in your normal window stays signed in.

**Confirm your password.** Some steps ask you to type your password again before acting: issuing a CAF, opening bids, approving the award, signing. Type `password`.

**Supplier email codes.** Emails are not sent on your computer. When a supplier registers or resets a password, double-click `testing\show-codes.bat` and copy the code shown for that email.

### How to record a result

Tick Pass, Fail or Blocked (you could not run it), and write your name and the date. If it fails, write what you saw and the exact message on screen in Remarks, add it to the Defect log at the end, and carry on if you can.

## Accounts

| Short name | Person | Role | Email |
|---|---|---|---|
| Budget | Joselito Ramos | Budget Officer | j.ramos@bpms.local |
| Planning | Liza Mercado | Planning Officer | l.mercado@bpms.local |
| Pathology | Dr. Andrea Villanueva | End user, Pathology | a.villanueva@bpms.local |
| Radiology | Dr. Joel Morales | End user, Radiology | j.morales@bpms.local |
| Med Head | Dr. Ramon Castillo | Division Head, Medical Service | r.castillo@bpms.local |
| BAC Sec | Carmela De Guzman | BAC Secretariat | c.deguzman@bpms.local |
| BAC Chair | Dr. Eduardo Bautista | BAC Chairperson | e.bautista@bpms.local |
| BAC Vice | Engr. Patricia Navarro | BAC Member (Vice-Chairperson) | p.navarro@bpms.local |
| TWG | Mark Anthony Reyes | TWG Evaluator | m.reyes@bpms.local |
| Procurement | Rhea Salvador | Procurement Officer | r.salvador@bpms.local |
| Legal | Atty. Benjamin Cruz | Legal Officer | b.cruz@bpms.local |
| HoPE | Dr. Victoria Lim | Head of the Procuring Entity | v.lim@bpms.local |
| Accountant | Teresita Aquino | Accountant | t.aquino@bpms.local |
| Inspector | Rolando Mendoza | Inspection Officer | r.mendoza@bpms.local |
| Auditor | Gloria Tan | COA Auditor | g.tan@bpms.local |
| Observer | Nestor Villareal | Observer | n.villareal@bpms.local |
| Admin | Kevin Dizon | System Administrator | k.dizon@bpms.local |
| Supplier A, B, C | Test suppliers you register in P3-07 | Supplier | supplier-a@test.local, supplier-b@test.local, supplier-c@test.local |

---

## Phase 1 — Planning and the Indicative APP

**P1-01 · Opening a Budget Call needs its memorandum (negative)**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: Planning → Budget Calls
Steps: 1. Open Planning → Budget Calls and create a new Budget Call. 2. Fill in: fiscal year 2027, title "Budget Call for FY 2027", opening date today, closing date a month from now, instructions "Prepare one proposal per project." Save it. 3. Without attaching any file, try to open the Budget Call.
Expected: The system refuses to open it and says the Budget Call memorandum is required.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-02 · Open the Budget Call**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: the Budget Call from P1-01
Steps: 1. In the Budget Call, upload any PDF as the "Budget Call memorandum". 2. Open the Budget Call.
Expected: The status becomes Open, and the memorandum is listed under its documents.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-03 · Only Budget creates Budget Calls (negative)**
Sign in as: Planning — Liza Mercado (l.mercado@bpms.local)
Screen: Planning → Budget Calls
Steps: 1. Open Planning → Budget Calls. 2. Look for a way to create a new Budget Call.
Expected: No create button is shown, or the system refuses it.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-04 · Create and submit a project proposal (Pathology)**
Sign in as: Pathology — Dr. Andrea Villanueva (a.villanueva@bpms.local)
Screen: Planning → Proposals → New proposal
Steps: 1. Open Planning → Proposals and start a new proposal in the FY 2027 Budget Call. 2. Project title "Chemistry analyzer"; one item: quantity 1, unit "unit", unit cost 2,500,000.00, expense class Capital Outlay; target year 2027. 3. Fill in the objective and justification (any short text). 4. Complete the sections the form marks as required: market scoping, Terms of Reference and the work plan. In the Terms of Reference, the TOR title starts as the project title. Write content under each section, remove one you do not need (for example Warranty), click **Add section** and add "VI. Training of hospital staff" with a line of content, and move it up one place. 5. Click **Save and submit**.
Expected: A proposal number is shown. The status is submitted, waiting for the Division Head. On the proposal's TOR tab, the title and the sections show in the order you left them, including the one you added.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-05 · Create and submit a project proposal (Radiology)**
Sign in as: Radiology — Dr. Joel Morales (j.morales@bpms.local)
Screen: Planning → Proposals → New proposal
Steps: 1. Same as P1-04, with title "Digital radiography upgrade" and unit cost 4,800,000.00 (Capital Outlay). 2. Click **Save and submit**.
Expected: As in P1-04.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-06 · Each office sees only its own proposal (negative)**
Sign in as: Radiology — Dr. Joel Morales (j.morales@bpms.local)
Screen: Planning → Proposals
Steps: 1. Open Planning → Proposals. 2. Look at the list.
Expected: Only "Digital radiography upgrade" is listed. The Pathology proposal is not.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-07 · Endorse both proposals**
Sign in as: Med Head — Dr. Ramon Castillo (r.castillo@bpms.local)
Screen: Planning → Proposals → each proposal
Steps: 1. Open "Chemistry analyzer" and endorse it. 2. Open "Digital radiography upgrade" and endorse it.
Expected: Both show endorsed, waiting for approval.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-08 · Planning cannot approve proposals (negative)**
Sign in as: Planning — Liza Mercado (l.mercado@bpms.local)
Screen: an endorsed proposal
Steps: 1. Open either endorsed proposal. 2. Look for an approve button.
Expected: No approve button, or the system refuses it.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-09 · Approve both proposals**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: Planning → Proposals → each proposal
Steps: 1. Approve "Chemistry analyzer". 2. Approve "Digital radiography upgrade". 3. Open the history of one of them.
Expected: Both are approved. The history lists submitted, endorsed and approved, each with a name and time.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-10 · Each office generates only its own PPMP**
Sign in as: 1) Pathology — Dr. Andrea Villanueva (a.villanueva@bpms.local), then 2) Radiology — Dr. Joel Morales (j.morales@bpms.local)
Screen: Planning → PPMP
Steps: 1. As Dr. Andrea Villanueva, open Planning → PPMP and click **Generate my office's PPMP**. Look at the window before clicking anything else: its title names Pathology, and there is no way to choose another office. 2. Click **Generate PPMP**. 3. Sign out. As Dr. Joel Morales, open Planning → PPMP and click **Generate my office's PPMP**, then **Generate PPMP**. 4. Still as Dr. Joel Morales, look at the PPMP list.
Expected: Step 1: the window is for Pathology only, with no office to pick, and lists "Chemistry analyzer" but not "Digital radiography upgrade". Step 2 opens the Pathology PPMP. Step 3: the window is for Radiology and lists only "Digital radiography upgrade". Step 4: Radiology sees its own PPMP but not Pathology's. Mark Fail if either office could pick or see the other office's PPMP.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-11 · Division and agency PPMP**
Sign in as: 1) Med Head — Dr. Ramon Castillo (r.castillo@bpms.local), then 2) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Planning → PPMP
Steps: 1. As Dr. Ramon Castillo, prepare the Medical Service division PPMP and consolidate it. 2. Sign out. As Carmela De Guzman, prepare the agency PPMP and consolidate it.
Expected: The division PPMP holds both projects; the agency PPMP rolls them up.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-12 · Generate the BP202 / WFP**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: Planning → BP202 / WFP
Steps: 1. Open Planning → BP202 / WFP in the left menu (FY 2027). 2. Click **Generate from** the agency PPMP (or **Generate BP202 and WFP**), and confirm.
Expected: The BP202 / WFP is generated from the agency PPMP of P1-11, listing the approved projects. **Print BP Form 202** and the WFP tab show the forms.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-13 · Rank and select projects**
Sign in as: HoPE — Dr. Victoria Lim (v.lim@bpms.local)
Screen: Planning → Ranking & Selection
Steps: 1. Open Planning → Ranking & Selection, click **New ranking round**, choose FY 2027, and create it. 2. Put "Digital radiography upgrade" as rank 1 and "Chemistry analyzer" as rank 2. 3. Complete the ranking. 4. Record the selection: Digital radiography upgrade **Selected**, Chemistry analyzer **Not selected**. Give a reason for the project left out, e.g. "Not within the FY 2027 ceiling (test)". 5. Click **Record selection**.
Expected: The round shows the ranks and the selection, with the reason kept.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-14 · Generate and submit the Indicative APP**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Planning → Indicative APP
Steps: 1. Open Planning → Indicative APP, click **New version** for FY 2027 and confirm. 2. Click **Submit for budget review**.
Expected: The APP holds only "Digital radiography upgrade".
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-15 · HoPE cannot approve before the budget review (negative)**
Sign in as: HoPE — Dr. Victoria Lim (v.lim@bpms.local)
Screen: Planning → Indicative APP → the FY 2027 APP
Steps: 1. Open the APP. 2. Try to approve it.
Expected: No approve button yet, or the system refuses it: the budget review comes first.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-16 · Budget review, approval and lock**
Sign in as: 1) Budget — Joselito Ramos (j.ramos@bpms.local), 2) HoPE — Dr. Victoria Lim (v.lim@bpms.local), 3) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Planning → Indicative APP → the FY 2027 APP
Steps: 1. As Joselito Ramos, click **Mark as reviewed**. 2. Sign out. As Dr. Victoria Lim, approve the APP. If asked, confirm your password (`password`). 3. Sign out. As Carmela De Guzman, lock the APP.
Expected: The APP is approved, then locked.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-17 · DBM package**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: Planning → DBM packages
Steps: 1. Open Planning → DBM packages and prepare a package from the locked FY 2027 APP, title "FY 2027 budget proposal package". 2. Attach any PDF as the transmittal letter. 3. Record the DBM submission: reference "DBM-TEST-0001", today's date, with a PDF as evidence.
Expected: The package lists its documents and the submission, marked as recorded by staff. It never says BPMS sent anything to DBM.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P1-18 · The auditor reads but cannot change anything (negative)**
Sign in as: Auditor — Gloria Tan (g.tan@bpms.local)
Screen: Planning screens
Steps: 1. Open the Budget Call, a proposal and the Indicative APP. 2. Look for any button that changes them.
Expected: Everything is visible, with its history. No change buttons are shown, or each one is refused.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

---

## Phase 2 — Budget allocation and the Final APP

**P2-01 · Record the funds**
Sign in as: Planning — Liza Mercado (l.mercado@bpms.local)
Screen: Budget → Funds
Steps: 1. Open Budget → Funds and add a fund: title "GAA 2027 — MOOE", fiscal year 2027, source General Appropriations Act, class MOOE, amount 3,000,000.00, legal basis "GAA FY 2027 (test)", allotment reference "SARO-TEST-001". 2. Click **Record fund**. 3. Add a second fund the same way: "GAA 2027 — Capital Outlay", class Capital Outlay, amount 6,000,000.00, allotment reference "SARO-TEST-002". Click **Record fund**.
Expected: Both funds are recorded, each with its legal basis.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P2-02 · Budget cannot record funds (negative)**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: Budget → Funds
Steps: 1. Open Budget → Funds. 2. Look for a way to add or record a fund.
Expected: Not offered, or refused.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P2-03 · Allocate to Medical Service and confirm**
Sign in as: 1) Planning — Liza Mercado (l.mercado@bpms.local), then 2) Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: Budget → Allocations
Steps: 1. As Liza Mercado, create an allocation for Medical Service, FY 2027: 3,000,000.00 from the MOOE fund and 6,000,000.00 from the Capital Outlay fund. 2. Click **Submit for confirmation**. 3. Still as Liza Mercado, look for **Confirm allocation** (negative: it should not be there or should be refused). 4. Sign out. As Joselito Ramos, open the allocation and click **Confirm allocation**.
Expected: Step 3 is not allowed. After step 4 the allocation is confirmed and in force.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P2-04 · No allocation beyond the fund (negative)**
Sign in as: Planning — Liza Mercado (l.mercado@bpms.local)
Screen: Budget → Allocations
Steps: 1. Create an allocation for Nursing of 1,000,000.00 from the MOOE fund (it is already fully allocated). 2. Try to submit it.
Expected: Refused, showing what remains in the fund.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P2-05 · Final PPMP**
Sign in as: 1) Med Head — Dr. Ramon Castillo (r.castillo@bpms.local), then 2) Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: Budget → Final PPMP
Steps: 1. As Dr. Ramon Castillo, open Budget → Final PPMP and prepare the Medical Service Final PPMP for FY 2027. Check that it holds "Digital radiography upgrade" on the Capital Outlay fund. 2. Click **Submit for budget approval**. 3. Sign out. As Joselito Ramos, open it and click **Approve Final PPMP**.
Expected: The Final PPMP holds the selected project and is approved.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P2-06 · A division cannot approve its own plan (negative)**
Sign in as: Med Head — Dr. Ramon Castillo (r.castillo@bpms.local)
Screen: Budget → Final PPMP
Steps: Do this before step 3 of P2-05: 1. Open the submitted Final PPMP. 2. Look for **Approve Final PPMP**.
Expected: Not offered, or refused.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P2-07 · Final APP**
Sign in as: 1) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local), 2) HoPE — Dr. Victoria Lim (v.lim@bpms.local), 3) BAC Sec again
Screen: Budget → Final APP
Steps: 1. As Carmela De Guzman, open Budget → Final APP, consolidate the FY 2027 Final APP (fill in "What this version changes", e.g. "First Final APP for FY 2027 (test)") and click **Submit for HoPE approval**. 2. Sign out. As Dr. Victoria Lim, click **Approve Final APP**. 3. Sign out. As Carmela De Guzman, click **Lock version**. 4. Try to consolidate it again without changes (negative).
Expected: The Final APP is approved and locked. Step 4 is refused.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P2-08 · Budget records follow office scope (negative)**
Sign in as: Pathology — Dr. Andrea Villanueva (a.villanueva@bpms.local)
Screen: Budget → Allocations
Steps: 1. Open Budget → Allocations (if the menu shows it). 2. Look for the Medical Service allocation.
Expected: Pathology does not see it.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

---

## Phase 3 — From the Purchase Request to the Notice to Proceed

**P3-01 · Form the BAC**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: BAC → Committees
Steps: 1. Open BAC → Committees and click **Constitute the BAC** (top right, or in the empty Bids and Awards Committee tab). Name "BRHMC Bids and Awards Committee", mandate "Conducts the procurement of BRHMC (test)", Office Order No. "2026-001", effective date 2026-01-01. 2. Under Members, add Dr. Eduardo Bautista as **Chairperson**. 3. Add Engr. Patricia Navarro as **Vice-Chairperson**. 4. Open the member list again and look for Kevin Dizon (System Administrator) (negative). 5. Click **Constitute BAC**.
Expected: The BAC appears with Dr. Bautista as Chairperson and Engr. Navarro as Vice-Chairperson. In step 4 Kevin Dizon is not offered: a platform administrator cannot sit on the BAC. (**Constitute a TWG** and **Assign TWG** are not part of this case.)
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-02 · A PR cannot exceed its plan line (negative)**
Sign in as: Radiology — Dr. Joel Morales (j.morales@bpms.local)
Screen: Procurement → Purchase Requests → New
Steps: 1. Open Procurement → Purchase Requests and start a new PR. 2. Choose the approved plan line "Digital radiography upgrade". 3. Add one line: "Digital radiography system", unit "lot", quantity 1, unit cost 4,800,000.01. 4. Try to save.
Expected: Refused: the PR is above its plan line.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-03 · Create and submit the Purchase Request**
Sign in as: Radiology — Dr. Joel Morales (j.morales@bpms.local)
Screen: Procurement → Purchase Requests → New
Steps: 1. Start the PR again from "Digital radiography upgrade". 2. Purpose "Upgrade of the radiography room to digital." One line: "Digital radiography system", specification "Flat-panel detector, 43 x 43 cm", unit "lot", quantity 1, unit cost 4,800,000.00. 3. Save it. Open the **Documents** tab, upload any PDF and choose the type "Terms of Reference / specifications". 4. Click **Submit PR**.
Expected: A PR number in the COA format serial-month-year (e.g. 0001-11-2027) is shown; the status is Submitted.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-04 · Another office cannot act on the PR (negative)**
Sign in as: Pathology — Dr. Andrea Villanueva (a.villanueva@bpms.local)
Screen: Procurement → Purchase Requests
Steps: 1. Open Procurement → Purchase Requests. 2. Look for the Radiology PR.
Expected: It is not listed, or it opens with no action buttons.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-05 · Endorse and approve the PR**
Sign in as: 1) Med Head — Dr. Ramon Castillo (r.castillo@bpms.local), then 2) Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Procurement → Purchase Requests → the PR
Steps: 1. As Dr. Ramon Castillo, open the PR and click **Endorse PR**. 2. Sign out. As Rhea Salvador, open it and click **Approve PR**. 3. Open Budget → Ledger (any Budget account can check, e.g. Joselito Ramos).
Expected: The PR is approved. The ledger shows a 4,800,000.00 reservation for this PR.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-06 · Prepare and issue the CAF**
Sign in as: Budget — Joselito Ramos (j.ramos@bpms.local)
Screen: the PR, then Budget → CAFs
Steps: 1. Open the approved PR and click **Prepare CAF**. Object of expenditure "5-06-04-020 Medical equipment". 2. Click **Issue CAF**. When asked for your password, first type a wrong one (negative), then `password`. 3. Open the printable CAF.
Expected: The wrong password is refused. The CAF gets a number (CAF-2027-…). The ledger shows the reservation became a commitment. The printout says the official layout is not configured yet.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-07 · Register three suppliers**
Sign in as: no staff account; use a **private or incognito window**
Screen: `http://127.0.0.1:3000/portal/register`
Steps: Do this three times, for Supplier A, B and C. 1. Open `/portal/register`. 2. Company: name "Supplier A Medical Inc." (then B, C), type Corporation, SEC/DTI no. "CS2020000001" (any 5+ characters), TIN in the format 000-000-000-000 (use a different TIN for each, e.g. 111-111-111-001, -002, -003), year 2020, category Medical Equipment, line of business "Supply of medical imaging equipment", address, city, province. Click **Continue**. 3. Representative: full name (5+ characters), position, email supplier-a@test.local (then -b, -c), phone with 10+ digits, password of **at least 12 characters**, e.g. `supplier-pass-2026`. Click **Continue**. 4. Tick both declarations and click **Submit registration**. 5. Click **Enter the verification code**, then double-click `testing\show-codes.bat`, copy the code for that email, paste it and click **Verify email**. 6. Go to `/portal/login` and sign in as the supplier. Open **Documents**, click **Upload** for "PhilGEPS Certificate of Registration (Platinum Membership)", attach a PDF, enter a reference number, issue date and validity date, and click **Upload version**. 7. Click **Submit registration**.
Expected: Each registration shows "Review in progress". Before the email is verified, submitting is refused.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-08 · Validate and approve the suppliers**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Suppliers → Registrations
Steps: For each of the three suppliers: 1. Open it from Suppliers → Registrations. 2. On the Documents tab, click **Mark valid** on both documents and confirm. 3. Click **Approve registration** (if **Start review** is shown first, click it first).
Expected: All three suppliers are approved and eligible.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-09 · Open the procurement activity**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Procurement → Activities
Steps: 1. Open Procurement → Activities and open a procurement activity from the approved PR. 2. Click **Request mode decision**.
Expected: An activity number (PB-2027-…) is shown, waiting for the mode decision.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-10 · The mode is decided by a person**
Sign in as: BAC Chair — Dr. Eduardo Bautista (e.bautista@bpms.local)
Screen: Procurement → Activities → the activity
Steps: 1. Open the activity and look at the mode recommendation. 2. Record the mode decision: choose **Competitive Bidding**, justification "Amount and nature of the item (test)". 3. Click **Approve procurement mode**.
Expected: The system does not pick a mode by itself. Only the modes of the IRR (Sec. 26.1) can be chosen; there is no "Shopping".
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-11 · Calendar of Activities and posting**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Procurement → Activities → the activity
Steps: 1. Click **Start preparation**. 2. In the Calendar of Activities, add the **bid deadline** "Submission and receipt of bids" at **15 minutes from now**, and the **bid opening** "Opening of bids" at **2 minutes after the deadline**, venue "BAC Conference Room". Write the deadline time down. 3. Under postings, record the PhilGEPS reference "TEST-PHILGEPS-0001" with today's date. 4. Click **Publish opportunity**. 5. Click **Open bid intake**.
Expected: The activity is receiving bids. The PhilGEPS entry shows as recorded by staff, not as published by BPMS.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-12 · Clarification and answer**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Procurement → Activities → the activity
Steps: 1. Record a clarification: question "Is a 35 x 43 cm detector acceptable?", asked by "Prospective bidder", channel email. 2. Answer it: "No. The specification requires 43 x 43 cm."
Expected: The answer is saved. (P4-01 checks that the public page shows it without the asker.)
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-13 · Bid intake cannot close before the deadline (negative)**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Bidding → Openings → the activity
Steps: 1. Before the deadline you wrote down, look for **Close bid intake** in the Next step card.
Expected: There is no button. **Close bid intake** is listed under "Waiting on", saying the bid deadline has not passed.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-14 · Join and submit sealed bids** *(before the deadline)*
Sign in as: Supplier A, B and C at `/portal/login` (private window)
Screen: Supplier portal → Opportunities → "Digital radiography upgrade"
Steps: 1. As Supplier A, open the opportunity's submit page before joining (`/portal/opportunities/…/submit`) and check you are told to join first (negative). 2. As Supplier A, B and C in turn, open the opportunity and click **Join opportunity**, then confirm. 3. As Supplier A, click **Submit sealed bid**: attach any PDF and click **Continue**; type the bid price 4,650,000.00 twice and click **Continue**; type the bid security "Bid Securing Declaration" and click **Continue**; tick the declarations, click **Submit sealed bid**, then **Seal and submit**. 4. Do the same as Supplier B with 4,700,000.00. 5. Supplier C does **not** bid now.
Expected: Bidding before joining is refused. Supplier A and B each get a receipt number and a 64-character hash.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-15 · Bids stay sealed (negative)**
Sign in as: 1) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local), then 2) Admin — Kevin Dizon (k.dizon@bpms.local)
Screen: Bidding → Openings → the activity
Steps: 1. As Carmela De Guzman, open Bidding → Openings and look at the received bids. 2. Sign out. As Kevin Dizon, try the same.
Expected: Only receipt numbers and times are shown. No bid amount is readable by anyone, the administrator included.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-16 · A late bid is refused (negative)** *(after the deadline)*
Sign in as: Supplier C at `/portal/login` (private window)
Screen: Supplier portal → the opportunity
Steps: 1. After the deadline you wrote down, try to submit a bid as Supplier C.
Expected: Refused as late; the system records the attempt.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-17 · Close bid intake** *(after the deadline)*
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Bidding → Openings → the activity
Steps: 1. Click **Close bid intake** and confirm.
Expected: Intake is closed, with two bids received.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-18 · Bid opening needs the quorum**
Sign in as: 1) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local), 2) BAC Chair — Dr. Eduardo Bautista (e.bautista@bpms.local)
Screen: Bidding → Openings → the activity
Steps: 1. As Carmela De Guzman, in attendance mark **Dr. Eduardo Bautista** as present. 2. Sign out. As Dr. Eduardo Bautista, click **Open bids** (negative: not enough people present yet). 3. Sign out. As Carmela De Guzman, mark **Engr. Patricia Navarro** present and record the observer **Nestor Villareal**. 4. Sign out. As Dr. Eduardo Bautista, click **Open bids** and confirm your password.
Expected: Step 2 is refused for lack of quorum: a majority of the BAC, with the Chairperson or Vice-Chairperson present (IRR Sec. 42.2). The observer is not required. After step 4 the bids are open and the amounts are readable.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-19 · Evaluation**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local); TWG — Mark Anthony Reyes (m.reyes@bpms.local); BAC Chair — Dr. Eduardo Bautista (e.bautista@bpms.local)
Screen: Bidding → Evaluations → the activity
Steps: 1. As Carmela De Guzman, open BAC & MYCA → Committees & TWG. If no TWG exists yet, click **Constitute a TWG**: name "Technical Working Group — Medical Equipment", code "TWG-ME", a mandate, an Office Order no. and date, and add Mark Anthony Reyes with role **TWG Head**. Then click **Assign TWG**: choose PB-2027-0001 and the TWG, tick eligibility and completeness, technical, financial and post-qualification, and click **Assign TWG**. 2. Open Bidding → Evaluations → the activity and click **Start evaluation**. 3. For each bid click **Record**, **Mark all present**, add a note and **Save findings**. 4. Sign out. As Dr. Eduardo Bautista, click **Confirm** under each bidder's eligibility, choose Eligible and save. 5. Sign out. As Mark Anthony Reyes, on the Technical tab click **Record results**, choose Pass and save, for each bid; then on the Financial tab click **Record** and **Save calculation** for each. 6. Sign out. As Carmela De Guzman, click **Generate Bid Abstract**. 7. Sign out. As Dr. Eduardo Bautista, click **Record ranking**.
Expected: Supplier A ranks first (lowest bid). The abstract lists both bids with their amounts.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-20 · Post-qualification**
Sign in as: BAC Chair — Dr. Eduardo Bautista (e.bautista@bpms.local); TWG — Mark Anthony Reyes (m.reyes@bpms.local)
Screen: Bidding → Evaluations → the activity → Post-qualification
Steps: 1. Post-qualification of rank 1 starts by itself when the ranking is recorded. 2. As Mark Anthony Reyes, open the **Post-qualification** tab, click **Update findings**, mark one item Fail (e.g. the eligibility documents, note "Documents not verified (test)") and the rest Pass, fill in the site visit, and click **Save findings** (this sends them to the BAC Chair). 3. Sign out. As Dr. Eduardo Bautista, click **Declare failed** for Supplier A with a reason, e.g. "Documents not verified (test)". 4. As Mark Anthony Reyes, record findings for rank 2 (Supplier B) and submit them. 5. As Dr. Eduardo Bautista, click **Declare passed** for Supplier B.
Expected: After Supplier A fails, Supplier B is post-qualified next and passes.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-21 · A pending motion blocks the award (negative, then positive)**
Sign in as: 1) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local), 2) BAC Chair — Dr. Eduardo Bautista (e.bautista@bpms.local)
Screen: Bidding → Protests
Steps: 1. As Carmela De Guzman, open Bidding → Protests and receive a motion for reconsideration from Supplier A, with any reason and the date Supplier A received the BAC decision: today. 2. Try to recommend the award (negative). 3. Sign out. As Dr. Eduardo Bautista, resolve the motion (deny it, with a reason).
Expected: Step 2 is refused while the motion is pending. After step 3, the award can be recommended.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-22 · Recommend and approve the award**
Sign in as: 1) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local), 2) Legal — Atty. Benjamin Cruz (b.cruz@bpms.local), 3) HoPE — Dr. Victoria Lim (v.lim@bpms.local)
Screen: Award
Steps: 1. As Carmela De Guzman, record the BAC resolution and recommend the award. 2. Sign out. As Atty. Benjamin Cruz, record the conflict-of-interest check (no relation, beneficial ownership declared). 3. Sign out. As Dr. Victoria Lim, click **Approve award** and confirm your password.
Expected: The award is for Supplier B, the post-qualified bidder, at 4,700,000.00, and is approved.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-23 · Notice of Award**
Sign in as: HoPE — Dr. Victoria Lim (v.lim@bpms.local)
Screen: Award → the award
Steps: 1. Click **Issue Notice of Award** and confirm.
Expected: The NOA is issued with a number. No EPA reason is asked: the system checks that the CAF is issued and the Final APP is approved (IRR Sec. 12.4).
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-24 · Contract, signatures, security and NTP**
Sign in as: 1) Procurement — Rhea Salvador (r.salvador@bpms.local), 2) Legal — Atty. Benjamin Cruz (b.cruz@bpms.local), 3) HoPE — Dr. Victoria Lim (v.lim@bpms.local)
Screen: Contracts
Steps: 1. As Rhea Salvador, open Contracts, click **New contract**, fill in the delivery terms and the warranty, and click **Create contract draft**. 2. Sign out. As Atty. Benjamin Cruz, open the contract, click **Record legal review**, enter remarks and confirm. 3. Sign out. As Dr. Victoria Lim, on the **Signatures** tab click **Record signature** for the supplier (signed by "Representative B Santos", tick that the signed copy was received), then click **Sign as HoPE** and confirm your password. 4. Sign out. As Rhea Salvador, record the performance security: choose the form (the amount fills in with the IRR minimum, e.g. 30% for a surety bond), enter a reference, and validate it. 5. Sign out. As Dr. Victoria Lim, click **Issue Notice to Proceed**.
Expected: The contract is signed and can no longer be edited. The NTP is issued and the activity shows NTP issued.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P3-25 · Scope and read-only checks (negative)**
Sign in as: 1) Pathology — Dr. Andrea Villanueva (a.villanueva@bpms.local), 2) Auditor — Gloria Tan (g.tan@bpms.local)
Screen: Procurement, Award, Contracts
Steps: 1. As Dr. Andrea Villanueva, look for the Radiology procurement, award and contract. 2. Sign out. As Gloria Tan, open the activity, the award and the contract, and look for change buttons.
Expected: Pathology cannot see them. The auditor sees the whole chain with its history but has no change buttons.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

---

## Phase 4 — The supplier portal

**P4-01 · Public opportunity page**
Sign in as: nobody (a private window, signed out)
Screen: `http://127.0.0.1:3000/opportunities`
Steps: 1. Open the list. 2. Open "Digital radiography upgrade".
Expected: Only public details are shown: no bid amounts and no bidder names. The answered clarification from P3-12 is shown without the asker.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P4-02 · Award notices**
Sign in as: Supplier B, then Supplier A, at `/portal/login`
Screen: Supplier portal → Notices
Steps: 1. As Supplier B, open Notices. 2. Click **Mark as read** on one notice and reload the page. 3. Sign out. As Supplier A, open Notices.
Expected: Supplier B was told it won; Supplier A was told it was not awarded. The read mark stays after reloading.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P4-03 · Returned registration and correction**
Sign in as: 1) a new Supplier D (register it like P3-07, email supplier-d@test.local), 2) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Supplier portal; Suppliers → Registrations
Steps: 1. As Supplier D, register, verify the email, and on **Documents** click **Submit registration** without uploading anything. 2. As Supplier D, open Company profile and check it cannot be edited while under review. 3. As Carmela De Guzman, open Suppliers → Supplier registry → Supplier D and click **Return for correction** with the reason "The PhilGEPS certificate is missing." 4. As Supplier D, read the notice, change the website in Company profile and click **Save profile**, upload the PhilGEPS Certificate on **Documents**, and click **Resubmit registration**.
Expected: In step 2 the profile is locked. After step 3 the supplier sees the reason and can edit; after step 4 the registration is under review again.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P4-04 · Clarification question from the portal**
Sign in as: 1) an approved supplier, 2) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Supplier portal → an open opportunity → Clarifications
Steps: This needs an opportunity still open for bids: repeat P3-09 to P3-11 with a new PR, or use one whose deadline has not passed. 1. As the supplier, join it, open the **Clarifications** tab, fill in the section ("Section VII, item 2") and the question (20+ characters), and click **Send question**. 2. As Carmela De Guzman, answer it on the activity. 3. As the supplier, reload the Clarifications tab.
Expected: The supplier sees its own question with the answer. Other suppliers see the answer without the asker's name.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P4-05 · Withdraw a bid before the deadline**
Sign in as: an approved supplier with a bid on an open opportunity
Screen: Supplier portal → the opportunity
Steps: 1. Click **Withdraw bid** and confirm. 2. Click **Submit sealed bid** again and submit a new bid.
Expected: The first bid shows withdrawn and will not be opened; the new bid gets a new receipt.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P4-06 · Password reset**
Sign in as: Supplier A (signed out)
Screen: `http://127.0.0.1:3000/portal/forgot-password`
Steps: 1. Enter supplier-a@test.local and click **Send reset code**. 2. Do it again with nobody@test.local. 3. Open **Enter the reset code**, paste the code from `testing\show-codes.bat`, set a new password of 12+ characters and click **Change password**. 4. Sign in with the old password (negative), then with the new one.
Expected: Steps 1 and 2 give the same answer, so nobody can tell whether an account exists. The old password stops working; the new one works.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P4-07 · Suppliers never reach staff screens (negative)**
Sign in as: any supplier, signed in at `/portal/login`
Screen: staff pages
Steps: 1. In the same window, open `http://127.0.0.1:3000/dashboard`, then `/procurement/activities`.
Expected: The supplier is not let in and sees no staff records.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

---

## Phase 5 — Reports, dashboards, search, notifications

**P5-01 · Report catalogue by role**
Sign in as: 1) Auditor — Gloria Tan (g.tan@bpms.local), 2) Radiology — Dr. Joel Morales (j.morales@bpms.local)
Screen: Reports
Steps: 1. As Gloria Tan, open Reports. 2. Sign out. As Dr. Joel Morales, open Reports.
Expected: The auditor sees all six reports; Radiology sees only the operational ones.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P5-02 · Run reports and export**
Sign in as: Auditor — Gloria Tan (g.tan@bpms.local)
Screen: Reports
Steps: 1. Open **Procurement pipeline** and click **Run report**. 2. Open **Budget utilisation**, choose FY 2027, and click **Run report**. 3. Open **Audit trail**, type `contract` in Record type, and click **Run report**. 4. On one of them, click **CSV**, **XLSX** and **PDF**.
Expected: The pipeline lists the activity. The budget report shows the Medical Service funds. The audit trail shows the contract events with Manila times. The three files download, and the PDF says the official layout is pending.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P5-03 · Run history, and the audit trail is restricted (negative)**
Sign in as: 1) Auditor — Gloria Tan (g.tan@bpms.local), 2) Radiology — Dr. Joel Morales (j.morales@bpms.local)
Screen: Reports → Run history; Reports → Audit trail
Steps: 1. As Gloria Tan, open **Run history**. 2. Sign out. As Dr. Joel Morales, open `http://127.0.0.1:3000/reports/audit-trail`.
Expected: The history lists every run and export with who and when. Radiology is not allowed to open the audit trail.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P5-04 · Dashboards**
Sign in as: 1) Radiology — Dr. Joel Morales (j.morales@bpms.local), 2) HoPE — Dr. Victoria Lim (v.lim@bpms.local)
Screen: Dashboard
Steps: 1. Open the dashboard as Dr. Joel Morales. 2. Sign out. Open it as Dr. Victoria Lim.
Expected: Radiology sees its own work queue. The HoPE also sees management figures: procurements by stage, red flags, budget. "Coming up" shows correct dates.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P5-05 · Search respects scope**
Sign in as: 1) Auditor — Gloria Tan (g.tan@bpms.local), 2) Pathology — Dr. Andrea Villanueva (a.villanueva@bpms.local)
Screen: the search bar at the top
Steps: 1. As Gloria Tan, type the contract number (from P3-24) in the search bar and press Enter. 2. Sign out. Do the same as Dr. Andrea Villanueva.
Expected: The auditor finds the contract; Pathology does not.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P5-06 · Notifications**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: the bell at the top, then Notifications
Steps: 1. Click the bell. 2. Open the Notifications page and click **Mark all as read**. 3. Reload the page.
Expected: Real notifications from the steps above, such as "Procurement mode approved". After marking, unread is 0 and stays 0 after reloading.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

---

## Phase 6 — BAC proceedings and contract implementation

**P6-01 · BAC meeting and minutes**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: BAC → Meetings
Steps: 1. Open BAC → Meetings and schedule a meeting for today. 2. Record attendance. 3. Click **Record meeting as held**. 4. Record the minutes. 5. Record a second version of the minutes **without** a reason (negative), then again **with** the reason "Correction of a typo (test)".
Expected: The correction without a reason is refused. With a reason it is kept as a new version.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P6-02 · BAC resolution**
Sign in as: 1) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local), 2) BAC Chair — Dr. Eduardo Bautista (e.bautista@bpms.local)
Screen: BAC → Resolutions
Steps: 1. As Carmela De Guzman, draft a resolution and click **Submit for approval**. 2. Still as Carmela De Guzman, look for **Approve resolution** (negative). 3. Sign out. As Dr. Eduardo Bautista, click **Approve resolution**. 4. Try to edit the approved resolution (negative).
Expected: The drafter cannot approve. Once approved, the resolution is frozen and cannot be edited.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P6-03 · Milestones and inspector assignment**
Sign in as: 1) Procurement — Rhea Salvador (r.salvador@bpms.local), 2) Radiology — Dr. Joel Morales (j.morales@bpms.local), 3) Inspector — Rolando Mendoza (r.mendoza@bpms.local), 4) BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Contracts → the contract
Steps: 1. As Rhea Salvador, add a milestone "Delivery of the radiography system", due in 30 days. 2. As Dr. Joel Morales, try to add a milestone (negative). 3. As Rolando Mendoza, try to record a delivery (negative: not assigned yet). 4. As Carmela De Guzman, open the contract, click **Assign** on the Inspectors card, choose Rolando Mendoza and click **Assign inspector**. 5. Sign out. As Rolando Mendoza, click **Contracts** in the left menu, then click the radiography contract in the list.
Expected: Steps 2 and 3 are refused. After step 4, the radiography contract appears in Rolando Mendoza's Contracts list and opens; he cannot see the bids.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P6-04 · Delivery, inspection, acceptance**
Sign in as: Inspector — Rolando Mendoza (r.mendoza@bpms.local)
Screen: Contracts → the contract → Deliveries
Steps: 1. Record the delivery for the milestone. 2. Try to accept it before inspecting (negative). 3. Record the inspection. 4. Accept the delivery.
Expected: Acceptance waits for the inspection; after it, the delivery is accepted.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P6-05 · Contract variation**
Sign in as: Procurement — Rhea Salvador (r.salvador@bpms.local)
Screen: Contracts → the contract → Variations
Steps: 1. On the Variations tab, click **Record variation**. Type: Time extension, 15 days, authority reference "HoPE approval (test)", and the other required fields. Click **Record variation** in the window to save it.
Expected: A new contract version is created; the signed version is unchanged and still visible.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P6-06 · Payment tracking**
Sign in as: Accountant — Teresita Aquino (t.aquino@bpms.local)
Screen: Contracts → the contract → Payments
Steps: 1. Try to record a payment of 5,000,000.00, above the contract (negative). 2. Record a payment of 4,700,000.00 with an evidence reference, e.g. "DV-TEST-001". 3. Click **Update to “Voucher prepared”**, then **Update to “Paid per Accounting records”**, each with an evidence reference. 4. Try to move it back (negative).
Expected: Steps 1 and 4 are refused. The screen says the payment is recorded from accounting evidence; BPMS never claims to have paid.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P6-07 · Close-out and rating**
Sign in as: 1) Admin — Kevin Dizon (k.dizon@bpms.local), 2) Procurement — Rhea Salvador (r.salvador@bpms.local), 3) Radiology — Dr. Joel Morales (j.morales@bpms.local)
Screen: Contracts → the contract
Steps: 1. As Kevin Dizon, try to close out the contract (negative). 2. As Dr. Joel Morales, open the contract, go to the **Close-out & rating** tab, and under Supplier performance rating score quality, timeliness and compliance, each from 1 to 5, add a comment and click **Record rating** (the close-out needs the rating first). 3. As Rhea Salvador, on the same tab tick the close-out items, choose the goods delivered, enter the retention percentage and remarks, and click **Record close-out**.
Expected: The administrator is refused. The contract is closed out, and the rating is saved and averaged.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P6-08 · Close the procurement activity**
Sign in as: BAC Sec — Carmela De Guzman (c.deguzman@bpms.local)
Screen: Procurement → Activities → the activity
Steps: 1. Open Procurement → Activities and click the radiography activity. 2. In the Next step card, click **Close activity** and confirm.
Expected: The activity shows closed, with its full history.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

**P6-09 · Flows the developers have not tested yet** *(please try and report what happens)*
Sign in as: as each screen asks (BAC Sec, Planning, HoPE)
Screen: MYCA; BAC → Committees
Steps: 1. MYCA: in a new Phase 1 run, set "requires MYCA" on a proposal, then create the MYCA request and record its issuance. 2. BAC: in BAC → Committees, replace a member of the committee.
Expected: Each completes with a record and history. Report anything that blocks or looks wrong.
Result: ☐ Pass ☐ Fail ☐ Blocked · Tester: ________ · Date: ________ · Remarks: ________________

---

## Defect log

Severity: **High** (blocks the next step, or shows something it must not), **Medium** (wrong result, but there is a way around), **Low** (wording, layout).

| No. | Test case | What happened (and the message on screen) | Screenshot | Severity | Reported by | Date | Status |
|---|---|---|---|---|---|---|---|
| 1 | | | | | | | |
| 2 | | | | | | | |
| 3 | | | | | | | |

## Sign-off

| Round | Cases passed | Cases failed | Blocked | Not run | Tested by | Date |
|---|---|---|---|---|---|---|
| 1 | | | | | | |
| 2 | | | | | | |
