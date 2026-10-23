# Questions for BRHMC

**For:** Bicol Regional Hospital and Medical Center — Procurement Management System (BPMS)
**From:** BPMS development
**Date:** _____________

## Why we are asking

The system is being built now. Most of it does not depend on these answers — login, user accounts, approval routing, the audit trail, and document handling can all be built first.

But the parts of the system that enforce procurement rules cannot be guessed. Thresholds, deadlines, required documents, and who is authorised to approve what are legal requirements. We have deliberately left them as settings to be filled in rather than inventing values, because a wrong value in a live procurement is a legal problem, not a software bug.

**Please answer what you can and mark anything you are unsure about.** A partial answer with a note is more useful than a delay. Where a question needs a document rather than a written answer — an official form, an approval matrix — attaching it is fine.

**Three questions are urgent.** They are marked **URGENT** and they stop specific parts of the build.

---

## Section A — For the BAC Secretariat

**A1. URGENT — What does "EPA" mean?**
The term appears in the project documentation as something applied when the Indicative APP is prepared and again as a condition before a Notice of Award is issued. No document explains it. We need the full term, what it requires, and what the system should block if the condition is not met.

Answer:

---

**A2. URGENT — Bid opening: who unlocks the sealed bids?**
Sealed bids are encrypted so that nobody — including a system administrator — can read a bid amount before the official opening. There are two ways to hold the key that unlocks them:

- **Option 1:** the system holds the key, and opening requires two authorised officers to act together. Simpler to operate. A technical administrator with server access could theoretically decrypt.
- **Option 2:** the key is split among BAC members, and a minimum number must be present to open. Stronger — nobody can decrypt alone, including IT. Risk: if the required number of members are unavailable or their credentials are lost, the bids cannot be opened at all.

Which does BRHMC want? If Option 2, how many members hold a piece and how many must be present?

Answer:

---

**A3. Bid opening requirements.**
How many BAC members must be present for a valid bid opening? Is video recording of the opening mandatory — meaning the system should refuse to proceed without it — or is it evidence that gets attached when available? Who may attend as an observer, and what do we need to record about them?

Answer:

---

**A4. Procurement modes.**
Which procurement modes does BRHMC use, and what determines which one applies? If there are amount thresholds, please give the amounts and the issuance they come from. The system will present a recommendation, but an authorised person always makes the actual decision — we need the rules behind the recommendation.

Answer:

---

**A5. Required documents at each stage.**
For each stage — project proposal, Purchase Request, procurement posting, bid submission, evaluation, post-qualification, award, contract, Notice to Proceed — which documents are mandatory, and which are conditional? If there is an existing checklist, attaching it is easiest.

Answer:

---

**A6. Deadlines and day counts.**
Which steps have a deadline set by law or policy, and how many days does each get? Are they calendar days or working days? Which days count as non-working for BRHMC, and where does that calendar come from?

Answer:

---

**A7. When a procurement fails.**
If no bids are received, or all bidders are disqualified, or the last qualified bidder fails post-qualification — what happens next? What must be recorded, and who authorises the next step?

Answer:

---

**A8. Protests and motions for reconsideration.**
When a supplier files a protest, which steps stop? For how long? Who resolves it, and what restarts the process? Should the system refuse to proceed, or warn and allow an authorised person to continue?

Answer:

---

**A9. Supplier documents.**
Exactly which documents must a supplier upload before their account is approved? What is the validity period of each? What should happen if a document expires while a procurement is in progress — block the supplier, warn the Secretariat, or something else?

Answer:

---

**A10. Supplier blacklisting and suspension.**
Who may suspend or blacklist a supplier, on what basis, and how is it lifted? Should a blacklisted supplier be blocked from participating automatically?

Answer:

---

**A11. Bid bulletins.**
When a bulletin changes something material, the deadline should extend. How is "material" determined, and by how much does the deadline extend? How are bulletins numbered?

Answer:

---

**A12. PhilGEPS.**
Does BRHMC post to PhilGEPS manually, or should the system connect to it directly? This matters because the system will not claim something was published unless it actually was. If posting is manual, the system will record the reference number and the date you entered it, and describe it that way.

Answer:

---

**A13. Official forms.**
Please provide the current approved layouts for: PPMP, BP202, WFP, APP, CAF, Notice of Award, contract, and Notice to Proceed. Blank templates or filled samples both work. The system needs to produce printable output matching these.

Answer / attached:

---

## Section B — For the Budget Officer and Budget Unit

**B1. Certificate of Availability of Funds (CAF).**
Please provide the current CAF form. How is the CAF number formatted, and does the numbering restart each year? After issuance, can the certified amount ever be changed, and if so by whom and through what process?

Answer:

---

**B2. When funds are not enough.**
If a division needs more than its allocation, what is the approved path — an amendment, partial funding, reallocation, or something else? Who authorises it? The system will block overspending by default, so we need to know what the legitimate exception looks like.

Answer:

---

**B3. Fund classifications.**
What fund sources and classifications does BRHMC record, and what identifiers do they carry?

Answer:

---

**B4. Revising an allocation.**
Once an allocation to a division is confirmed, can it be revised? Under whose authority, and does it require re-approval?

Answer:

---

**B5. Supplemental APP.**
Under what circumstances is a Supplemental APP prepared, who authorises it, and what is the approval route? We have deliberately not built this yet because the rules must not be invented.

Answer:

---

**B6. Payment tracking.**
The system can track the status of a payment as recorded by your staff. It will **not** claim that a bank actually disbursed funds unless it is connected to a finance system that confirms it. Is there a finance or accounting system it should connect to? If not, we will label the status as recorded-only.

Answer:

---

## Section C — For the HoPE and management

**C1. URGENT — How are project proposals ranked?**
The system includes a ranking portal so that projects can be ordered before you select which ones proceed. We need to know how ranking works:

- What criteria are used?
- Is it scored numerically, or ordered by judgement?
- If two projects tie, how is that resolved?
- Can you override the ranking order when selecting projects, and if so should the system record a reason?

Answer:

---

**C2. Who approves what.**
Please provide the current approval and delegation matrix — for project proposals, PPMP, Indicative and Final APP, CAF, procurement mode, award, contract, and Notice to Proceed. For each: who approves, in what order, and whether any authority is currently delegated.

Answer / attached:

---

**C3. Incompatible duties.**
Are there combinations of actions the same person must never perform on the same procurement? For example, submitting a request and then approving it. The system can prevent these, but we need the list.

Answer:

---

**C4. Organisational structure.**
Please provide the current list of divisions, units, and offices, and how they report to one another. We also need to know who can see across offices: should a Division Head see only their own division, or their division and everything under it? Which roles see agency-wide?

Answer / attached:

---

**C5. Dashboards.**
What do you want to see when you log in? Which decisions awaiting your action, which numbers, which alerts?

Answer:

---

**C6. Scope for version 1.**
Two capabilities are described in the documentation as optional: a public transparency portal, and framework agreements. Are either of these required at launch, or later, or not at all?

Answer:

---

## Section D — For Legal

**D1. Electronic signatures.**
Does BRHMC accept electronic approval as a valid signature for procurement documents? If yes, what form — a recorded in-system approval, a digital certificate, or an external signing service? If no, the system will record the approval and produce a printable document for wet signature.

Answer:

---

**D2. Contract signature sequence.**
What is the required signing order for a contract, and who are the required signatories and witnesses?

Answer:

---

**D3. Legal references for configured rules.**
Every threshold, deadline, and document requirement the system enforces will be stored with the specific issuance and section it comes from, so it can be shown to an auditor and updated when the rule changes. Can Legal confirm the sources for the values provided in Section A and Section B?

Answer:

---

**D4. Conflict of interest and beneficial ownership.**
What must be collected and checked before an award? Who performs the check, and what is recorded?

Answer:

---

## Section E — For IT

**E1. Where will this run?**
On BRHMC servers, in a cloud service, or a mix? Is cloud storage permitted for procurement documents at all? Some agencies require everything on premises.

Answer:

---

**E2. How will staff log in?**
Is there an existing agency login system the procurement system should use, or should it manage its own accounts and passwords?

Answer:

---

**E3. Multi-factor authentication.**
Is MFA required, and if so which method — an authenticator app, a security key, or whatever the agency identity system provides? The system is being built so this can be turned on and changed later without rework.

Answer:

---

**E4. Backups and recovery.**
Who runs backups, how often, and how long are they kept? In a worst case, how much data loss is acceptable and how quickly must the system be back? These two numbers determine the backup design.

Answer:

---

**E5. Quarantined files.**
Uploaded files are scanned, and anything infected is held rather than deleted. Where should quarantined files be kept, for how long, and who should be notified?

Answer:

---

**E6. Volume.**
Roughly how many procurements per year, how many concurrent users, and how much document storage growth should we expect? This drives performance work and infrastructure sizing.

Answer:

---

**E7. Existing system.**
Is there an existing procurement system or database? If so, does its historical data need to be carried over, and how far back?

Answer:

---

**E8. Security testing.**
The documentation requires a penetration test before go-live. Who performs it, and how much lead time is needed to schedule it?

Answer:

---

## Section F — For Records Management and the Data Protection Officer

**F1. Retention.**
How long must procurement records and their documents be kept? Are there different periods for different record types? Are there legal holds we must support?

The system never permanently deletes procurement or audit records, so we need to know what happens at the end of a retention period — archive, restricted access, or formal disposal with approval.

Answer:

---

**F2. Audit trail retention.**
The audit trail records every material action permanently. How long must it be retained and available for COA?

Answer:

---

**F3. Personal and company data.**
Supplier registration collects company documents and, where required, beneficial ownership information. Which of this is sensitive, who may see it, and what does the Data Protection Officer require before the supplier portal accepts real registrations?

Answer:

---

**F4. Public disclosure.**
If the public portal is enabled, exactly which fields may be shown publicly? The default is that nothing is public unless explicitly approved.

Answer:

---

## Section G — For Planning

**G1. Budget Call.**
What information does a Budget Call contain, and who opens it? Are there eligibility conditions on which divisions may submit?

Answer:

---

**G2. Planning documents.**
Of the HGDG, market scoping, Terms of Reference, and Work and Financial Plan — which are mandatory for every proposal, and which depend on the type of project?

Answer:

---

**G3. Proposal review route.**
After a Division Head endorses a proposal, does Planning or Budget review it before it becomes eligible for the PPMP? Does the route vary by amount or project type?

Answer:

---

**G4. Multi-Year Contract Authority.**
When is MYCA required? What information and evidence must be recorded, and who reviews the request?

Answer:

---

**G5. DBM submission.**
Is the submission package sent manually, or is there a system to connect to? As with PhilGEPS, the system will not state that something was submitted unless it genuinely was.

Answer:

---

## Please note

**Do not feel you must answer everything at once.** The three urgent items (A1, A2, C1) matter most because work stops without them. Everything else can arrive as it becomes available.

**Where the answer is "it depends,"** say so and describe what it depends on. The system can handle conditional rules — it cannot handle a guessed rule.

**Where the answer is a document,** attach it rather than summarising. Official forms and approval matrices are more accurate as originals.

---

Returned by: _________________________ Position: _________________________ Date: ____________
