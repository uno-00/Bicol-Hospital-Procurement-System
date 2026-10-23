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
├── AGENTS.md                      # rules for AI coding agents
├── PLAN.md                        # plain-English build plan — start here
├── TASKS.md                       # working checklist
├── REQUIREMENTS_TRACEABILITY.md   # each requirement, its status and its tests
├── README.md
├── backend/                       # Laravel 13
├── frontend/                      # Next.js + TypeScript
├── testing/                       # local testing: setup.bat, start.bat, show-codes.bat, guide, testing manual
├── scripts/                       # local dev helpers (portable PHP and MySQL, backup rehearsal)
└── docs/
    ├── 00-…10-*.md                # the specification (09 decisions, 10 permissions)
    ├── diagrams/                  # flowcharts, swimlanes, state machine
    ├── status/                    # what is built and tested, per phase
    ├── brhmc/                     # questions for BRHMC and their answers
    ├── reviews/                   # review documents received
    └── api/openapi.json           # generated with php artisan api:openapi
```

## Where to start
- **New to the project:** `PLAN.md`
- **Want to test it on your computer:** `testing/README.md`
- **Want the process visually:** `docs/diagrams/`
- **Want current progress:** `TASKS.md` and `docs/status/BACKEND-COMPLETE-STATUS.md`
- **Want to know what BRHMC still has to answer:** `docs/brhmc/QUESTIONS-TO-FINISH.md`
- **Want to know why something was built a certain way:** `docs/09-decision-register.md`

## Build Strategy
Build sequentially, following the procurement dependency chain (ADR-009 in `docs/09-decision-register.md`):

1. P0 — Platform Foundation
2. P1 — Planning / Indicative APP
3. P2 — Budget Allocation / Final APP
4. P2.5 — Procurement prerequisites (supplier registration and eligibility, MYCA, BAC/TWG assignments)
5. P3 — Procurement Activity / Bidding / Award / Contract / NTP
6. P4 — Supplier Portal (remainder)
7. P5 — Reports
8. P6 — Related modules
9. Optional modules (only if approved as in scope)
10. Hardening / UAT / go-live readiness

## P0 Objective
Establish authentication, users/roles/permissions, organizational scope, workflow, gates, audit, document/version foundations, numbering, notifications, API conventions, security baseline, and testing foundation.

BPMS is not a generic CRUD application. Business actions must be modeled as controlled use cases with permissions, workflow, validations, audit evidence, and traceability.

## Local development (native Windows — no Docker required)

Tools live under `.tools/` (gitignored). MySQL and PHP are portable installs.

### Command Prompt (cmd) — use this if your terminal shows `C:\...>`

```bat
cd C:\bicol-procurement
scripts\dev-env.cmd
scripts\start-mysql.cmd
cd backend
php artisan serve
```

### PowerShell — use this if your terminal shows `PS C:\...>`

```powershell
cd C:\bicol-procurement
. .\scripts\dev-env.ps1
. .\scripts\start-mysql.ps1
cd backend
php artisan serve
```

API: http://localhost:8000

Seed local identity data (optional):

```bat
cd backend
php artisan db:seed
```

Default platform admin: `admin@bpms.local` / `password`

Verify audit chain integrity:

```bat
cd backend
php artisan audit:verify-chain --checkpoint
```

Database (local):
- host `127.0.0.1`
- database `bpms`
- user `bpms`
- password `bpms_local`

### Frontend (new terminal — run the matching env script first)

```bat
cd C:\bicol-procurement\frontend
npm run dev
```

UI: http://localhost:3000

### Stop MySQL

```bat
scripts\stop-mysql.cmd
```

```powershell
. .\scripts\stop-mysql.ps1
```

### Notes
- Local cache/queue currently use the database driver. Redis can be added later without changing application code contracts.
- `.tools/` is not committed. Keep PHP/MySQL installs local to your machine.
- PHPUnit uses in-memory SQLite. Enable `extension=pdo_sqlite` and `extension=sqlite3` in `.tools/php/php.ini` if tests report "could not find driver".
- Do not commit `.env` files.
