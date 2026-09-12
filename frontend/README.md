# BRHMC BPMS — Frontend (clickable prototype)

A complete, clickable prototype of the **Bicol Regional Hospital and Medical Center Procurement Management System**: planning, budget, procurement, bidding, awards, contracts, suppliers, BAC/MYCA, reports and administration, plus the supplier portal and public bid opportunities.

It runs **entirely in the browser on invented records** — no backend, database or internet connection is needed. The UI deliberately looks and reads like the live system (no "demo" labels); every person, supplier, amount and record is fictional. Nothing is connected to live hospital systems.

## Run it

```bat
cd C:\bicol-procurement\frontend
npm install
npm run dev
```

Open http://localhost:3000. For a faster, production-like run: `npm run build` then `npm start`.

| Entry point | URL |
|---|---|
| Staff sign-in (home page) | `/` |
| Supplier portal | `/portal/login` |
| Public bid opportunities (no account) | `/opportunities` |
| Restore the original records and sign everyone out (unlisted) | `/reset` |

## Accounts

Every account uses the password **`password`**. Both sign-in pages have an account dropdown under the sign-in form — choose an account and press **Continue** (staff accounts are grouped by area of work, suppliers by registration status). The staff dropdown also works without JavaScript: it submits `/?as=<userId>`, which the middleware turns into a session cookie. To change role, sign out (profile menu) and choose another account.

### Hospital staff (one per role)

| Name | Role | Office | Email |
|---|---|---|---|
| Dr. Andrea Villanueva | End User / Proponent | Pathology | a.villanueva@bpms.local |
| Dr. Joel Morales | End User / Proponent | Radiology | j.morales@bpms.local |
| Grace Umali, RN | End User / Proponent | Nursing Service | g.umali@bpms.local |
| Dr. Ramon Castillo | Division Head | Medical Service | r.castillo@bpms.local |
| Leonora Bañez, RN | Division Head | Nursing Service | l.banez@bpms.local |
| Liza Mercado | Planning Officer | Planning Unit | l.mercado@bpms.local |
| Joselito Ramos | Budget Officer | Budget Section | j.ramos@bpms.local |
| Teresita Aquino, CPA | Accounting | Accounting Section | t.aquino@bpms.local |
| Carmela De Guzman | BAC Secretariat | BAC Secretariat | c.deguzman@bpms.local |
| Dr. Eduardo Bautista | BAC Chairperson | Bids and Awards Committee | e.bautista@bpms.local |
| Engr. Patricia Navarro | BAC Member | Bids and Awards Committee | p.navarro@bpms.local |
| Mark Anthony Reyes | TWG Evaluator | Engineering | m.reyes@bpms.local |
| Rhea Salvador | Procurement Unit | Procurement Unit | r.salvador@bpms.local |
| Rolando Mendoza | Inspection & Property | Supply & Property | r.mendoza@bpms.local |
| Nestor Villareal | Observer | Bids and Awards Committee | n.villareal@bpms.local |
| Dr. Victoria Lim | Head of Procuring Entity | Office of the Medical Center Chief | v.lim@bpms.local |
| Atty. Benjamin Cruz | Legal Officer | Legal Unit | b.cruz@bpms.local |
| Gloria Tan | COA Auditor (read-only) | COA Audit Team | g.tan@bpms.local |
| Kevin Dizon | System Administrator (no procurement authority) | IT Section | k.dizon@bpms.local |

### Suppliers (portal)

| Company | Registration status | Email |
|---|---|---|
| Mayon Medical Supplies Corporation | Approved | bids@mayonmedical.example |
| Isarog Biomedical Trading | Approved | procurement@isarogbiomed.example |
| Bicol Diagnostics Solutions, Inc. | Approved | tenders@bicoldx.example |
| Pacific Healthcare Distributors Co. | Approved | govsales@pacifichealth.example |
| Albay Oxygen and Industrial Gases, Inc. | Approved | hospitalsales@albayox.example |
| Tabaco Medical Equipment Center | Approved | service@tmec.example |
| Legazpi Hospital Linens and Garments Co. | Approved | sales@lhlgarments.example |
| Caramoan Surgical Instruments Enterprise | Pending review | caramoan.surgical@example.com |
| Virac Office and IT Solutions | Returned for correction | bids@voit.example |
| Bulusan Pharma Trading | Suspended | tenders@bulusanpharma.example |

## What behaves like the real system

- **Role-based access.** Navigation, pages and buttons follow the permission catalogue (`docs/10-permission-catalog.md`) and each role's office scope. Opening a page you are not allowed to see shows an access-denied screen.
- **Real workflows.** Records move only through their documented steps (e.g. a purchase request is submitted, endorsed, approved, funded by a CAF, then procured). Segregation of duties is enforced (you cannot endorse what you submitted), returns and rejections require a reason, and business rules block steps with an explanation.
- **Step-up confirmation.** High-risk actions — issuing a CAF, opening bids, approving an award, issuing the Notice to Proceed — ask you to re-enter your password.
- **History, audit and notifications.** Every action is recorded in the record's history and the audit trail, and notifies the next responsible role.
- **Sealed bids.** Bid amounts are unreadable to everyone until the authorised opening.
- **Honest status labels.** Values BRHMC has not yet confirmed (thresholds, quorum, checklists, ranking weights) show "Pending validation"; external actions (PhilGEPS posting, DBM submission, payments, signatures) show "Recorded by staff".

Changes made while using it are saved **only in that browser** (localStorage). Open `/reset` to restore the original records.

## How it is built

- Next.js 16 (app router), React 19, TypeScript, Tailwind CSS 4, lucide-react icons, recharts.
- `src/mock/` — records per module, the workflow engine, sessions and permissions (mirrors the backend's permission codes and workflow rules).
- `src/components/` — shared UI kit, app shell, workflow components.
- `src/app/` — pages: `(app)` staff workspace, `(portal)` supplier portal, `(public)` public pages; `/` and `/login` are the staff sign-in.
- `MOCKUP-GUIDE.md` — conventions for extending the prototype module by module.

The Laravel API in `../backend` is not used by this prototype. When a module is connected to the real API, its pages switch from the mock store to the API client in `src/lib/api/` while keeping the same screens, permission codes and workflow states.
