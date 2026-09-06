# Lifecycle Overview

The complete procurement chain. Each box is a record the system owns; each arrow means the next record cannot exist without the one before it.

```mermaid
flowchart TD
    subgraph P1["PHASE 1 — Planning and Indicative APP"]
        A1["Budget Call opened"]
        A2["Project Proposal"]
        A3["HGDG · Market Scoping · TOR · WFP"]
        A4["Indicative PPMP per division"]
        A5["Consolidated BP202 and WFP"]
        A6["Project Ranking"]
        A7["HoPE Selection"]
        A8["Indicative APP — agency wide, locked"]
        A9["DBM submission package"]
        A1 --> A2 --> A3 --> A4 --> A5 --> A6 --> A7 --> A8 --> A9
    end

    subgraph P2["PHASE 2 — Budget Allocation and Final APP"]
        B1["GAA or fund recorded"]
        B2["Fund distributed to divisions"]
        B3["Allocation confirmed and divisions notified"]
        B4["Final PPMP and WFP per division"]
        B5["Final Consolidated APP — locked"]
        B1 --> B2 --> B3 --> B4 --> B5
    end

    subgraph P3["PHASE 3 — Procurement Activity"]
        C1["Purchase Request from approved PPMP item"]
        C2["Market Study and TOR"]
        C3["CAF issued — numbered, amount locked"]
        C4["Procurement mode decided by authorised person"]
        C5["Calendar of Activities"]
        C6["Opportunity posted · bulletins · clarifications"]
        C7["Sealed bids received"]
        C8["Bid Opening — authorised event"]
        C9["Evaluation and Bid Abstract"]
        C10["Ranking"]
        C11["Post-Qualification"]
        C12["Award and Notice of Award"]
        C13["Contract and signature ladder"]
        C14["Notice to Proceed — starts the clock"]
        C1 --> C2 --> C3 --> C4 --> C5 --> C6 --> C7 --> C8 --> C9 --> C10 --> C11 --> C12 --> C13 --> C14
    end

    subgraph P4["PHASE 4 — Supplier Portal"]
        D1["Public opportunity view — no account needed"]
        D2["Supplier creates account"]
        D3["Supplier uploads valid documents"]
        D4["BAC Secretariat approves account"]
        D5["Supplier participates and submits sealed bid"]
        D1 --> D2 --> D3 --> D4 --> D5
    end

    subgraph P6["PHASE 6 — Post-award and support"]
        F1["Implementation milestones"]
        F2["Delivery · Inspection · Acceptance"]
        F3["Payment status tracking"]
        F4["Close-out and supplier rating"]
        F1 --> F2 --> F3 --> F4
    end

    subgraph P5["PHASE 5 — Reports and Audit"]
        E1["Operational and management reports"]
        E2["Compliance and red flags"]
        E3["Audit trail export for COA"]
    end

    A9 -.->|"appropriation returns as GAA"| B1
    B5 ==>|"approved and funded planning line"| C1
    C6 -.->|"published opportunity"| D1
    D5 ==>|"sealed submission"| C7
    C14 ==> F1
    P1 -.-> P5
    P2 -.-> P5
    P3 -.-> P5
    P4 -.-> P5
    P6 -.-> P5

    style C3 fill:#ffe6e6
    style C7 fill:#ffe6e6
    style C8 fill:#ffe6e6
    style C12 fill:#ffe6e6
    style C14 fill:#ffe6e6
```

## The traceability chain

This is the single most important relationship in the system. Every Purchase Request must be able to prove this whole line backwards:

```mermaid
flowchart LR
    PR["Purchase Request"] --> PPMP["PPMP Item"]
    PPMP --> PROP["Project Proposal"]
    PROP --> DIV["Division"]
    DIV --> ALLOC["Budget Allocation"]
    ALLOC --> FUND["Fund / GAA"]
    PR --> APP["APP inclusion"]
    PR --> PA["Procurement Activity"]
    PA --> BID["Supplier / Bid"]
    BID --> AWD["Award"]
    AWD --> CON["Contract"]
    CON --> NTP["Notice to Proceed"]
```

If any link in that chain is missing, the Purchase Request cannot proceed. This is checked on the server, not in the browser.

## The gates

A gate is a condition checked before a record is allowed to move. Gates can **block**, **warn**, or **allow**. A blocked gate can only be passed by an authorised override, which requires a reason and is permanently recorded.

```mermaid
flowchart TD
    G0["Budget Call open"] --> G1["Required planning data complete"]
    G1 --> G2["PPMP eligibility"]
    G2 --> G3["Ranking eligibility"]
    G3 --> G4["HoPE selection recorded"]
    G4 --> G5["Indicative APP approved"]
    G5 --> G6["Fund availability"]
    G6 --> G7["Final APP approved"]
    G7 --> G8["PR linked to approved PPMP item"]
    G8 --> G9["MYCA valid where applicable"]
    G9 --> G10["CAF issued and valid"]
    G10 --> G11["Procurement mode authorised"]
    G11 --> G12["Calendar and deadlines set"]
    G12 --> G13["Supplier eligibility and documents"]
    G13 --> G14["Bid submission deadline"]
    G14 --> G15["Bid opening authorisation and quorum"]
    G15 --> G16["Evaluation complete"]
    G16 --> G17["Post-qualification passed"]
    G17 --> G18["Award approval"]
    G18 --> G19["Contract signed"]
    G19 --> G20["NTP conditions satisfied"]

    style G9 fill:#ffe6e6
    style G10 fill:#ffe6e6
    style G14 fill:#ffe6e6
    style G15 fill:#ffe6e6
```

Note: the exact conditions inside each gate — how many days, which documents, what amount — are configuration supplied by BRHMC, not values invented by the system.
