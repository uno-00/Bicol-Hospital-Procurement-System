# Procurement Status Flow

The exact statuses a procurement activity passes through. This is not a free-text status field — the system only permits the moves shown here, and it checks on the server.

## Main path

```mermaid
stateDiagram-v2
    [*] --> draft_pr

    draft_pr --> submitted : submit PR
    submitted --> returned : return with reason
    returned --> draft_pr : correct and resubmit
    submitted --> caf_pending : PR approved

    caf_pending --> caf_issued : Budget Officer issues CAF<br/>(amount locks)
    caf_issued --> method_pending : request mode decision
    method_pending --> method_approved : authorised person approves mode<br/>(recommendation is not enough)

    method_approved --> preparation : open procurement activity<br/>create Calendar of Activities
    preparation --> posted : publish opportunity
    posted --> receiving : bid intake opens
    receiving --> opened : authorised bid opening<br/>(quorum required)

    opened --> evaluating : completeness and evaluation
    evaluating --> post_qualifying : ranking recorded
    post_qualifying --> recommended : post-qualification passed<br/>BAC resolution issued
    recommended --> hope_approved : award approved
    hope_approved --> noa_issued : Notice of Award issued
    noa_issued --> contracted : contract signed<br/>(signature ladder complete)
    contracted --> ntp_issued : Notice to Proceed issued

    ntp_issued --> [*] : implementation begins
```

## Exception paths

```mermaid
stateDiagram-v2
    state "any active state" as active

    active --> suspended : protest or motion for reconsideration filed
    suspended --> active : protest resolved

    active --> cancelled : authorised cancellation<br/>(reason recorded)
    cancelled --> [*]

    state "post_qualifying" as pq
    pq --> pq : top-ranked bidder fails<br/>move to next-ranked bidder
    pq --> failed : no bidders remain

    state "receiving" as rc
    rc --> failed : no bids received

    failed --> [*] : follow applicable next procedure<br/>(all prior proceedings preserved)
```

## What each status means

| Status | Meaning | Who acts next |
|---|---|---|
| `draft_pr` | Purchase Request being prepared | End User |
| `submitted` | PR formally submitted for review | Authorised reviewers |
| `returned` | Sent back for correction, reason recorded | End User |
| `caf_pending` | PR approved, awaiting Certificate of Availability of Funds | Budget Officer |
| `caf_issued` | CAF issued and amount locked | BAC Secretariat |
| `method_pending` | Awaiting the procurement mode decision | Authorised decision maker |
| `method_approved` | Mode decided and recorded by a human | BAC Secretariat |
| `preparation` | Procurement record open, calendar being set | BAC Secretariat |
| `posted` | Opportunity published | Suppliers |
| `receiving` | Sealed bid intake open | Suppliers |
| `opened` | Authorised opening completed, bids now readable | BAC / TWG |
| `evaluating` | Technical and financial evaluation under way | BAC / TWG |
| `post_qualifying` | Post-qualification of the ranked bidder | Authorised evaluators |
| `recommended` | BAC resolution recommending award | HoPE |
| `hope_approved` | Award approved | BAC Secretariat |
| `noa_issued` | Notice of Award issued | Supplier, contract staff |
| `contracted` | Contract signed through the required sequence | HoPE / authorised approver |
| `ntp_issued` | Notice to Proceed issued, implementation clock started | Implementation |
| `suspended` | Downstream steps halted by an unresolved protest | Whoever resolves the protest |
| `failed` | Procurement did not produce an award | Follow applicable next procedure |
| `cancelled` | Authorised cancellation, reason recorded | — |

## Why this is built as a controlled state machine

Three things this design prevents:

**Skipping ahead.** Calling the "issue Notice to Proceed" action while the record is at `evaluating` is refused. The system checks that the move is legal from the current status, not just that the user has permission.

**Editing the status directly.** There is no endpoint that lets a client set the status field. Status changes only happen as a side effect of a named action, inside a database transaction, with an audit entry written in the same transaction.

**Losing history.** Every move records who did it, when, from which status to which, and the reason where one is required. The chain of moves is permanent.

## Where gates attach

Each arrow in the main path can have gates on it. A gate is a condition checked before the move is allowed:

| Move | Gates checked |
|---|---|
| `draft_pr → submitted` | Required data complete · PPMP item approved · APP inclusion · remaining allocation · MYCA where applicable |
| `caf_pending → caf_issued` | Funding availability confirmed |
| `caf_issued → method_pending` | Valid CAF present |
| `method_pending → method_approved` | Decision maker authorised · justification recorded |
| `preparation → posted` | Calendar set · required documents present |
| `receiving → opened` | Intake closed · opening authorisation · quorum · observers recorded |
| `post_qualifying → recommended` | Post-qualification passed · no unresolved protest |
| `recommended → hope_approved` | Funding gate · conflict-of-interest check · blacklist check |
| `contracted → ntp_issued` | Required signatures complete |

A blocked gate can only be passed by an authorised override, which requires the specific override permission plus a written reason, and is permanently recorded. Not every gate is overridable — that is part of the gate's configuration.
