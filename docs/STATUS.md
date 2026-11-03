# BPMS status — what works and what is missing

As of 3 November 2026, branch `main`. Kept honest: an item is "done" only when it is built and its tests pass.

## Done in this update

| What | Result |
|---|---|
| Rules from the IRR of RA 12009 | The 11 modes of Sec. 26.1 (no "Shopping"), the BAC quorum of Sec. 42.2 (majority of the BAC with the Chair or Vice-Chair present; observers not required, Sec. 43.2), the opening video of Sec. 38.3 (Competitive Bidding above ₱10M Goods, ₱20M Infrastructure, ₱5M Consulting), and Early Procurement (Sec. 12): no EPA confirmation at Indicative APP approval; the Notice of Award checks the issued CAF and the approved Final APP. Each rule is stored with its IRR section and replaces the "test entry" stand-in. |
| Administration → Users on the server | Create a staff account (one-time password shown once), change details, office and scope, lock, disable, re-enable, assign and end roles with their basis. Nobody changes their own account; an administrator account cannot also hold procurement roles; every change is audited; nothing is deleted. A new account can sign in. |
| Notice records | The supplier's receipt of the NOA and the NTP, and the PhilGEPS references for the award and the contract, are saved on the server, once, with who recorded them. |
| Testing | Batch 2, Part 3 (B2-20 to B2-24) covers these. `testing\update.bat` updates a test database without erasing Batch 1. |

## Forms

| Form | In BPMS | Basis |
|---|---|---|
| PPMP (Indicative and Final), APP (Indicative and Final), Contract | Yes | GPPB standard forms (Res. 03-2025) |
| Project Proposal, HGDG Checklist, Market Scoping Checklist, BP Form 202, WFP (Annex C) | Yes | Forms BRHMC/DOH gave for the budget call |
| Purchase Request, CAF, Abstract of Bids, Bid Opening record, BAC Resolution, Notice of Award, Notice to Proceed, IAR | Yes | BPMS layout; GPPB has no standard form for these, or BRHMC has not given its own. Pending BRHMC. |
| Invitation to Bid (PBD Section I) | **No** | GPPB Philippine Bidding Documents for Goods |
| Bid Form, Price Schedules, Omnibus Sworn Statement, Bid Securing Declaration (PBD Section VIII) | **No** | Filled in by suppliers. BPMS accepts their uploads but does not offer the blank forms or fill them. |
| Infrastructure and Consulting bidding documents | **No** | Only Goods was followed |

## Still missing — we can build these without BRHMC

1. **The rest of Administration.** Roles & Permissions, Offices, Policies, Reference data (lists, numbering, holidays), Modules, Notification log and the Administration audit view still show sample data. The server already has endpoints for policies, reference lists, numbering, holidays, modules, the audit trail and the delivery log; the screens are not connected. There is no server side yet for editing role bundles or offices.
2. **The staff directory on the screens is built in.** People pickers (committee members, inspectors, signatories) list only the built-in accounts. A new account can sign in and work, but does not appear in those pickers, and an office created on the server is not recognised.
3. **Staff passwords.** No "forgot password" for staff, and no forced change of the one-time password at first sign-in.
4. **Supplier side.** Beneficial ownership declarations and portal clarification questions are not saved on the server.
5. **Early procurement before the budget is final.** A Purchase Request needs the locked Final APP, so bidding before the GAA (true EPA) is not supported.
6. **Contract time from the NTP receipt.** The receipt is recorded, but the contract days and due dates are not yet recomputed from it on the server.
7. **Forms not built:** see the table above.

## Still missing — needs BRHMC

- Their own layouts, or approval of ours, for the PR, CAF, Abstract, NOA, NTP and IAR (Batch 2, B2-14).
- Who signs each form, and whether a recorded approval replaces a wet signature (B2-15, B2-16).
- Values still marked "test entry" or "pending BRHMC": required supplier documents, completeness and post-qualification checklists, conflict-of-interest items, signing order, performance security forms and period, variation limit, close-out checklist, rating criteria, ranking method, evaluation method (B2-19).
- Approval of the permission catalogue and the role bundles (who may assign roles, docs/10).
- Whether they need early procurement before the final budget (B2-18).

## Go-live work, not started

Installing on BRHMC's server; real email and file storage (S3); Redis and queues; security and penetration testing; backup and restore drill; accessibility check; user acceptance testing signed by BRHMC; Data Protection Officer sign-off; deployment and rollback runbooks (TASKS.md, Stage 8).
