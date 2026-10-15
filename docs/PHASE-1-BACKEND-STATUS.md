# Phase 1 Backend — Status and Remaining Work

Updated 2026-10-16. Covers the backend for Phase 1, Planning and Indicative APP.

## Where Phase 1 stands

The whole Phase 1 chain now exists in the backend, from Budget Call to the DBM package. All 106 backend tests pass. The new Phase 1 tests also pass against MySQL 8.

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
5. **Database-level protection.** Selection decisions, APP items and locked APPs are protected in code. Unlike the audit trail, they have no database triggers yet. Adding triggers would match the audit approach.
6. **OpenAPI and TypeScript types** for the new endpoints, as part of the open P0.1 task.

### Phase 1 demo

Once the frontend is connected, the full planning flow can be shown to BRHMC (review gate 3). Show the ranking and EPA steps with test settings, and say clearly that they are waiting on BRHMC's decisions.
