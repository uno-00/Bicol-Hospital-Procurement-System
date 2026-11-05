# BPMS status — what works and what is missing

As of 4 November 2026, branch `main`. Kept honest: an item is "done" only when it is built and its tests pass.

## Done in this update

| What | Result |
|---|---|
| Rules from the IRR of RA 12009 | The 11 modes of Sec. 26.1 (no "Shopping"), the BAC quorum of Sec. 42.2 (majority of the BAC with the Chair or Vice-Chair present; observers not required, Sec. 43.2), the opening video of Sec. 38.3 (Competitive Bidding above ₱10M Goods, ₱20M Infrastructure, ₱5M Consulting), and Early Procurement (Sec. 12): no EPA confirmation at Indicative APP approval; the Notice of Award checks the issued CAF and the approved Final APP. Each rule is stored with its IRR section and replaces the "test entry" stand-in. |
| Administration → Users on the server | Create a staff account (one-time password shown once), change details, office and scope, lock, disable, re-enable, assign and end roles with their basis. Nobody changes their own account; an administrator account cannot also hold procurement roles; every change is audited; nothing is deleted. A new account can sign in. |
| Notice records | The supplier's receipt of the NOA and the NTP, and the PhilGEPS references for the award and the contract, are saved on the server, once, with who recorded them. |
| More rules from the IRR (4 Nov) | Performance security minimums by form and kind (Sec. 68.4: 5% cash or bank instrument, 10% for Infrastructure; 30% surety bond), refused below the minimum. Variation increases up to 10% of the original price, up to 20% with the HoPE's approval (Sec. 71.1.1, 71.2.1). Protest filing periods (Sec. 83.1, 83.2: 3 days for reconsideration, 7 days for a protest after a denied reconsideration) with decision due dates (Sec. 83.1, 84.1). The bid completeness, post-qualification, conflict-of-interest and supplier registration checklists now list the IRR's items (Sec. 54.2, 54.4, 63.2, 63.3, 81.1, 82, 20). |
| Third round (4 Nov) | IRR deadline checks on the Calendar of Activities (Sec. 50.3 posting, 51.1/51.2 pre-bid, 54.5 maximum bid period, 67.3 working days), blocking posting on the real server; observer invitations with the Sec. 43 check before the opening; bid security minimums (Sec. 56.2) and the protest fee (Sec. 83.2) computed and shown; contract time counted from the NTP receipt; staff password change, administrator one-time password, and a forced change at first sign-in (enforced on the server); supplier beneficial ownership declarations (Sec. 82) kept and shown to Legal; the Invitation to Bid printed in the GPPB Section I wording. |
| Fourth round (4 Nov) | Staff directory from the server, so new accounts appear in people pickers; staff "forgot password" by email code; the remaining IRR periods (bid bulletin 7 days, Sec. 51.4/51.5, refused on the real server; clarifications under 10 days flagged, 51.5.1; due dates for bid validity 57.1, post-qualification 63.8, notices 66.1, HoPE action 66.2, contract 66.5 and award 67.1); portal questions read from the server only; Bid Form and Bid Securing Declaration printable on the portal; Administration → Policies, Reference data, Holidays, Modules, Notification log and Audit trail on the server, with holidays, list items and module switches saved and audited. |
| Fifth round (5 Nov) | Administration → Signatories (who signs each position, from office orders; the administrator can never be one); the CAF names the Chief Accountant (PD 1445 Sec. 86), the IAR the Supply and/or Property Custodian (COA GAM App. 62), the PR the approving official; the PR in the COA GAM Appendix 60 layout and numbered serial-month-year; close-out records the IRR Sec. 90.1 warranty (3 months / 1 year) and retention (1–5%, default 1%); the DBM no-ties ranking rule loaded with its source; the GPPB Procurement Monitoring Report in Reports. |
| Sixth round (5 Nov) | Administration → BRHMC settings: the choices the law leaves to BRHMC (signature method, accepted performance security forms, contract signing order, supplier rating), each a dated, audited version with its basis; a refused security form is blocked on the contract; printed forms carry an e-signature line when set to electronic. Offices added, renamed, moved and deactivated on screen; role permissions changed on screen (password confirmed; never a role you hold; never procurement permissions for an administrator role). Reference items end-dated and holidays withdrawn (kept on record; IRR items cannot be ended). Not built: early procurement (changes the PR → CAF order; needs its own build); Omnibus Sworn Statement and Price Schedule printouts (need the official GPPB form text). |
| Testing | Batch 2, Part 3 (B2-20 to B2-50) covers these. `testing\update.bat` updates a test database without erasing Batch 1. |

## Forms

| Form | In BPMS | Basis |
|---|---|---|
| PPMP (Indicative and Final), APP (Indicative and Final), Contract | Yes | GPPB standard forms (Res. 03-2025) |
| Project Proposal, HGDG Checklist, Market Scoping Checklist, BP Form 202, WFP (Annex C) | Yes | Forms BRHMC/DOH gave for the budget call |
| Purchase Request, CAF, Abstract of Bids, Bid Opening record, BAC Resolution, Notice of Award, Notice to Proceed, IAR | Yes | BPMS layout; GPPB has no standard form for these, or BRHMC has not given its own. Pending BRHMC. |
| Invitation to Bid (PBD Section I) | Yes | GPPB Philippine Bidding Documents for Goods; office hours, fee and eligibility choice filled by hand |
| Bid Form, Price Schedules (from within the Philippines / from abroad), Omnibus Sworn Statement, Bid Securing Declaration | Yes | GPPB PBD for Goods, Section VIII, and for Infrastructure Projects, Section IX (First Edition, May 2025). Supplier portal → opportunity → Forms, filled with the project and the company; prices written by hand |
| Performance Securing Declaration, Bank Guarantee Form for Advance Payment | **No** | Named in the PBDs but the forms are not in them |
| Consulting Services bidding documents and forms | **No** | No GPPB-hosted copy found |
| Bill of Quantities, Detailed Estimates (Infrastructure) | **No** | Prepared per project by the BAC with the bidding documents |

## Still missing — we can build these without BRHMC

Nothing. Everything that the IRR, COA, DBM and GPPB sources on file allow is built. What is left needs either an official document we do not have, a BRHMC decision, or go-live work.

## Needs an official document we do not have

1. **Performance Securing Declaration** and **Bank Guarantee Form for Advance Payment**: the PBDs name them but do not contain them.
2. **Consulting Services** PBD (only a copy on another agency's site was found).
3. GPPB's standard **Abstract of Bids, BAC Resolution, Notice of Award, Notice to Proceed** (Res. 03-2025, Annex A: to be issued); BPMS layouts are used meanwhile.

## Settled without a BRHMC answer (7th round, 5 Nov)

Each has a starting value from the law or common government practice, shown with its source, and an administrator changes it in Administration → BRHMC settings or the Roles screen when BRHMC decides otherwise:

- **Award criteria:** IRR Sec. 49.2: the BAC picks LCRB, MEARB, MARB or HRRB per project at the pre-procurement conference.
- **Close-out checklist:** IRR Sec. 68.6 and 90.1 items, editable.
- **Supplier documents:** IRR Sec. 52.1 (PhilGEPS Platinum certificate), editable in Reference Data.
- **Sealed-bid key:** live custody with a dedicated key held by IT (`php artisan bpms:sealing-key`).
- **Roles and segregation of duties:** the docs/10 bundles, editable on the Roles screen.
- **Supplemental APP:** IRR Sec. 7.9, by Final PPMP revision and a new Final APP version.
- **Blacklisting:** the HoPE's order under IRR Sec. 99 to 105 is recorded on the supplier.
- **Signature method, security forms, signing order, supplier rating:** starting values loaded; editable.

## Waiting on a BRHMC decision before building

- **Early procurement before the budget is final (Sec. 12.1).** A Purchase Request needs the locked Final APP. Building EPA changes how a purchase links to its funds; BRHMC first says whether it procures this way (question 13).

## Still missing — needs BRHMC

- Their own layouts, or approval of ours, for the PR, CAF, Abstract, NOA, NTP and IAR (Batch 2, B2-14).
- Who signs each form and whether a recorded approval replaces a wet signature: **the administrator can now set these** (Signatories; BRHMC settings). BRHMC only gives the office orders.
- The contract signing order, accepted security forms and supplier rating method: **settable in BRHMC settings**; BRHMC confirms the values. Still fixed in code until BRHMC answers: the close-out checklist and the award criteria in its bidding documents (B2-19).
- Approval of the permission catalogue and the role bundles (who may assign roles, docs/10).
- Whether they need early procurement before the final budget (B2-18).

## Go-live work, not started

Installing on BRHMC's server; real email and file storage (S3); Redis and queues; security and penetration testing; backup and restore drill; accessibility check; user acceptance testing signed by BRHMC; Data Protection Officer sign-off; deployment and rollback runbooks (TASKS.md, Stage 8).
