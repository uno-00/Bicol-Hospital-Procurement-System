# BPMS Build Plan

Plain-English version of the build. If you only read one document in this repository, read this one.

- **What gets built:** the BRHMC Procurement Management System, covering planning through award, contract, and reporting.
- **Who it is for:** a real system for BRHMC handling live procurement.
- **Technology:** Next.js frontend, Laravel 13 backend, MySQL database, Redis, private file storage.
- **Detailed specifications:** `docs/01` through `docs/08`. Diagrams: `docs/diagrams/`. Progress: `TASKS.md`.

---

## 1. What this system actually is

Most business software is a set of forms that save records. This is not that.

Procurement under RA 12009 is a **chain**. A Purchase Request is only valid if it came from an approved planning line, which came from an approved project, which was funded by a real allocation. Each step has conditions that must be satisfied before the next step is allowed, and every important action has to be recorded in a way that an auditor can reconstruct years later.

So three things shape every decision in this build:

**The order is enforced, not suggested.** You cannot skip a step by opening a different screen or by sending a request directly to the server. The system checks, on the server, that the record is genuinely allowed to move.

**Nothing important is silently changed or deleted.** Approved documents are never overwritten — a correction creates a new version and keeps the old one. Procurement records are never truly deleted. Every material action leaves a permanent trail showing who did it, when, what changed, and why.

**Legal numbers are settings, not code.** Thresholds, deadlines, day counts, required-document lists, and approval chains change when the rules change. They are stored as configuration with a legal source and an effective date, so updating them later does not require rewriting the system.

---

## 2. The six phases

### Phase 1 — Planning and Indicative APP

Budget Call opens. Divisions create project proposals with their supporting planning documents: HGDG, market scoping, Terms of Reference, and Work and Financial Plan. Proposals are marked if they need Multi-Year Contract Authority. Proposals get reviewed and either approved, returned for correction, or rejected.

Approved proposals are consolidated into an Indicative PPMP per division, plus a consolidated BP202 and WFP. All eligible projects go into a ranking portal. The HoPE reviews the ranked list and selects which projects proceed. The selected set becomes the agency-wide Indicative APP, prepared by BAC users and then locked. A submission package for DBM is prepared.

### Phase 2 — Budget Allocation and Final APP

The actual GAA or fund is recorded. Funds are distributed to divisions and the affected divisions are notified. Each division prepares its Final PPMP and WFP within the amount it actually received. BAC users consolidate these into the Final Consolidated APP for the whole agency, which is then locked.

The system tracks remaining balance so an allocation cannot quietly exceed what is available.

### Phase 3 — Procurement Activity

This is the largest and highest-risk phase.

A division creates a Purchase Request by selecting an approved PPMP item — not by typing a free-form request. The system carries forward the planning information and checks the whole chain back to the fund source. If Multi-Year Contract Authority is required, that gate is checked.

Market Study and Terms of Reference are prepared. The Budget Officer reviews the funding and issues the CAF, which gets a number, a printable output, and a locked amount. Without a valid CAF, procurement cannot start.

The system then recommends a procurement mode based on configured rules — but it is only a recommendation. An authorised person makes and records the actual decision. Every date from here onward is recorded in the Calendar of Activities.

Then bidding: opportunity posting, clarifications, bid bulletins (and if a bulletin materially changes something, the deadline extends). Suppliers submit sealed bids. At the deadline, intake closes. Opening happens as a controlled event requiring proper authorisation, with observers recorded. Only then do bid contents become readable. Evaluation follows — technical, then financial — then the Bid Abstract, then ranking, then post-qualification. If the top-ranked bidder fails post-qualification, the system moves to the next ranked bidder rather than jumping to award.

Then award, contract with its signature sequence, and finally the Notice to Proceed, which starts the implementation clock. Or, if the procurement fails, the applicable end-of-activity outcome is recorded.

### Phase 4 — Supplier Portal

Bid opportunities are visible to the public with no account needed. A supplier who wants to participate creates an account, which is **subject to approval by the BAC Secretariat**. The supplier must upload current, valid documents; expired or missing documents block approval. Once approved, the supplier can participate in opportunities and submit sealed bids.

Suppliers are on a completely separate login boundary from internal staff. A supplier session can never reach an internal screen, and one supplier can never see another supplier's submission.

### Phase 5 — Reports

Reports and dashboards for management, compliance, and audit: procurement pipeline, PPMP versus APP variance, budget utilisation, supplier compliance, audit trail export for COA, and a red-flag report for overdue steps and expiring documents.

Every report respects who is asking. A division user sees their division. Running a report is itself recorded.

### Phase 6 — Related modules

BAC administration, MYCA, contract implementation milestones, delivery, inspection, acceptance, payment status tracking, close-out, and supplier performance. The public transparency portal and framework agreements are only built if BRHMC approves them as in scope.

---

## 3. Build order

```text
Foundation (P0)
   ↓
Phase 1  Planning and Indicative APP
   ↓
Phase 2  Budget Allocation and Final APP
   ↓
Phase 2.5  Prerequisites carved out of Phases 4 and 6
   ↓
Phase 3  Procurement Activity  ← highest risk
   ↓
Phase 4  Supplier Portal (remainder)
   ↓
Phase 5  Reports
   ↓
Phase 6  Related modules
   ↓
Go-live readiness
```

### Why the foundation comes first

Before any procurement screen exists, the system needs: login, user accounts, permissions, organisational scope, the engine that moves records through approval steps, the gate system that blocks invalid moves, the permanent audit trail, document storage with versioning, reference-number generation, and notifications.

**This phase produces almost nothing you can see.** That is expected. Everything after it sits on top. If we started with Budget Call screens instead and added permissions and audit later, we would rebuild those screens two or three times and the audit trail would have gaps — which for a procurement system is a legal problem, not a technical one.

### Why Phase 2.5 exists

Phase 3 includes sealed bidding, and bidding needs things that formally live in later phases: supplier registration, supplier document validation, supplier eligibility status, MYCA records, and BAC/TWG assignments. Rather than stalling Phase 3, those five capabilities are pulled forward into a small slice. Everything else in the Supplier Portal stays in Phase 4.

---

## 4. How the work is organised

### One folder per business area

Each business area gets its own module: Planning, Budget, Procurement, Bidding, Supplier, BAC, Contract, Reports, plus the shared foundation pieces. The rules for budget live only in the budget module. The rules for bidding live only in the bidding module.

The practical benefit: when a CAF rule changes, we open one folder, and nothing in bidding can break as a side effect. This boundary is checked automatically — if code in one module reaches into another module's internals, the build fails.

### One complete feature at a time

We do not build all the database first, then all the screens. We build one feature all the way through — database, rules, permissions, API, screen, tests — then move to the next.

So instead of three weeks with nothing to show, it is "Budget Call is finished and you can click it," then "Project Proposal is finished and you can click it." You can show each piece to the BAC Secretariat and find out it is wrong before twenty things are built on top of it.

### Every feature ships with tests

Three tests minimum for every action that moves a record forward: it works when it should, it is refused when someone tries to skip ahead, and it is refused when a required condition is missing. Plus the security tests: sealed bids stay unreadable, out-of-scope records stay invisible, audit records cannot be edited.

This is how we find out that something in Phase 1 broke while we are working in Phase 4 — in seconds, not during a demo.

---

## 5. Review points

| When | What you review | Why it matters |
|---|---|---|
| End of documentation pass | This plan, the BRHMC question list, the permission catalogue | The permission catalogue decides who can do what — expensive to change later |
| End of foundation | Login, users, permissions, audit trail working | Confirms the base is right before business features pile on |
| **End of Phase 1** | **Full planning flow demonstrated to BRHMC** | **Highest-value feedback point — early enough that changing course is cheap** |
| End of Phase 2 | Budget allocation and Final APP | Confirms money handling before procurement depends on it |
| End of Phase 3 | Full procurement run, PR through NTP | Highest-risk area; needs the most scrutiny |
| Before go-live | Security test, UAT signatures, backup drill | Required before live procurement data |

---

## 6. What is not decided yet

The specifications deliberately avoid inventing legal values, which is correct. That leaves open items only BRHMC can close — the actual peso thresholds, how many days each step gets, which documents are required at which stage, who signs what, and the approval and delegation matrix.

`docs/brhmc/QUESTIONS-FOR-BRHMC.md` lists these as plain questions grouped by who can answer them. `docs/09-decision-register.md` records what has already been decided.

**None of the open items block the foundation or Phase 1 structure.** They are built as settings that get filled in. Three must be answered before the phases that depend on them:

1. What "EPA" means and what rule it enforces — needed for Phase 1 and Phase 3 gates.
2. How project ranking is scored, including ties and HoPE override — needed for Phase 1.
3. Who holds the key that unlocks sealed bids — needed for Phase 3, and it is a security and operational decision, not a technical default.

---

## 7. Things this system will never do

These are stated plainly because getting them wrong creates legal exposure, not inconvenience.

- It will not show a sealed bid amount before the authorised opening — not to anyone, including a system administrator.
- It will not let a system administrator approve procurement, award, or issue a Notice to Proceed. Administering the platform is not the same as having procurement authority.
- It will not overwrite an approved document or an audit record.
- It will not permanently delete a procurement or audit record.
- It will not claim something was published to PhilGEPS, submitted to DBM, or paid by a bank unless an actual integration did it and returned a result.
- It will not decide procurement mode, eligibility, evaluation, award, or disqualification. It can recommend. An authorised person decides and that decision is recorded.
- It will not enforce a business rule only in the browser. The server always checks.
