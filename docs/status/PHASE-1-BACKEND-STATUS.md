# Phase 1 — Status and Remaining Work

Updated 2026-10-19. Covers Phase 1, Planning and Indicative APP, from Budget Call to the DBM submission package.

## Where Phase 1 stands

Phase 1 runs on the real backend, and the Phase 1 screens can be connected to it. In connected mode, every Phase 1 record is created, changed and read through the Laravel backend. The backend checks permissions, office scope, status, required reasons and business rules, and records every step in the audit trail.

| Check | Result |
|---|---|
| Backend tests (SQLite) | 127 passed |
| Planning, Audit and Security tests on MySQL 8 | 81 passed |
| End-to-end run through the frontend proxy, as the screens' own people | 53 checks passed |
| Frontend build, sample-data mode and connected mode | Both build |

The end-to-end run covers sign-in for eight people, the Budget Call with its memorandum, two proposals from two departments, office, division and agency PPMPs, BP202 / WFP, ranking and HoPE selection, the Indicative APP with budget review, approval and lock, and the DBM package with evidence. It also checks refusals: wrong role, wrong office, and steps taken out of order.

Nobody has clicked through the connected screens in a browser yet. The screens build and every API call they make was exercised, but a manual walkthrough is still needed.

## How to run Phase 1 connected

1. Start MySQL: `scripts\start-mysql.ps1`.
2. In `backend`, run `php artisan migrate --seed`, then `php artisan serve`.
3. In `frontend`, create `.env.local` with:

   ```text
   NEXT_PUBLIC_PLANNING_SOURCE=api
   API_PROXY_TARGET=http://127.0.0.1:8000
   ```

4. Run `npm run build` and then `npm run start`, or `npm run dev`.
5. Sign in with any account on the sign-in page. The password is `password`.

The seeders create the same offices and people as the sign-in page, generated from `frontend/src/mock/people.ts`. Without `NEXT_PUBLIC_PLANNING_SOURCE=api`, every module runs on the in-browser sample data as before.

Ranking and APP approval need two settings that only BRHMC can give. Until then they can be switched on for testing with the policy API: `planning.ranking_method` and `planning.epa`. The person confirming EPA also needs the `workflow.gate.override` permission.

## Who does what

These follow BRHMC's returned information request. They are still not the approved delegation matrix (decision register, open item 11).

| Step | Who |
|---|---|
| Budget Call: create, attach memorandum, open, close | Budget Officer |
| Proposal: create, submit | End user / proponent |
| Proposal: endorse | Division Head |
| Proposal: approve, return, reject | Budget Officer |
| Office PPMP | Proponent, own office |
| Division PPMP | Division Head, own division |
| Agency PPMP | BAC Secretariat |
| PPMP revision | Planning Officer |
| BP202 / WFP | Budget Officer |
| Ranking | HoPE |
| Selection | HoPE |
| Indicative APP: generate, submit, lock | BAC Secretariat |
| Indicative APP: review | Budget Officer |
| Indicative APP: approve | HoPE |
| DBM package: prepare, record submission with evidence | Budget Officer |

## Main rules the backend enforces

- **Budget Call:** it cannot open without instructions, valid dates, and a memorandum or policy. Only one call can be open at a time.
- **Proposals:** HGDG is optional, while Market Scoping, TOR and WFP are required. Returning or rejecting needs a reason. The submitter cannot endorse, and the submitter or endorser cannot approve.
- **PPMP lines:** these are built by the server, one line per expense class, from approved projects. A division PPMP includes its departments, and the agency PPMP is built from consolidated division PPMPs.
- **Consolidated PPMPs:** these are read-only and change only by revision.
- **BP202 / WFP:** these are versioned when the agency PPMP is revised. They become fixed once ranking starts.
- **Ranking:** no two projects can share a rank. Leaving a project out needs a reason, and selecting out of rank order is refused unless the ranking method allows it.
- **Indicative APP:** it is built only from selected projects, one line per project. The procurement mode is left for the BAC to recommend. Approval needs the Budget review first and a recorded EPA confirmation.
- **APP lock:** locking stamps a content hash. A locked APP changes only by a revision with a reason.
- **DBM package:** a submission is recorded only with an evidence file. The system never claims it sent anything to DBM.
- **Database protection:** the database itself refuses edits to HoPE decisions, completed rankings, locked APPs and recorded DBM submissions.
- **Sign-in limits:** attempts are counted per account and address, so colleagues on one hospital network do not lock each other out.

## What still needs to be done

### Decisions only BRHMC can make

1. **Ranking method** (open item 2). Activate a `planning.ranking_method` policy with its legal source. Its rules cover ties, score requirements, and whether the HoPE may depart from rank order.
2. **EPA rules under RA 12009** (open item 1, answer B1). The sections BRHMC cited are from RA 9184. Until then, APP approval needs a recorded confirmation by someone with override authority.
3. **Who holds override authority**, as part of the delegation matrix (open item 11).
4. **Written confirmation on separation of duties** (answer E1). BRHMC says one person may create, endorse and approve. The checks stay until this is in writing.
5. **Missing forms:**
   - the TOR form, the PPMP form and the DBM cover sheet or checklist (D4, D6, D9);
   - a blank BP202 (D7);
   - the official APP layout.
6. **Clarifications:**
   - the proposal route and the "Evaluated WFP" state (C2);
   - MYCA review (C3);
   - Budget Call eligibility rules (C4);
   - the DBM package field list (B4).

### Building work

1. **Walk through the connected screens in a browser** with each role, and fix what turns up. This has not been done.
2. **Official APP columns from the GPPB form:**
   - an Early Procurement Activity flag;
   - bid evaluation criteria;
   - procurement strategy;
   - the mode recommended by the BAC;
   - the General, Miscellaneous and PS-DBM sections;
   - the BAC Chairperson's recommendation step.
3. **Section checks on the server.** The backend trusts the screen's "complete" flag for HGDG, Market Scoping, TOR and WFP. The detailed checks are still only in the browser.
4. **Settings screen** for the ranking method and EPA policies.
5. **Notifications and the audit panel.** In connected mode, the bell and the "Audit events (this session)" panels still show sample data. Backend notifications exist but aren't shown yet.
6. **Step-up confirmation.** The re-enter-password prompt in the screens is still the sample check, not the backend's step-up.
7. **PPMP line rescheduling** isn't supported in connected mode. The schedule follows the proposal's target quarter.
8. **Quotation attachments** inside Market Scoping are file names only, not uploaded files.
9. **Supplemental ranking rounds.** Only one ranking round per Budget Call is allowed.
10. **Other modules stay on sample data.** In connected mode, Phase 2 to 6 screens lose their links to Phase 1 sample records. Each phase gets connected as it is built.
11. **Housekeeping:**
    - OpenAPI and TypeScript types;
    - duplicate-request protection on create commands;
    - Budget Call deadline reminders;
    - demo data for the BRHMC review.

### Then

Hold the Phase 1 review with BRHMC (review gate 3), and start Phase 2.
