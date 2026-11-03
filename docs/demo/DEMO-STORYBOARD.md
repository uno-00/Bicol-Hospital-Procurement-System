# BPMS Demo Recording Storyboard

A short screen recording, about 10 minutes, of the main flow: one project, the digital radiography upgrade, from the Budget Call to a closed contract. Recorded on a laptop running BPMS locally.

## How to record

Record while running the flow once, in clips, then join the clips.

1. Run `testing\setup.bat`, then `testing\start.bat`.
2. Follow the Batch 1 test steps (testing page, Batch 1) in order. Do every step, but **record only the clips below**. Everything else is done off camera.
3. Cut the waiting: sign-ins, page loads, and the 15 minutes before the bid deadline (P3-11 to P3-17).
4. Record the voice-over while clicking, or add it afterwards from the "Say" column.

Before recording:

- Zoom the browser to 125% and close other tabs.
- Mute notifications.
- Use a private window for the supplier portal.
- Every staff password is `password`.

## Narration

Talk while clicking, one or two sentences per clip (the "Say" column). Say why a step matters, not which button you press; the video already shows that. Name the role when you switch accounts ("Now as the BAC Chairperson…"). Stay quiet during waits so they can be cut.

**Opening (about 15 seconds, on the sign-in page):** "This is the BRHMC Procurement Management System. We'll follow one project, a digital radiography upgrade, from the Budget Call to the closed contract, showing who does each step."

**Closing (about 10 seconds, after clip 19):** "Every step links back to the plan and budget it came from, and every action is recorded. Values marked test entry are placeholders until BRHMC confirms them."

## Clips

Each clip is 20 to 40 seconds. "Case" is the Batch 1 test case where the clip is recorded.

| # | Case | Signed in as | On screen | Say |
|---|---|---|---|---|
| 1 | P1-02 | Budget — Joselito Ramos | Upload the memorandum and open the FY 2027 Budget Call | Planning starts with the Budget Call. It cannot open without its memorandum. |
| 2 | P1-05 | Radiology — Dr. Joel Morales | Scroll the filled proposal form (items, market scoping, TOR), click **Save and submit** | The end-user prepares the project proposal in the official forms. Every later step links back to it. |
| 3 | P1-09 | Budget — Joselito Ramos | Approve the proposal, open its History tab | Each approval is recorded with the name and time. |
| 4 | P1-12 | Budget — Joselito Ramos | Generate the BP202 / WFP, click **Print BP Form 202** | The PPMPs roll up from office to agency, and the BP Form 202 and WFP are generated from them. |
| 5 | P1-13 | HoPE — Dr. Victoria Lim | Rank the projects and record the selection with a reason | The HoPE ranks and selects the projects. A reason is kept for each project left out. |
| 6 | P1-16 | HoPE — Dr. Victoria Lim | Approve the Indicative APP, confirm the password | The Indicative APP holds only the selected projects, and approving it asks for the password again. |
| 7 | P2-07 | BAC Sec — Carmela De Guzman | Open the approved Final APP, click **Print APP form** | After the funds are allocated, the Final APP is approved and prints in the GPPB standard form. |
| 8 | P3-03 | Radiology — Dr. Joel Morales | Create the Purchase Request from the plan line, click **Submit PR** | A Purchase Request starts from an approved plan line and cannot go above it. |
| 9 | P3-06 | Budget — Joselito Ramos | Issue the CAF, then open Budget → Ledger | The CAF commits the funds. The ledger shows the amount moving from reserved to committed. |
| 10 | P3-14 | Supplier A (private window) | Join the opportunity, submit the sealed bid, show the receipt | Suppliers register and bid online. Each sealed bid gets a receipt and a fingerprint (hash). |
| 11 | P3-15 | Admin — Kevin Dizon | Bidding → Openings: only receipt numbers, no amounts | Before the opening, nobody can read a bid amount, not even the administrator. |
| 12 | P3-18 | BAC Chair — Dr. Eduardo Bautista | Click **Open bids**, confirm the password; the amounts appear | After the deadline, and with the quorum present, the BAC opens the bids. |
| 13 | P3-19 | BAC Sec — Carmela De Guzman | Bid Abstract tab with both bids and the ranking | The evaluation goes step by step and produces the Abstract of Bids. |
| 14 | P3-22 | HoPE — Dr. Victoria Lim | Click **Approve award**, confirm the password | The award goes to the post-qualified bidder, after the BAC resolution and the legal check. |
| 15 | P3-24 | Procurement — Rhea Salvador | Signatures tab, click **Print contract** | The contract prints in the GPPB Contract Form, filled in from the record. Once signed, it cannot be changed. |
| 16 | P6-04 | Inspector — Rolando Mendoza | Accept the delivery, click **View IAR** | A delivery is accepted only after inspection, recorded on the IAR. |
| 17 | P6-06 | Accountant — Teresita Aquino | Payments tab with the payment and its evidence reference | Payments are recorded from accounting evidence. BPMS tracks them; it never claims to have paid. |
| 18 | P6-08 | BAC Sec — Carmela De Guzman | Click **Close activity** | The procurement is closed, with its full history kept. |
| 19 | After P6-08 | Auditor — Gloria Tan | Reports → Audit trail for the project | The auditor can read the whole chain, from the Budget Call to the closed contract, but cannot change anything. |

## Leave out

- Administration screens, BAC meetings, MYCA, variations and protests
- The negative test cases, except clip 11 (sealed bids)
- Values marked "(test entry)" or "pending BRHMC": avoid zooming in on them. They are placeholders until BRHMC confirms its rules.
