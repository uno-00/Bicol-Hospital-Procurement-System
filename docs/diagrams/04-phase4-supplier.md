# Phase 4 — Supplier Portal

Public opportunity viewing, supplier registration subject to BAC Secretariat approval, and sealed bid participation.

## Flowchart

```mermaid
flowchart TD
    START(["Public visitor opens the portal"]) --> BROWSE["Browse published bid opportunities<br/>NO account required"]
    BROWSE --> PUBLICONLY["Only legally public information is shown.<br/>No sealed bids, no evaluator identities,<br/>no internal procurement data"]
    PUBLICONLY --> WANT{"Wants to participate?"}
    WANT -->|No| VIEWONLY(["Viewing only — nothing else needed"])
    WANT -->|Yes| REGISTER["Create supplier account<br/>company identity · contact information · registration details"]

    REGISTER --> PENDING["Account status: PENDING<br/>Cannot bid yet"]
    PENDING --> UPLOAD["Upload required documents<br/>with issue and expiry dates"]

    UPLOAD --> FILECHECK{"File passes validation?<br/>type · size · signature · malware scan"}
    FILECHECK -->|No| FILEREJECT["Rejected or quarantined.<br/>No document record pointing to a bad file"]
    FILEREJECT --> UPLOAD
    FILECHECK -->|Yes| SUBMITTED["Documents submitted for validation"]

    SUBMITTED --> REVIEW["BAC Secretariat reviews completeness and validity"]
    REVIEW --> VALID{"Documents current and complete?"}
    VALID -->|"Missing or expired"| RETURN["Returned with reason.<br/>Previous version stays auditable"]
    RETURN --> UPLOAD
    VALID -->|Rejected| REJECTED["Rejected with reason recorded"]
    VALID -->|Yes| APPROVED["Account APPROVED by BAC Secretariat"]

    APPROVED --> ELIGNOTE["General approval is NOT automatic eligibility<br/>for every procurement. Each opportunity<br/>has its own eligibility check"]
    ELIGNOTE --> PARTICIPATE["Supplier accesses an eligible opportunity"]

    PARTICIPATE --> ELIGCHECK{"Eligibility gate:<br/>documents valid · not suspended<br/>· not blacklisted · before deadline"}
    ELIGCHECK -->|Fails| ELIGBLOCK["Configured outcome applied:<br/>block, warn, or return.<br/>Never silently ignored"]
    ELIGCHECK -->|Passes| PARTREC["Participation record created"]

    PARTREC --> BIDWIZ["Bid submission: upload required bid documents<br/>and required declarations"]
    BIDWIZ --> DEADLINE{"Before the submission deadline?"}
    DEADLINE -->|No| LATEREJECT["Rejected. Timestamp preserved"]
    DEADLINE -->|Yes| SEAL["Bid stored sealed — see Phase 3"]

    SEAL --> RECEIPT["Submission receipt issued:<br/>timestamp · reference · hash"]
    RECEIPT --> IMMUTABLE["After the deadline the submission is immutable.<br/>It cannot be replaced through any normal path"]
    IMMUTABLE --> WAIT["Supplier waits for the authorised opening"]
    WAIT --> NOTICES["Supplier receives notices and status changes"]
    NOTICES --> END(["Participation complete"])

    EXPIRY["System monitors document expiry dates"] -.->|"configured warning offsets"| ALERT["Supplier and Secretariat notified"]
    ALERT -.-> UPLOAD

    style FILEREJECT fill:#ffe6e6
    style REJECTED fill:#ffe6e6
    style ELIGBLOCK fill:#ffe6e6
    style LATEREJECT fill:#ffe6e6
    style SEAL fill:#ffe6e6
    style APPROVED fill:#e6f3ff
    style ELIGNOTE fill:#fff4e6
```

## Swimlane

```mermaid
flowchart LR
    subgraph PUB["Public Visitor"]
        direction TB
        pu1["Browse opportunities"]
        pu2["View public documents"]
    end

    subgraph SUP["Supplier"]
        direction TB
        su1["Create account"]
        su2["Complete company profile"]
        su3["Upload required documents"]
        su4["Correct and resubmit if returned"]
        su5["Join eligible opportunity"]
        su6["Submit sealed bid"]
        su7["Keep documents current"]
    end

    subgraph SYS["System"]
        direction TB
        sy1["Validate file type, size, signature"]
        sy2["Malware scan and quarantine"]
        sy3["Track expiry dates"]
        sy4["Enforce eligibility gate"]
        sy5["Enforce submission deadline"]
        sy6["Seal and encrypt submission"]
        sy7["Issue receipt with hash"]
    end

    subgraph SEC["BAC Secretariat"]
        direction TB
        se1["Review submitted documents"]
        se2["Approve, return, or reject account"]
        se3["Maintain suspension / blacklist status"]
        se4["Post opportunities"]
    end

    se4 --> pu1 --> pu2 --> su1 --> su2 --> su3 --> sy1 --> sy2 --> se1 --> se2
    se2 -->|returned| su4
    su4 --> se1
    se2 -->|approved| su5 --> sy4 --> su6 --> sy5 --> sy6 --> sy7
    sy3 -.-> su7
    su7 --> su3
    se3 -.-> sy4
```

## Separation from internal staff

Suppliers and internal staff are on completely separate login boundaries. This is not a permission setting — it is a structural separation.

```mermaid
flowchart TD
    subgraph EXT["Supplier boundary"]
        S1["Supplier logs in"]
        S2["Can reach: own profile, own documents,<br/>own participations, own submissions"]
        S1 --> S2
    end

    subgraph INT["Internal boundary"]
        I1["Staff logs in"]
        I2["Can reach: planning, budget, procurement,<br/>evaluation, reports, administration"]
        I1 --> I2
    end

    S2 -.->|"BLOCKED"| I2
    I2 -.->|"BLOCKED"| S2
    S2 -.->|"BLOCKED"| OTHER["Another supplier's submission"]

    style OTHER fill:#ffe6e6
```

A supplier session can never resolve an internal screen or API. An internal user is never redirected into the supplier login. One supplier can never see another supplier's bid packet — before or after opening. Only the published Bid Abstract is shared.

## Open questions affecting this phase

1. **The exact document checklist** — which documents are required, their validity periods, and which are mandatory versus conditional. `docs/03` explicitly says this must be confirmed before production configuration.
2. **What happens when a document expires mid-procurement** — block, warn, or return.
3. **Beneficial ownership requirements** — what must be collected and how it is protected.
4. **Blacklist and suspension process** — who applies it, on what basis, and how it is lifted.
5. **Supplier registration fields** — the exact form.
6. **Whether the public portal is enabled at launch.** `docs/04` and `docs/06` both say the public transparency surface is off by default until approved.
7. **Approved notification channels** for suppliers — email only, or SMS as well.
