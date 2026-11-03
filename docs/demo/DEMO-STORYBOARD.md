# BPMS Demo Video — Step by Step

A short video, about 10 minutes, showing how one purchase goes through BPMS from start to finish: a digital radiography machine for the Radiology department.

## How to make the video

1. Open the testing page and go through **Batch 1** like a normal test, from P1-01 to the end.
2. Keep your screen recorder ready. When you reach a step listed below, **press record**, do that step while talking, then **stop**.
3. Do all the other steps normally, without recording.
4. At the end, put the clips together in order. Cut out the boring parts: signing in, loading, and the 15-minute wait for the bid deadline.

Before you start: run `testing\setup.bat`, then `testing\start.bat`. Zoom the browser to 125%, close other tabs and turn off notifications. Every staff password is `password`.

## What to say

Talk while you click, like you are showing a friend. Keep it to one or two sentences per clip. Say **why** the step matters, not which button you are clicking; people can already see that. When you sign in as someone new, say who you are now, for example "Now I'm the BAC Chairperson."

**At the very start** (on the sign-in page):
"This is the BRHMC Procurement Management System. We'll follow one purchase, a digital radiography machine, from planning all the way to the finished contract, and see who does each step."

**At the very end** (after the last clip):
"Every step is connected to the plan and budget it came from, and every action is recorded. Anything marked 'test entry' is a placeholder until BRHMC confirms its own rules."

## The clips

| # | When (test case) | Sign in as | What to do on screen | What to say |
|---|---|---|---|---|
| 1 | P1-02 | Joselito Ramos (Budget Officer) | Upload the memo and open the Budget Call | "Everything starts here. The Budget Officer opens the call for project proposals, and it can't be opened without the official memo." |
| 2 | P1-05 | Dr. Joel Morales (Radiology) | Scroll through the filled-in proposal, then click **Save and submit** | "Radiology asks for a new radiography machine by filling in the proposal form: what they need, how much it costs, and why." |
| 3 | P1-09 | Joselito Ramos (Budget Officer) | Approve the proposal, then open its **History** tab | "The proposal is approved. The history shows who did what and when." |
| 4 | P1-12 | Joselito Ramos (Budget Officer) | Generate the BP202 / WFP, click **Print BP Form 202** | "All approved requests are combined into the hospital's budget forms automatically, ready to print." |
| 5 | P1-13 | Dr. Victoria Lim (HoPE) | Rank the projects and choose which ones go ahead | "The head of the hospital decides which projects go first. If a project is left out, the reason is saved." |
| 6 | P1-16 | Dr. Victoria Lim (HoPE) | Approve the Indicative APP and type the password | "She approves the yearly procurement plan. Important approvals ask for the password again, so no one can do it by accident." |
| 7 | P2-07 | Carmela De Guzman (BAC Secretariat) | Open the Final APP, click **Print APP form** | "Once the money is assigned, the final plan is approved. It prints in the government's official format." |
| 8 | P3-03 | Dr. Joel Morales (Radiology) | Make the Purchase Request and click **Submit PR** | "Now Radiology asks to actually buy it. The request can't be more than what was planned." |
| 9 | P3-06 | Joselito Ramos (Budget Officer) | Issue the CAF, then open **Budget → Ledger** | "The Budget Officer confirms the money is available. The ledger shows the money is now set aside for this purchase." |
| 10 | P3-14 | Supplier A (private window) | Join the opportunity, send a sealed bid, show the receipt | "Suppliers send their bids online. Each bid is sealed, and the supplier gets a receipt as proof." |
| 11 | P3-15 | Kevin Dizon (System Administrator) | Open **Bidding → Openings**: only receipt numbers show, no prices | "Before the official opening, nobody can see the prices, not even the system administrator." |
| 12 | P3-18 | Dr. Eduardo Bautista (BAC Chairperson) | Click **Open bids**, type the password; the prices appear | "After the deadline, with enough BAC members present, the bids are opened. Now everyone can see the prices." |
| 13 | P3-19 | Carmela De Guzman (BAC Secretariat) | Show the **Bid Abstract** tab | "The bids are checked and compared, and the system lists them from lowest to highest." |
| 14 | P3-22 | Dr. Victoria Lim (HoPE) | Click **Approve award**, type the password | "The head of the hospital approves the winning supplier, after the BAC and the legal officer have checked it." |
| 15 | P3-24 | Rhea Salvador (Procurement) | Open the **Signatures** tab, click **Print contract** | "The contract is filled in automatically in the official government format. Once signed, it can't be changed." |
| 16 | P6-04 | Rolando Mendoza (Inspector) | Accept the delivery, click **View IAR** | "When the machine arrives, the inspector checks it first. Only then can it be accepted." |
| 17 | P6-06 | Teresita Aquino (Accountant) | Show the payment on the **Payments** tab | "Accounting records the payment with its reference number, so it can be traced." |
| 18 | P6-08 | Carmela De Guzman (BAC Secretariat) | Click **Close activity** | "The purchase is done and closed. Everything stays on record." |
| 19 | After P6-08 | Gloria Tan (COA Auditor) | Open **Reports → Audit trail** | "The auditor can see the whole story, from the first request to the final payment, but can't change anything." |

## Don't show

- Admin screens, BAC meetings, MYCA, contract changes and protests
- Error or "refused" screens, except clip 11 (prices hidden before opening)
- Don't zoom in on anything marked "(test entry)" or "pending BRHMC"
