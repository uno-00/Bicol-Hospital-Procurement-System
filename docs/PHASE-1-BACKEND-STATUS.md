# Phase 1 Backend — Status and Remaining Work

Updated 2026-10-19. Covers the backend for Phase 1, Planning and Indicative APP.

## Where Phase 1 stands

The whole Phase 1 chain now exists in the backend, from Budget Call to the DBM package. All 118 backend tests pass. The Planning and Audit tests also pass against MySQL 8.

Two parts cannot run in production until BRHMC answers open questions. The code is built so those answers are entered as settings, not written into the code.

| Step | Backend | What still stops it in production |
|---|---|---|
| Budget Call, proposals, review | Done earlier | Nothing |
| HGDG, Market Scoping, TOR, WFP | Data and API done | Official printed layouts (open item 24) |
| Indicative PPMP, BP202 / WFP | Done earlier | Official layouts (open item 24) |
| Project ranking | **Built and tested** | BRHMC must set the ranking method (open item 2) |
| HoPE selection | **Built and tested** | Whether HoPE may skip ranking order (part of item 2) |
| Indicative APP generate, approve, lock | **Built and tested** | Approval needs the EPA rule (open item 1) |
| Controlled APP revision | **Built and tested** | Nothing |
| DBM submission package | **Built and tested** | Official DBM format (FR-PLN-015); DBM integration status (item 14) |

## What was built

**Ranking round.** A Planning Officer opens one ranking round per Budget Call. It lists every approved project in the consolidated agency Indicative PPMP. The round requires the BP202 / WFP package to exist first. Ranks are entered by a person, never calculated. Completing the round freezes the final order and stores a SHA-256 hash of it.

**Ranking method as a setting.** The round will not start unless a `planning.ranking_method` legal policy version is active. The round records which policy version it used. The policy holds three switches. Any switch that is not set takes the strictest meaning.

| Rule | Meaning | When not set |
|---|---|---|
| `ties_allowed` | Two projects may share a rank | No ties |
| `score_required` | Every project needs a score | Score optional |
| `hope_may_deviate_from_order` | HoPE may select a lower-ranked project over a higher one | Not allowed |

**HoPE selection.** The HoPE records "selected" or "not selected" for each ranked project. A reason is required for "not selected", and for any selection that departs from ranking order. Decisions are never edited. A change adds a new decision that supersedes the old one, so the full history stays. Platform administrators are refused even if given the permission.

**Indicative APP.** BAC Secretariat generates the APP once every ranked project has a decision. It contains only selected projects, taken line by line from the agency PPMP, in rank order. Each line keeps links to its PPMP line, project, rank and selection decision. The APP then follows this workflow:

```text
draft -> submitted -> approved -> locked
           |
           +-> returned -> submitted
```

BAC Secretariat submits and locks. The HoPE approves or returns. The person who submitted cannot approve. Locking stamps who locked it, when, and a hash of its exact content. While an APP is in progress, HoPE selection is frozen.

**Revision.** A locked APP is never changed. A revision creates version 2 with a required reason. Version 1 stays locked, with its original hash.

**EPA placeholder gate.** "EPA" is applied at APP approval, but no document defines it. The gate never passes silently.

- With no `planning.epa` policy active, approval is blocked.
- Once BRHMC activates that policy, approval needs a person holding gate-override authority to confirm EPA compliance with a reason. That confirmation is stored as gate evidence.

**DBM package.** Prepared from a locked, current APP. It lists the APP, the agency PPMP and the BP202 / WFP package, each with a content hash. The package is marked "format not confirmed" and "no integration". Staff can later type in the reference DBM gave them, once. The system never says it submitted anything to DBM.

**Audit and notifications.** Every step writes an audit event. In-app notifications go to the HoPE when ranking completes and when an APP is submitted. They go to BAC Secretariat when an APP is returned or approved.

## Added on 19 October

**Division PPMP by the Division Head.** A Division Head can now prepare and consolidate their own division's Indicative PPMP. This matches BRHMC answer B3. They cannot touch another division's PPMP or the agency PPMP. PPMP lists and details are now filtered by office scope, so a Division Head sees only their own division.

**Controlled PPMP revision.** A consolidated PPMP can be revised with a reason. The revision is a new draft version that points at the old one, and the old version is kept unchanged. The agency PPMP is fixed once BP202 / WFP has been generated from it.

**Database protection.** The database now refuses direct edits that bypass the application:

- HoPE decisions, APP lines and APP revisions cannot be changed or deleted.
- A completed ranking and its entries cannot be changed.
- A locked APP cannot be changed, and no APP version can be deleted.
- A DBM package cannot be changed once its external reference is recorded.

These rules work on both MySQL and SQLite, so the normal test run checks them.

**Required reasons.** Returning or rejecting a proposal, and returning an APP, now require a reason. Each workflow's list of available actions says which actions need one, so screens can ask for it.

## New API endpoints

All are under `/api/v1/planning` and need an internal login.

| Method | Path | Permission |
|---|---|---|
| GET / POST | `/budget-calls/{id}/ranking` | `planning.ranking.view` / `.create` |
| GET | `/rankings/{id}` | `planning.ranking.view` |
| PUT | `/rankings/{id}/entries` | `planning.ranking.record` |
| POST | `/rankings/{id}/complete` | `planning.ranking.complete` |
| GET / POST | `/rankings/{id}/selections` | `planning.selection.view` / `.record` |
| GET / POST | `/budget-calls/{id}/indicative-app` | `planning.app.view` / `.generate` |
| GET | `/indicative-app/{id}` | `planning.app.view` |
| POST | `/indicative-app/{id}/transitions/{submit,return,approve,lock}` | Set by the workflow |
| POST | `/indicative-app/{id}/revise` | `planning.app.generate` |
| POST | `/indicative-ppmp/{id}/revise` | `planning.ppmp.revise` |
| POST | `/indicative-app/{id}/dbm-package` | `planning.dbm_package.prepare` |
| GET | `/dbm-packages/{id}` | `planning.app.view` |
| POST | `/dbm-packages/{id}/external-submission` | `planning.dbm_package.record_submission` |

Commands that change a record take `If-Match` with the record version, like the existing Planning endpoints. The ranking, selection, APP and DBM services also check agency-wide office scope, not only the permission.

## Development accounts

Two seeded accounts were added. The password is `password`, as for the other development accounts.

| Account | Role |
|---|---|
| `hope@bpms.local` | Head of Procuring Entity: selection, APP approval |
| `bacsec@bpms.local` | BAC Secretariat: APP generate, lock, DBM package |

The existing `planner@bpms.local` can now also run ranking rounds. These role bundles are starting points, not the approved delegation matrix (open item 11).

## What still needs to be done

### Decisions only BRHMC can make

1. **Ranking method (open item 2).** Criteria, scoring, ties, and whether the HoPE may depart from ranking order. Once answered, activate a `planning.ranking_method` policy version with its legal source. If BRHMC wants a computed score, that is new work.
2. **EPA (open item 1).** What it means and what it checks. Until then, APP approval is blocked. Once it is defined, replace the placeholder with the real check.
3. **Who holds gate-override authority.** After EPA is configured, the HoPE or another named role needs `workflow.gate.override` to confirm it. No role holds it by default. This belongs in the delegation matrix (open item 11).
4. **Official layouts (open item 24)** for the PPMP, BP202, WFP and APP, plus the DBM package format. No printable output was built.
5. **Approval route details.** Who submits and locks the APP, and whether lock needs a different person from the approver. Lock currently has no separation-of-duties rule because none is documented.

### Technical work

1. **Connect the frontend.** The Phase 1 screens still run on the in-browser mock store. They need to call these endpoints and show `permitted_actions` from the API.
2. **Admin screen for policies.** Ranking and EPA policies can be created through the existing policy API, but no screen exists for it.
3. **Printable outputs**, once the layouts are confirmed.
4. **Supplemental re-ranking.** Only one ranking round per Budget Call is allowed. A rule for re-ranking after a locked APP is not specified, so none was built.
5. **OpenAPI and TypeScript types** for the new endpoints, as part of the open P0.1 task.
6. **Duplicate-request protection** on the ranking, APP and DBM commands, using the existing idempotency-key guard.

### Changes from BRHMC's answers that are not built yet

`docs/reports/phase1-brhmc-answers-check.html` on main compares BRHMC's answers with the system. These answers change who does what in the backend. None of them is built yet.

1. **Budget Officer role.** The Budget Officer opens and closes the Budget Call (C4) and generates BP202 / WFP (B3). Today the Planning Officer does both.
2. **BAC Secretariat consolidates the agency PPMP** (B3). Today the Planning Officer does.
3. **HoPE alone enters the ranks** (B2a). Today the Planning Officer ranks.
4. **Budget or Planning reviews the Indicative APP before the HoPE approves** (B3). The APP workflow has no such step yet.
5. **The Budget Officer prepares the DBM package and records it as submitted, with evidence attached** (B3, B4). Today the BAC Secretariat prepares it, and no evidence upload exists.
6. **A memorandum on the Budget Call, HGDG optional, and a Budget reviewer for proposals** (C1, C2, C4). These were changed in the frontend mock-up only.
7. **Separation of duties removed** (E1). BRHMC says one person may create, endorse and approve. Get this in writing before removing the checks.
8. **"No same rank"** (B2d) already matches the default: two projects cannot share a rank.
9. **EPA means Early Procurement Activity** (B1), but the rules cited are from RA 9184. The matching RA 12009 rules are still needed before the placeholder gate is replaced.

### Phase 1 demo

Once the frontend is connected, the full planning flow can be shown to BRHMC (review gate 3). Show the ranking and EPA steps with test settings, and say clearly that they are waiting on BRHMC's decisions.
