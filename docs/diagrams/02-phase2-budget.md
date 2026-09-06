# Phase 2 — Budget Allocation and Final APP

From the actual GAA or fund down to a locked Final Consolidated APP.

## Flowchart

```mermaid
flowchart TD
    START(["Appropriation or fund becomes available"]) --> REC["Planning / Budget Unit records fund<br/>fiscal year · source · classification · amount · supporting documents"]
    REC --> VALID{"Amount and required<br/>identifiers valid?"}
    VALID -->|No| REC
    VALID -->|Yes| FUND["Fund recorded"]

    FUND --> DIST["Budget personnel allocate fund to divisions"]
    DIST --> AVAIL{"Allocation within<br/>available balance?"}
    AVAIL -->|No| EXC["Blocked, or routed to approved<br/>amendment / partial-funding / reallocation path.<br/>Never silently exceeds authorised funds"]
    EXC --> DIST
    AVAIL -->|Yes| DRAFT["Allocation draft"]

    DRAFT --> CONFIRM["Authorised Budget User confirms allocation"]
    CONFIRM --> NOTIFY["System notifies affected divisions"]
    NOTIFY --> FINALPPMP["Division prepares Final PPMP and WFP<br/>within the amount actually received"]

    FINALPPMP --> CHECK{"Amounts comply with<br/>the allocation?"}
    CHECK -->|No| FINALPPMP
    CHECK -->|Yes| FPAPPROVED["Final PPMP and WFP approved"]

    FPAPPROVED --> FINALAPP["BAC Secretariat consolidates<br/>Final Consolidated APP for the whole agency"]
    FINALAPP --> BACREV["BAC reviews"]
    BACREV --> HOPEAPP{"HoPE approves?"}
    HOPEAPP -->|No| FINALAPP
    HOPEAPP -->|Yes| LOCK["Final APP locked<br/>version immutable"]

    LOCK --> READY["Approved PPMP items are now<br/>eligible sources for Purchase Requests"]
    READY --> END(["Phase 2 complete"])

    SUPP["Supplemental APP path"] -.->|"only where BRHMC policy<br/>and applicable rules authorise it"| FINALAPP

    style EXC fill:#ffe6e6
    style LOCK fill:#e6f3ff
    style SUPP fill:#fff4e6
```

## Swimlane

```mermaid
flowchart LR
    subgraph PB["Planning / Budget Unit"]
        direction TB
        pb1["Record GAA / fund"]
        pb2["Attach supporting documents"]
    end

    subgraph BO["Budget Personnel / Budget Officer"]
        direction TB
        bo1["Allocate fund to divisions"]
        bo2["Check available balance"]
        bo3["Confirm allocation"]
        bo4["Monitor balances and utilisation"]
    end

    subgraph SYS["System"]
        direction TB
        sy1["Enforce available-balance check"]
        sy2["Notify affected divisions"]
        sy3["Record funding validation evidence"]
    end

    subgraph DIV["Division / End User"]
        direction TB
        dv1["Receive allocation notice"]
        dv2["Prepare Final PPMP and WFP<br/>within allocation"]
    end

    subgraph DH["Division Head"]
        direction TB
        dh1["Review and endorse<br/>Final PPMP and WFP"]
    end

    subgraph BAC["BAC Secretariat / BAC"]
        direction TB
        bc1["Consolidate Final APP"]
        bc2["BAC review"]
        bc3["Lock approved Final APP"]
    end

    subgraph HP["HoPE"]
        direction TB
        hp1["Approve Final APP"]
    end

    pb1 --> pb2 --> bo1 --> bo2 --> sy1 --> bo3 --> sy2 --> dv1 --> dv2 --> dh1 --> bc1 --> bc2 --> hp1 --> bc3
    sy1 -.-> sy3
    bo3 --> bo4
```

## How overspending is prevented

Two people confirming allocations at the same moment must not both succeed against the same remaining balance. The system handles this with a **reservation ledger** rather than a single running-total field:

```mermaid
flowchart TD
    A["Fund recorded: total authorised amount"] --> B["Each allocation writes a reservation entry"]
    B --> C["Available = total − sum of active reservations"]
    C --> D{"Requested amount ≤ available?"}
    D -->|No| E["Rejected"]
    D -->|Yes| F["Reservation written inside a locked transaction"]
    F --> C

    style E fill:#ffe6e6
```

Why a ledger instead of a balance field: a ledger is both race-safe and auditable. You can reconstruct exactly which allocations consumed which portion of a fund and when. A single mutable number cannot answer that question.

## What the system records

| Step | Recorded permanently |
|---|---|
| Fund recorded | Recording user, source, amount, fiscal year, supporting document versions |
| Allocation created | Creating user, division, amount, available balance at that moment |
| Allocation confirmed | Confirming user, timestamp, decision |
| Funding validation | Checked amount, available amount, result, timestamp |
| Final APP locked | Approver, timestamp, exact locked version |

## Open questions affecting this phase

1. **Supplemental APP** — the legal trigger, who authorises it, and the approval path. `docs/03` explicitly says these rules must not be invented.
2. **The exception path** when a division needs more than its allocation — amendment, partial funding, or reallocation, and who approves each.
3. **Whether an allocation can be revised** after confirmation, and under what authority.
4. **Fund classifications** used by BRHMC.
5. **Official layouts** for Final PPMP, WFP, and APP output.
