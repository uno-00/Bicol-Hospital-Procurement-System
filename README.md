# BRHMC Procurement Management System (BPMS)

Bicol Regional Hospital and Medical Center Procurement Management System.

## Purpose
BPMS is a workflow-driven procurement management system covering planning, budget allocation, procurement activity, suppliers, bidding/evaluation, contracts, reporting, audit, and supporting procurement functions.

The system is designed around Republic Act No. 12009 and applicable procurement rules. Legal-sensitive rules must be verified before production configuration.

## Technology
- Next.js + TypeScript
- Laravel 13
- MySQL
- Redis
- S3-compatible private object storage
- REST API
- DDD + modular monolith

## Repository
```text
/
├── AGENTS.md
├── README.md
├── REQUIREMENTS_TRACEABILITY.md
├── docs/
├── backend/      # Laravel 13
└── frontend/     # Next.js + TypeScript
```

## Build Strategy
Build sequentially:
1. P0 — Platform Foundation
2. M1 — Planning / Indicative APP
3. M4 + M6a — Suppliers / BAC
4. M2 + M6b — Budget / MYCA
5. M3 — Procurement Activity
6. M6c — Contracts
7. M5 — Reports
8. Optional modules
9. Hardening / UAT

## P0 Objective
Establish authentication, users/roles/permissions, organizational scope, workflow, gates, audit, document/version foundations, numbering, notifications, API conventions, security baseline, and testing foundation.

BPMS is not a generic CRUD application. Business actions must be modeled as controlled use cases with permissions, workflow, validations, audit evidence, and traceability.
