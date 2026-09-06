# BRHMC BPMS — AI Development Rules

## Project
This repository implements the Bicol Regional Hospital and Medical Center Procurement Management System (BPMS) under Republic Act No. 12009.

BPMS is a sequential, gated, audit-first workflow system — not a generic CRUD application.

Detailed specifications live in `/docs`. This file contains the rules an AI coding agent must follow.

## Technology
- Frontend: Next.js + TypeScript
- Backend: Laravel 13
- Database: MySQL
- Cache / queues: Redis
- File storage: S3-compatible private object storage
- API: REST

## Architecture
Use Domain-Driven Design (DDD) with a modular monolith.

Laravel layers:
- Domain — business concepts, entities, value objects, domain services/events, invariants
- Application — use cases, commands, queries, orchestration
- Infrastructure — persistence, storage, queues, external services
- Interfaces/API — HTTP controllers, requests, resources, authentication

Major bounded contexts include Planning, Budget, Procurement, Bidding & Evaluation, Supplier, Contract/Post-Award, BAC/MYCA, Documents, Workflow/Gates, Audit, Notifications, Reporting/Compliance, Identity/Administration, and Legal/Reference Data.

Do not make the database schema the primary architecture. Start from domain behavior, use cases, invariants, permissions, workflow, and evidence.

## Non-Negotiable Rules
1. Every material state change must go through the workflow/application transition mechanism.
2. Material state changes must occur in appropriate database transactions.
3. Material events must create append-only audit evidence.
4. Never hard-delete retained procurement or audit records.
5. Never overwrite approved artifacts, evaluations, or decisions; create versions/superseding records.
6. Check permissions explicitly. Do not authorize by scattered role-name strings.
7. Enforce office/organizational scope server-side.
8. Statutory thresholds, clocks, procurement modes, document requirements, approval rules, and checklists are reference/configuration data with legal source and effective dates.
9. Super Administrator must not bypass segregation-of-duties controls or act as an approval substitute.
10. Sealed bid information must remain genuinely inaccessible before authorized opening.
11. Never send sealed or restricted procurement content to an external AI provider.
12. The system may recommend decisions, but humans make decisions where approval is required.
13. Never claim PhilGEPS publication, DBM submission, bank disbursement, or another external action unless an actual integration performed it.
14. Never invent legal requirements, thresholds, timelines, or IRR text.
15. Do not implement later modules merely to make an earlier module appear complete.

## Procurement Traceability Spine
Budget Call → Project Proposal → HGDG / Market Scoping / TOR / WFP → Indicative PPMP → BP202 / WFP → Project Ranking → HoPE Selection → Indicative APP → GAA / Fund → Allocation → Final PPMP / WFP → Final APP → Purchase Request → MYCA Gate → CAF → Procurement Method → Calendar of Activities → Bidding → Bid Opening → Evaluation → Post-Qualification → Award → Contract → NTP → Implementation → Reports / Audit

Maintain traceability between upstream and downstream records.

## Frontend Rules
Next.js is the presentation layer. Procurement law, financial rules, approval authority, and workflow invariants must not live exclusively in frontend code.

The frontend consumes the Laravel REST API and is never the security boundary.

## Development Process
Before implementing a feature:
1. Identify bounded context.
2. Identify actor(s).
3. Identify permissions.
4. Identify office/scope restrictions.
5. Identify workflow states/transitions.
6. Identify gates/validations.
7. Identify aggregates/entities/value objects.
8. Identify audit events.
9. Identify notifications.
10. Identify API operations and UI actions.
11. Identify tests and acceptance criteria.

Implement vertical slices:
Domain → Application → Infrastructure → API → Frontend → Tests

Before substantial changes, read this file, the relevant `/docs`, and `REQUIREMENTS_TRACEABILITY.md`.

Also read:
- `docs/09-decision-register.md` — decisions already made, and open items that must not be resolved by guessing
- `docs/10-permission-catalog.md` — the canonical permission strings; never invent one while building a screen
- `PLAN.md` and `TASKS.md` — current build stage and progress
- `docs/diagrams/` — process flow, swimlanes, state machine, platform mechanics

After implementation:
- Run relevant tests.
- Check authorization and workflow bypasses.
- Check audit behavior.
- Check validation/error handling.
- Check security invariants.
- Update traceability.
- Do not mark requirements complete unless implemented and tested.

## Build Order
Authoritative order per ADR-009 in `docs/09-decision-register.md`:

1. P0 — Platform Foundation
2. P1 — Planning / Indicative APP
3. P2 — Budget Allocation / Final APP
4. P2.5 — Prerequisites for procurement: supplier registration, supplier document validation, supplier eligibility status, MYCA records, BAC/TWG assignments
5. P3 — Procurement Activity / Bidding / Award / Contract / NTP
6. P4 — Supplier Portal (remainder)
7. P5 — Reports
8. P6 — Related modules (BAC/MYCA remainder, contract implementation, post-award)
9. Optional modules (only if approved as in scope)
10. Hardening / UAT / go-live readiness

Supplier and BAC work may proceed in parallel where no dependency conflict exists, but the primary sequence follows the order above.

This supersedes the previous ordering (M1 → M4+M6a → M2+M6b → M3) and the S0–S8 increment sequence in `docs/08-qa-deployment.md` §21.

If requirements conflict or are ambiguous, identify the conflict instead of inventing a rule.
