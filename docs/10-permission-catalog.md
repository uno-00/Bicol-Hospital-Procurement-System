# 10 — Permission Catalogue

The complete list of things a user can be authorised to do. This is the reference the code checks against.

**Status:** DRAFT — requires approval before authorisation-dependent code is written (see ADR-017).

| Field | Value |
|---|---|
| Document | 10 — Permission Catalogue |
| Derived from | `docs/01` actors, `docs/02` workflow steps and gates, `docs/03` FR tables, `docs/07` §5–§7 |
| Approval required from | Project owner, then BRHMC (HoPE / BAC) for the role assignments |

---

## 1. How this works

**Permissions describe capabilities, not screens.** `budget.caf.issue` is a capability. "Can see the CAF page" is not.

**Roles are bundles of permissions and nothing more.** No code anywhere asks "is this user the BAC Chair?" It asks "does this user have `procurement.mode.approve`?" This is required by `docs/04` ARCH-006 and `docs/07` §5.1.

**Naming:** `module.object.action` — all lowercase, dot-separated.

`docs/07` §5.1 gives illustrative examples in shorter forms (`bidding.open`, `ntp.issue`). The canonical strings in this catalogue use the consistent three-part form (`bidding.opening.execute`, `contract.ntp.issue`). The intent is identical.

**Having a permission is not enough.** Every protected action passes four checks in order, per `docs/04` §23:

1. **Authentication** — internal staff or supplier account
2. **Permission** — does the user hold this permission
3. **Office scope** — is this record within the user's organisational scope
4. **Module gate** — is the module enabled, and do the business gates pass

A user can hold `planning.proposal.approve` and still be refused, because the proposal belongs to another division or a required gate failed.

---

## 2. Office scope

Scope is stored per user, not inferred from a role.

| Scope type | Meaning |
|---|---|
| `own_office` | Only records belonging to the user's own office or division |
| `own_and_descendants` | The user's office plus everything beneath it in the hierarchy |
| `explicit_list` | A specific named set of offices |
| `agency_wide` | All offices — granted explicitly, never implied by a role |

`docs/07` §5.2 requires that agency-wide access be explicitly authorised rather than assumed from a job title.

---

## 3. Actions requiring step-up re-authentication

These are high-risk enough that the user re-confirms their identity at the moment of acting, on top of holding the permission. The mechanism is configurable (ADR-013); the list of actions is not.

- `bidding.opening.execute`
- `bidding.submission.access_after_opening`
- `workflow.gate.override`
- `award.decision.approve`
- `contract.ntp.issue`
- `budget.caf.issue`
- `identity.role.assign`
- `policy.version.activate`
- `audit.trail.export`

---

## 4. Permissions that must never be granted to a system administrator

`docs/07` §6 and §7 require that platform administration confers no procurement authority. These permissions are refused to any role flagged as a platform administrator, regardless of what else that role holds. Tested by SEC-03 and UAT-07.

- `planning.selection.record`
- `planning.app.approve`
- `budget.caf.issue`
- `budget.allocation.confirm`
- `procurement.mode.approve`
- `bidding.opening.execute`
- `bidding.postqual.decide`
- `award.decision.approve`
- `award.noa.issue`
- `contract.sign`
- `contract.ntp.issue`
- `workflow.gate.override`

A platform administrator can create the user who holds these. They cannot exercise them.

---

## 5. Platform permissions — built in P0

### Identity and access

| Permission | Allows |
|---|---|
| `identity.user.view` | View user accounts |
| `identity.user.create` | Create a user account |
| `identity.user.update` | Change user details |
| `identity.user.disable` | Disable or lock an account |
| `identity.role.view` | View roles and their permissions |
| `identity.role.manage` | Create and modify roles |
| `identity.role.assign` | Assign a role to a user |
| `identity.permission.view` | View the permission catalogue |
| `identity.office.view` | View the office hierarchy |
| `identity.office.manage` | Create and modify offices |
| `identity.scope.assign` | Assign office scope to a user |
| `identity.session.view` | View active sessions and security events |
| `identity.supplier_account.view` | View supplier account status |
| `identity.supplier_account.approve` | Approve a supplier account |
| `identity.supplier_account.suspend` | Suspend a supplier account |

### Module management

| Permission | Allows |
|---|---|
| `admin.module.view` | View module enable state |
| `admin.module.toggle` | Enable or disable a module |

### Workflow and gates

| Permission | Allows |
|---|---|
| `workflow.instance.view` | View workflow state and transition history |
| `workflow.assignment.view` | View work assignments |
| `workflow.assignment.reassign` | Reassign a work item |
| `workflow.gate.view` | View gate results and why something is blocked |
| `workflow.gate.override` | Override an overridable gate, with reason — step-up required |
| `workflow.definition.view` | View workflow definitions and versions |

### Reference and legal policy

| Permission | Allows |
|---|---|
| `policy.policy.view` | View policies and rules |
| `policy.policy.manage` | Create and edit policy drafts |
| `policy.version.activate` | Activate a policy version with its effective date — step-up required |
| `policy.rule.manage` | Maintain rule parameters |
| `policy.mode_rule.manage` | Maintain procurement mode conditions |
| `policy.document_rule.manage` | Maintain document requirement checklists |
| `policy.approval_rule.manage` | Maintain approval chains |
| `policy.timeline_rule.manage` | Maintain deadline and SLA rules |
| `policy.numbering.manage` | Maintain numbering schemes |
| `policy.calendar.manage` | Maintain working days and holidays |
| `policy.form_version.manage` | Maintain official form templates and versions |
| `policy.reference.manage` | Maintain controlled lists — fiscal years, categories, types |

### Documents

| Permission | Allows |
|---|---|
| `document.artifact.view` | View document metadata |
| `document.version.upload` | Upload a document version |
| `document.version.download` | Download or preview a document |
| `document.version.approve` | Approve a document version |
| `document.version.supersede` | Supersede an approved version, with reason |
| `document.access_log.view` | View who accessed a sensitive document |
| `document.retention.manage` | Maintain retention metadata |
| `document.quarantine.view` | View quarantined uploads |
| `document.quarantine.release` | Release a quarantined file after review |

### Audit

| Permission | Allows |
|---|---|
| `audit.trail.view` | Search and read the audit trail |
| `audit.trail.export` | Export an audit trail — step-up required, and the export is itself audited |
| `audit.chain.verify` | Run integrity verification on the audit chain |

No permission exists to edit or delete an audit entry, for anyone. There is no code path for it.

### Notifications

| Permission | Allows |
|---|---|
| `notification.own.view` | View own notifications |
| `notification.delivery.view` | View delivery status and failures |
| `notification.template.manage` | Maintain notification templates |

---

## 6. Planning — P1

| Permission | Allows |
|---|---|
| `planning.budget_call.view` | View Budget Calls |
| `planning.budget_call.create` | Create a Budget Call |
| `planning.budget_call.open` | Open a Budget Call for submissions |
| `planning.budget_call.close` | Close a Budget Call |
| `planning.proposal.view` | View project proposals |
| `planning.proposal.create` | Create a project proposal |
| `planning.proposal.update` | Edit a draft or returned proposal |
| `planning.proposal.submit` | Submit a proposal for review |
| `planning.proposal.endorse` | Endorse a proposal — division level |
| `planning.proposal.review` | Review a proposal — planning or budget level |
| `planning.proposal.approve` | Approve a proposal |
| `planning.proposal.return` | Return a proposal with reason |
| `planning.proposal.reject` | Reject a proposal with reason |
| `planning.proposal.discuss` | Post in a proposal discussion thread |
| `planning.hgdg.manage` | Maintain HGDG information |
| `planning.market_scoping.manage` | Maintain market scoping information |
| `planning.tor.manage` | Create or attach Terms of Reference |
| `planning.wfp.manage` | Maintain the Work and Financial Plan |
| `planning.ranking.view` | View rankings and ranking history |
| `planning.ranking.create` | Create a ranking round |
| `planning.ranking.record` | Record rankings |
| `planning.ranking.complete` | Complete a ranking round |
| `planning.selection.view` | View selection decisions |
| `planning.selection.record` | Record HoPE selection of projects |
| `planning.ppmp.view` | View PPMP versions and items |
| `planning.ppmp.prepare_own` | Generate the Indicative PPMP of own office (proponent; office scope only) |
| `planning.ppmp.consolidate` | Consolidate an Indicative PPMP |
| `planning.ppmp.revise` | Create a controlled PPMP revision |
| `planning.bp202.view` | View consolidated BP202 and WFP |
| `planning.bp202.generate` | Generate consolidated BP202 and WFP |
| `planning.app.view` | View APP versions |
| `planning.app.generate` | Generate an APP from the approved source set |
| `planning.app.review` | Review an APP before HoPE approval, or return it (BRHMC answer B3) |
| `planning.app.approve` | Approve an APP |
| `planning.app.lock` | Lock an approved APP version |
| `planning.dbm_package.prepare` | Prepare the DBM submission package |
| `planning.dbm_package.record_submission` | Record an external submission reference |

---

## 7. Budget — P2

| Permission | Allows |
|---|---|
| `budget.fund.view` | View funds and GAA records |
| `budget.fund.record` | Record a fund or GAA |
| `budget.fund.update` | Amend fund details before allocation |
| `budget.allocation.view` | View allocations and remaining balance |
| `budget.allocation.create` | Create a division allocation |
| `budget.allocation.confirm` | Confirm an allocation |
| `budget.allocation.revise` | Revise a confirmed allocation, subject to policy |
| `budget.balance.view` | View balances and utilisation |
| `budget.validation.run` | Run a funding availability check |
| `budget.validation.view` | View funding validation evidence |
| `budget.final_ppmp.manage` | Prepare a Final PPMP and WFP |
| `budget.final_ppmp.approve` | Approve a Final PPMP and WFP |
| `budget.caf.view` | View CAF records |
| `budget.caf.prepare` | Prepare a CAF |
| `budget.caf.issue` | Issue a numbered CAF and lock its amount — step-up required |
| `budget.caf.print` | Produce the printable CAF |
| `budget.caf.supersede` | Supersede an issued CAF through the authorised process |
| `budget.supplemental_app.initiate` | Start a Supplemental APP process |

---

## 8. Procurement Activity — P3

| Permission | Allows |
|---|---|
| `procurement.pr.view` | View Purchase Requests |
| `procurement.pr.create` | Create a PR from an approved PPMP item |
| `procurement.pr.update` | Edit a draft or returned PR |
| `procurement.pr.submit` | Submit a PR |
| `procurement.pr.review` | Review a PR |
| `procurement.pr.approve` | Approve a PR |
| `procurement.pr.return` | Return a PR with reason |
| `procurement.pr.reject` | Reject a PR with reason |
| `procurement.market_study.manage` | Record a market study |
| `procurement.tor.manage` | Create or attach TOR and specifications |
| `procurement.activity.view` | View procurement activities |
| `procurement.activity.open` | Open a procurement activity record |
| `procurement.activity.close` | Record procurement closure or end of activity |
| `procurement.activity.cancel` | Cancel a procurement activity with reason |
| `procurement.activity.suspend` | Suspend a procurement activity |
| `procurement.activity.resume` | Resume a suspended procurement activity |
| `procurement.mode.view` | View mode recommendation and decision |
| `procurement.mode.request` | Request a mode decision |
| `procurement.mode.approve` | Decide and approve the procurement mode |
| `procurement.calendar.view` | View the Calendar of Activities |
| `procurement.calendar.manage` | Create and maintain calendar events |
| `procurement.bulletin.view` | View bid bulletins |
| `procurement.bulletin.issue` | Issue a bid bulletin |
| `procurement.bulletin.extend_deadline` | Extend a deadline via material amendment |
| `procurement.posting.publish` | Publish an opportunity |
| `procurement.clarification.respond` | Answer supplier clarifications |

---

## 9. Bidding and Evaluation — P3

| Permission | Allows |
|---|---|
| `bidding.opportunity.view` | View bid opportunities |
| `bidding.opportunity.manage` | Maintain opportunity details |
| `bidding.submission.view_metadata` | See that a bid was submitted and when — **not its contents** |
| `bidding.submission.access_after_opening` | Read bid contents after an authorised opening — step-up required |
| `bidding.intake.close` | Close bid intake |
| `bidding.opening.prepare` | Prepare an opening: time, authorisers, quorum, observers |
| `bidding.opening.execute` | Perform the authorised bid opening — step-up required |
| `bidding.opening.record_observer` | Record observer attendance |
| `bidding.opening.supersede_record` | Correct an opening record by supersession, with reason |
| `bidding.completeness.record` | Record completeness findings |
| `bidding.eligibility.confirm` | Confirm bidder eligibility — a human decision |
| `bidding.evaluation.view` | View evaluations |
| `bidding.evaluation.record` | Record technical or financial evaluation results |
| `bidding.evaluation.complete` | Complete an evaluation |
| `bidding.evaluation.correct` | Correct an evaluation entry, with reason and version |
| `bidding.abstract.generate` | Produce the Bid Abstract |
| `bidding.ranking.record` | Record ranking |
| `bidding.postqual.conduct` | Conduct post-qualification and record findings |
| `bidding.postqual.decide` | Record the post-qualification pass or fail decision |
| `bidding.protest.record` | Record a protest or motion for reconsideration |
| `bidding.protest.resolve` | Resolve a protest and lift the suspension |
| `bidding.bid_security.manage` | Record and validate bid security |
| `bidding.failed.declare` | Declare a failed procurement |

No permission grants access to sealed bid contents before opening. `bidding.submission.view_metadata` is deliberately limited to the fact and timestamp of submission.

## 10. Award — P3

| Permission | Allows |
|---|---|
| `award.recommendation.prepare` | Prepare an award recommendation |
| `award.resolution.record` | Record a BAC resolution |
| `award.conflict_check.record` | Record conflict-of-interest and beneficial-ownership checks |
| `award.decision.view` | View award decisions |
| `award.decision.approve` | Approve an award — step-up required |
| `award.noa.issue` | Issue the Notice of Award |
| `award.decision.decline` | Record that an award was not approved |

---

## 11. Supplier — P2.5 and P4

### Internal-facing

| Permission | Allows |
|---|---|
| `supplier.record.view` | View the supplier directory |
| `supplier.registration.review` | Review a supplier registration |
| `supplier.registration.approve` | Approve a supplier registration |
| `supplier.registration.return` | Return a registration with reason |
| `supplier.registration.reject` | Reject a registration with reason |
| `supplier.document.view` | View supplier documents |
| `supplier.document.validate` | Validate supplier documents |
| `supplier.eligibility.manage` | Set eligibility, suspension, or blacklist status |
| `supplier.participation.view` | View participation records |
| `supplier.beneficial_ownership.view` | View beneficial ownership information — restricted |

### Supplier-facing

Held by supplier accounts, always scoped to their own records.

| Permission | Allows |
|---|---|
| `portal.profile.manage` | Maintain own company profile |
| `portal.document.upload` | Upload own documents |
| `portal.document.view` | View own documents |
| `portal.opportunity.view` | View opportunities available to them |
| `portal.participation.join` | Join an opportunity |
| `portal.bid.submit` | Submit a sealed bid |
| `portal.bid.view_own_receipt` | View own submission receipt |
| `portal.clarification.ask` | Ask a clarification question |
| `portal.notice.view` | View own notices |

A supplier permission can never resolve an internal record. This is enforced by the separate authentication guard, not by these permissions alone.

---

## 12. BAC and MYCA — P2.5 and P6

| Permission | Allows |
|---|---|
| `bac.committee.view` | View committees |
| `bac.committee.manage` | Maintain committee composition and effective dates |
| `bac.member.manage` | Maintain members and assignments |
| `bac.twg.assign` | Assign TWG members and evaluators |
| `bac.activity.view` | View BAC activities |
| `bac.activity.record` | Record meetings, attendance, and minutes |
| `bac.resolution.draft` | Draft a resolution |
| `bac.resolution.approve` | Approve a resolution |
| `myca.request.view` | View MYCA requests |
| `myca.request.create` | Create a MYCA request |
| `myca.request.endorse` | Endorse, return, or reject a MYCA request |
| `myca.record.manage` | Record MYCA issuance details and evidence |

---

## 13. Contract and post-award — P3 and P6

| Permission | Allows |
|---|---|
| `contract.record.view` | View contracts |
| `contract.record.create` | Create a contract linked to an award |
| `contract.version.manage` | Maintain contract versions |
| `contract.review.legal` | Record legal review |
| `contract.sign` | Record a signature in the signature ladder |
| `contract.performance_security.manage` | Record and validate performance security |
| `contract.ntp.issue` | Issue the Notice to Proceed — step-up required |
| `contract.milestone.manage` | Maintain implementation milestones |
| `contract.delivery.record` | Record a delivery |
| `contract.inspection.record` | Record an inspection |
| `contract.acceptance.decide` | Accept or reject a deliverable |
| `contract.variation.record` | Record a controlled contract variation |
| `contract.payment.track` | Record payment status — not a disbursement claim |
| `contract.closeout.record` | Record contract close-out |
| `contract.performance.rate` | Record supplier performance |

---

## 14. Reporting — P5

| Permission | Allows |
|---|---|
| `report.catalog.view` | See which reports are available |
| `report.operational.run` | Run operational reports |
| `report.budget.run` | Run budget and utilisation reports |
| `report.compliance.run` | Run compliance and red-flag reports |
| `report.audit.run` | Run audit trail reports |
| `report.export.pdf` | Export to PDF |
| `report.export.data` | Export to CSV or XLSX |
| `report.run_history.view` | See who ran which reports |
| `dashboard.own.view` | View own role dashboard |
| `dashboard.management.view` | View management dashboards |

Every report applies the requesting user's office scope in the query. Running a report is recorded.

Implementation note (2026-10-20, provisional with the bundles in §15): every role that holds any `report.*.run` permission is also given `report.catalog.view` and `dashboard.own.view`, because a report that can be run must be listable. The catalogue lists only the reports the user may run.

---

## 15. Provisional role bundles

**These are a starting point derived from `docs/01` §5 and `docs/07` §6. They are not approved.** The real bundles come from BRHMC's approval and delegation matrix — see `docs/brhmc/QUESTIONS-FOR-BRHMC.md` question C2.

| Role | Core capability | Typical scope |
|---|---|---|
| End User / Proponent | Create proposals and planning inputs; create PRs; implementation inputs | `own_office` |
| Division Head | Endorse proposals and PPMP; view division records | `own_and_descendants` |
| Planning / Budget Unit | Budget Call; consolidation; BP202/WFP; fund recording | `agency_wide` for planning data |
| Budget Officer | Funding validation; CAF issuance; balance monitoring | `agency_wide` for budget data |
| BAC Secretariat | Procurement administration; calendar; postings; supplier review; proceedings | `agency_wide` |
| BAC / Chair | Mode approval; proceedings; evaluation review; award recommendation | `agency_wide` |
| BAC TWG / Evaluator | Technical and financial evaluation; post-qualification support | Assigned procurements only |
| Procurement Unit | Administrative processing; notices; documents; calendar | `agency_wide` |
| Legal | Contract and legal review; protest support | `agency_wide`, read-heavy |
| Accounting / Finance | Payment status tracking | `agency_wide`, finance records |
| Inspection / Property | Delivery, inspection, acceptance | Assigned contracts (an `inspector` assignment on the procurement activity) |
| HoPE | Selection; APP approval; award; NOA; NTP as delegated | `agency_wide` |
| Auditor / COA view | Read and export audit trails and reports | `agency_wide`, read only |
| Observer | Attend and be recorded at openings | Assigned openings |
| Supplier | Own profile, documents, participation, bids | Own records only |
| System Administrator | Platform configuration and user administration | `agency_wide` config, **no procurement authority** |

---

## 16. Rules for maintaining this catalogue

1. **A new action needs a permission here first.** If code needs a check that does not exist in this list, add it here in the same change.
2. **Never check a role name.** If you find yourself needing to, the missing thing is a permission.
3. **Never widen a permission to make a screen work.** Add a narrower permission instead.
4. **Read-only and act-upon are separate.** `budget.caf.view` and `budget.caf.issue` are different capabilities and are never combined.
5. **Scope is not a permission.** Holding a permission does not imply which records it applies to. Scope is separate and always enforced.
6. **New high-risk actions get evaluated for step-up** and for the administrator exclusion list.

---

## 17. Traceability

| Source | What it required | Where satisfied |
|---|---|---|
| `docs/03` FR-PLT-002 | Permission checked server-side on every protected action | Section 1 four-check sequence |
| `docs/03` FR-PLT-003 | Organisational scope enforced by backend | Section 2 |
| `docs/03` FR-SEC-003 | Segregation of duties | Section 4 plus per-transition rules |
| `docs/03` FR-SEC-004 | Super Administrator boundary | Section 4 |
| `docs/03` FR-SEC-005 | Supplier and internal separation | Section 11 |
| `docs/03` FR-SEC-006 | Restricted bid content | Section 9 |
| `docs/04` ARCH-006 | Permission over role names | Sections 1 and 16 |
| `docs/07` §5.1 | Capability-named permissions | Naming convention, section 1 |
| `docs/07` §5.2 | Explicit user-to-office scopes | Section 2 |
| `docs/07` §7 | Segregation-of-duties controls | Section 4 |
