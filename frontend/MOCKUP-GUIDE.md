# BPMS Frontend Mock-up — Module Guide

This frontend is a **clickable, production-shaped mock-up** of the whole BRHMC Procurement Management System. It runs entirely in the browser on fictional sample data — no backend calls. It must look and behave like the real product so BRHMC can review every screen and flow.

Read this whole file before writing a module. Then study the finished examples: `src/app/(app)/dashboard/page.tsx`, `src/app/(app)/work-queue/page.tsx`, `src/components/workflow/*`, `src/components/ui/*`.

---

## 1. Non-negotiables

1. **Frontend only.** Never call `fetch`, never touch `backend/`. Data comes from the mock store (`src/mock`).
2. **Production-shaped.** Pages read data through the store and act through workflows. No hard-coded records inside JSX; no fake "success" that doesn't change state.
3. **Professional, calm, hospital-appropriate UI.** Clean white cards on a light slate background, teal `brand` accents, generous spacing, clear hierarchy, plain professional English. Every page has a proper `PageHeader`, loading-free instant data, empty states, and confirmation for irreversible actions.
4. **Role-based.** Wrap every page in `<RequirePermission anyOf={[...]}>`. Show/hide buttons with `can()` / `<Can>` or through `WorkflowActions`. **Never check a role name** — only permission codes from `src/mock/access/permission-catalog.ts` (docs/10).
5. **Office scope.** Lists only show records the user may see: filter with `canSeeOffice(user, record.officeId)` (`src/mock/people.ts`).
6. **Honesty rules** (AGENTS.md): never claim PhilGEPS publication, DBM submission, bank disbursement or a digital signature — show "Recorded by staff" wording with `<MockBadge>` (e.g. `<MockBadge>Recorded by staff</MockBadge>`). The system *recommends*; humans *decide*. Sealed bids show only metadata (supplier, time, receipt hash) until an authorised opening. A System Administrator never has procurement authority. Legal values BRHMC has not confirmed yet (thresholds, day counts, quorum, weights, checklists) carry the neutral status "Pending validation" (`<MockBadge />`).
7. **Looks like the real product — no demo wording.** Never write "demo", "prototype", "sample", "mock", "fictional", "specimen" or "test" in any UI text, label, toast, badge, watermark or notification. The data is invented but is presented exactly as the live system would present real records. Realistic Filipino hospital context, invented people/companies (use `src/mock/people.ts`, `src/mock/directory.ts`). No "Test 1", no lorem ipsum.

## 2. Next.js 16 / React 19 rules (the build fails otherwise)

- Every page/component using hooks or the store starts with `"use client";`.
- Dynamic route params in client pages: `const { id } = useParams<{ id: string }>();` (from `next/navigation`).
- `useSearchParams()` must be inside a `<Suspense>` boundary.
- ESLint enforces React Compiler rules: **no `setState` synchronously inside `useEffect`**, no `Date.now()` / `Math.random()` / `new Date()` during render (use `src/mock/clock.ts` constants and helpers; `newId()`/`nowIso()` only in event handlers), don't read `ref.current` during render, don't define components inside components.
- Don't create anything under `src/app/api`. Don't add `middleware.ts`.
- Use `Link` from `next/link` for navigation and `useRouter().push()` in handlers.
- Use Tailwind classes only (Tailwind 4, tokens in `src/app/globals.css`: `brand-50…950`, `shadow-card`, `shadow-popover`, `scroll-thin`). Icons: `lucide-react`. Charts: `src/components/charts/charts.tsx` (recharts).

## 3. What you own

| Concern | Location |
|---|---|
| Pages | `src/app/(app)/<your routes>/…` (see `src/config/routes.ts` — implement exactly these URLs) |
| Module-private components | `src/features/<module>/…` |
| Record types | `src/mock/modules/<module>/types.ts` |
| Workflows | `src/mock/modules/<module>/workflows.ts` |
| Seed data | `src/mock/modules/<module>/data.ts` |
| Registration | `src/mock/modules/<module>/index.ts` (the exported `MockModule`) |
| Navigation entries | `src/config/nav/<module>.ts` (already populated — adjust only your own file) |
| Dashboard cards | `src/features/dashboard/widgets/<module>.tsx` |

**Never edit files owned by the platform or another module.** Shared files are read-only for you: everything in `src/components/**`, `src/mock/*.ts` (root), `src/mock/access/**`, `src/config/routes.ts`, `src/config/nav/index.ts`, `src/app/layout.tsx`, `src/app/(app)/layout.tsx`, dashboard/work-queue/notifications/search pages. If you need something from another module's data, read its collection with `useCollection()` defensively (it may be empty) and rely on `src/mock/spine.ts` for cross-module facts.

## 4. The sample-data storyline

- Demo "today" is **11 September 2026** (`DEMO_TODAY`, `DEMO_NOW` in `src/mock/clock.ts`). Build dates with `dateFromToday(n)` / `timestampFromToday(n, "14:30")` or literal ISO strings consistent with the storyline.
- **FY 2026** is the year in procurement: GAA 2026 recorded, allocations confirmed, Final APP 2026 locked, 15 procurement projects in every lifecycle stage — see `SPINE` in `src/mock/spine.ts`. Each project fixes the ids and numbers every module must use: `proposalId/No`, `ppmpItemId`, `appItemId`, `prId/No`, `cafId/No`, `activityId/Ref`, `awardId`, `noaNo`, `contractId/No`, `supplierId`, `bidderIds`, `mycaId`, `stage`, `keyDates`. **Use these exact ids** so links between modules work (`TraceabilityChain` links by them).
- **FY 2027** planning is complete: Budget Call closed, proposals reviewed, ranking round completed, HoPE selection recorded, Indicative APP 2027 approved and locked, DBM package recorded as submitted by staff (tracked only). GAA 2027 not yet enacted.
- **FY 2028** Budget Call is **open** (opened 1 Sep 2026) with proposals in draft / submitted / endorsed / returned so the planning workflow can be tried live.
- People and offices: `src/mock/people.ts` (19 demo staff, one per role plus pairs for segregation of duties and scope). Suppliers: `src/mock/directory.ts` (10 fictional companies in different registration states) and `SUPPLIER_ACCOUNTS` for portal logins.

## 5. Data layer API

```ts
// Types
import type { MockRecord, HistoryEntry, DocumentRef, Tone } from "@/mock/types";
// Every workflow record: { id, status, officeId, history: HistoryEntry[], createdAt, updatedAt, ...your fields }

// Seed helpers
import { historyEntry, documentRef } from "@/mock/seed-helpers";

// Register seed data + record sources (src/mock/modules/<module>/index.ts)
export const planningModule: MockModule = {
  id: "planning", label: "Planning",
  seed: { collections: { proposals: PROPOSALS, budgetCalls: BUDGET_CALLS }, notifications: [...], audit: [...] },
  sources: [defineSource<Proposal>({ collection: "proposals", entityLabel: "Project proposal", moduleLabel: "Planning",
    viewPermission: "planning.proposal.view", workflow: proposalWorkflow, title: (r) => r.title, reference: (r) => r.number,
    href: (r) => routes.proposal(r.id), searchText: (r) => r.objective })],
};

// Read (client components)
import { useCollection, useRecord, useAuditTrail } from "@/mock/hooks";
const proposals = useCollection<Proposal>("proposals");
const proposal = useRecord<Proposal>("proposals", id);

// Session
import { useSession, actorOf } from "@/mock/session";
const { user, can, canAny } = useSession(); // user: name, title, office, roles, permissions, scope, isPlatformAdmin

// Write (event handlers only)
import { addRecord, updateRecord, runTransition, addNotification, newId, nowIso } from "@/mock/actions";
addRecord("proposals", record, actorOf(user), "Created proposal PROP-2028-0031");
updateRecord<Proposal>("proposals", id, { title }, actorOf(user), "Edited proposal", { historyAction: "Edited details" });

// Money: keep decimal strings, total with src/lib/decimal.ts (sumAmounts, subtractAmounts, compareAmounts, percentOf)
// Formatting: src/lib/format.ts (formatMoney, formatMoneyCompact, formatDate, formatDateTime, formatRelative, formatLabel)
```

Collection names are camelCase plurals and must be unique across modules (prefix if ambiguous, e.g. `finalPpmps`, `bidSubmissions`).

## 6. Workflows (real business rules on mock data)

```ts
import { defineWorkflow } from "@/mock/workflow";

export const proposalWorkflow = defineWorkflow<Proposal>({
  id: "planning.proposal", name: "Project proposal review", entityLabel: "Project proposal", collection: "proposals",
  states: {
    draft: { label: "Draft", tone: "neutral", description: "Being prepared by the proponent." },
    submitted: { label: "Submitted", tone: "info", description: "Awaiting division endorsement." },
    approved: { label: "Approved", tone: "success", terminal: true },
    // …
  },
  actions: [
    { code: "submit", label: "Submit for endorsement", from: ["draft", "returned"], to: "submitted", permission: "planning.proposal.submit",
      guard: (r) => (r.sections.every((s) => s.complete) ? null : "Complete HGDG, market scoping, TOR and WFP first."),
      notify: { roleCodes: ["division_head"], title: "Proposal awaiting endorsement" } },
    { code: "return", label: "Return for correction", from: ["submitted"], to: "returned", permission: "planning.proposal.return",
      variant: "secondary", requiresReason: true, forbidSameActorAs: ["submit"] },
    { code: "reject", label: "Reject", from: ["submitted"], to: "rejected", permission: "planning.proposal.reject",
      variant: "danger", requiresReason: true, forbidSameActorAs: ["submit"] },
  ],
});
```

- Transitions must follow the documented process (docs/02, docs/diagrams/0x, `STAGES` in `spine.ts`). Never let a status be edited directly.
- `requiresReason: true` for return / reject / cancel / decline / suspend / supersede.
- `forbidSameActorAs` for segregation of duties (submitter ≠ endorser ≠ approver).
- `guard` for business gates (e.g. "CAF required", "quorum not met", "documents expired"). The UI shows the reason.
- Permissions flagged step-up (CAF issue, bid opening, award approval, NTP issue, gate override…) automatically ask the user to re-enter their password in the confirm dialog.
- `patch` sets extra fields when the action runs (e.g. `issuedAt`, `number`). `notify` creates a notification for the next responsible roles.
- Register the workflow in your `RecordSource` so the record appears in **My work queue**, **global search**, and **Admin → Workflows**.

## 7. UI kit (import from `@/components/...`)

| Component | Use |
|---|---|
| `ui/page-header` `PageHeader`, `MetaItem` | Title, description, breadcrumbs, badges, meta row, actions |
| `ui/card` `Card`, `SectionHeader` | Content sections (title, description, icon, actions, footer, `padded={false}` for lists) |
| `ui/stat-card` `StatCard` | KPI tiles (label, value, icon, tone, hint, trend, href) |
| `ui/data-table` `DataTable`, `Column`, `TableFilter` | Every list: search, filters, sortable columns, pagination, row links, empty states |
| `ui/badge` `Badge`, `StatusBadge`, `MockBadge` | Labels, statuses (always use tone), placeholder markers |
| `ui/button` `Button`, `LinkButton`, `IconButton`, `buttonClasses` | Actions (`primary`, `secondary`, `outline`, `ghost`, `danger`, `success`) |
| `ui/form` `Field`, `Input`, `Textarea`, `Select`, `Checkbox`, `MoneyInput`, `FileDrop`, `FileChip` | Forms with per-field errors |
| `ui/modal` `Modal`, `Drawer` | Dialogs and side panels |
| `ui/confirm-dialog` `ConfirmDialog` | Confirmation with optional required reason and step-up |
| `ui/toast` `useToast()` | `toast.success / error / info / warning` after actions |
| `ui/tabs` `Tabs`, `Segmented` | Detail-page sections, small filters |
| `ui/feedback` `EmptyState`, `Alert`, `Skeleton`, `ProgressBar` | Empty/guidance/warning states, progress |
| `ui/data-display` `DescriptionList`, `Money`, `Avatar`, `Timeline`, `Stepper`, `KeyFigure` | Record facts, amounts, people, timelines |
| `ui/menu` `Menu` | Overflow/kebab menus |
| `charts/charts` `BarChartBasic`, `AreaChartBasic`, `DonutChart`, `ChartLegend` | Analytics |
| `workflow/workflow-actions` `WorkflowPanel`, `WorkflowActions`, `WorkflowStatusBadge` | Status + permitted actions (never hand-roll approve buttons) |
| `workflow/history` `HistoryTimeline`, `AuditTrailPanel` | Record history (from `record.history`) and audit events |
| `workflow/lifecycle` `LifecycleStepper`, `TraceabilityChain` | Procurement stage stepper; upstream/downstream links for a SPINE project |
| `workflow/documents` `DocumentList`, `ExpiryBadge` | Versioned attachments with upload dialog and expiry warnings |
| `access/guards` `RequirePermission`, `Can`, `AccessDenied` | Page and section access |

## 8. Page patterns

**List page** — `PageHeader` (title, one-line purpose, primary action if `can(...)`), optional row of 3–4 `StatCard`s, then a `DataTable` with search + status filter, sortable key columns, amounts right-aligned, status as `StatusBadge`, `rowHref` to the detail page, and a helpful empty state.

**Detail page** — `PageHeader` with breadcrumbs, reference number, status badge and key meta (office, amount, dates). Layout `grid gap-6 lg:grid-cols-3`: main column (`lg:col-span-2`) with `Tabs` (Overview / Items / Documents / History …) and a side column with `WorkflowPanel`, key facts (`DescriptionList`), and related links. Procurement records show `LifecycleStepper` and `TraceabilityChain`. Not found → friendly `EmptyState` with a back link; out of scope → `AccessDenied`.

**Create / edit form** — sections in `Card`s, `Field` + inputs with inline validation messages, `MoneyInput` for pesos, derived totals shown live, Cancel + primary submit; on success `addRecord`/`updateRecord`, `toast.success`, and navigate to the new record.

## 9. Verify before you finish

```bat
cd frontend
npx tsc --noEmit
npx eslint src/app/(app)/<your routes> src/mock/modules/<module> src/features/<module> src/config/nav/<module>.ts src/features/dashboard/widgets/<module>.tsx
```

Both must report **zero errors** for your files (ignore errors that clearly come from another module still being written, but never leave errors in yours). Do **not** run `next build` or `next dev` — the integration step does that.

## 10. Definition of done

- Every route of your module in `src/config/routes.ts` exists and renders for the right roles, with `RequirePermission`.
- Realistic seed data covering every status of every workflow, consistent with `SPINE`.
- All actions go through workflows or `addRecord`/`updateRecord`, show a confirmation where irreversible, a toast on success, and update history.
- Lists: search, filters, sort, pagination, empty states. Details: status, actions, history, documents where relevant.
- Your records appear in the work queue and global search via `sources`.
- Dashboard widgets for the roles that care about your module.
- Zero type/lint errors in your files.
