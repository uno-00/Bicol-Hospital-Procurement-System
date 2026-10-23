# BPMS Documentation

These documents are the detailed project specifications used by the coding agent. `00-p0-platform-foundation.md` is the initial implementation brief. Documents `01` through `08` were converted from the project specification DOCX files without intentionally changing their substantive requirements. Legal-sensitive configuration must be verified against current authoritative sources before production use.

## Contents

| Document | Purpose |
|---|---|
| `00-p0-platform-foundation.md` | Scope and constraints for the foundation phase |
| `01-business-requirements.md` | Business purpose, actors, scope, capabilities, controls |
| `02-process-workflows.md` | End-to-end process, states, gates, responsibilities |
| `03-functional-requirements.md` | Functional requirements per domain |
| `04-architecture.md` | DDD strategy, bounded contexts, layers, ADR-001 to ADR-008 |
| `05-database-api.md` | Data model, persistence rules, REST contract |
| `06-ui-ux.md` | Interface principles, surfaces, screens, behaviours |
| `07-security-audit.md` | Authorization, confidentiality, auditability, controls |
| `08-qa-deployment.md` | Test levels, UAT, deployment, release readiness |
| `09-decision-register.md` | Decisions made (ADR-009 onward) and open items |
| `10-permission-catalog.md` | Canonical permission strings and scope model |
| `diagrams/` | Flowcharts, swimlanes, state machine, platform mechanics |

## Folders

| Folder | What is in it |
|---|---|
| `status/` | What is built and tested: `BACKEND-COMPLETE-STATUS.md` (current), `WHAT-IS-DONE.md` (plain summary), the earlier per-phase notes, and the Phase 1 status report |
| `brhmc/` | `QUESTIONS-TO-FINISH.md` (open questions by phase), `QUESTIONS-FOR-BRHMC.md` (the first list), the Phase 1 information request and the answers check |
| `reviews/` | Review documents received, such as the UI review comments |
| `api/` | `openapi.json`, generated from the routes with `php artisan api:openapi` |

Testing on your own computer: `../testing/README.md`.

## Reading order

**For orientation:** `../PLAN.md`, then `diagrams/00-lifecycle-overview.md`.

**Before implementing anything:** `09-decision-register.md` and `10-permission-catalog.md`. The decision register lists open items that must not be resolved by guessing — if you hit one, stop and flag it.

**For the current build stage and progress:** `../TASKS.md`.

## Note on document 01 to 08

These were converted from DOCX. Where a table's content became separated from its heading during conversion, the tables have been restored to their sections. No substantive requirement wording was changed. Any place where the source specification is genuinely ambiguous or self-contradicting is recorded in `09-decision-register.md` Part 2 rather than resolved by assumption.
