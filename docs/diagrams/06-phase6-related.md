# Phase 6 — Related and Supporting Modules

These support the main lifecycle. Some are needed earlier than Phase 6 — see the note at the end.

## BAC Administration

Provides the committee, membership, and assignment information that procurement and bidding rely on.

```mermaid
flowchart TD
    A["BAC committee configured<br/>with effective dates"] --> B["Members and assignments maintained<br/>with validity periods"]
    B --> C["TWG / evaluators assigned<br/>to a specific procurement"]
    C --> D["BAC activity recorded:<br/>meeting type · attendees · agenda · minutes"]
    D --> E["Resolution drafted, reviewed, approved<br/>linked to the decision and supporting documents"]

    C -.->|"supplies evaluator assignments"| BID["Bidding and Evaluation"]
    B -.->|"supplies quorum and authority information"| OPEN["Bid Opening"]
    E -.->|"supplies award recommendation"| AWARD["Award"]

    style OPEN fill:#ffe6e6
```

Authority comes from configured assignments, not from someone's job title in code.

## MYCA — Multi-Year Contract Authority

```mermaid
flowchart TD
    A["Project flagged as needing MYCA<br/>during Phase 1 proposal"] --> B["MYCA request created<br/>with required information"]
    B --> C["Authorised reviewer endorses,<br/>returns, or rejects"]
    C --> D["MYCA issuance recorded:<br/>authority reference · validity window<br/>· covered projects · evidence document"]
    D --> NOTE["Recorded from official evidence.<br/>The system does not claim it issued<br/>the authority itself"]
    D --> E{"MYCA gate at Phase 3"}
    E -->|"Required and valid"| PASS["Procurement may proceed"]
    E -->|"Required, missing or expired"| BLOCK["Blocked per configured rule"]
    E -->|"Not required"| PASS

    style BLOCK fill:#ffe6e6
    style NOTE fill:#fff4e6
```

## Contract implementation and post-award

Continues after the Notice to Proceed.

```mermaid
flowchart TD
    NTP["Notice to Proceed issued<br/>— starts the implementation clock"] --> MS["Milestones tracked:<br/>due dates · deliverables · responsible parties"]
    MS --> DEL["Delivery recorded"]
    DEL --> INSP["Inspection recorded:<br/>result · deficiencies · supporting documents"]
    INSP --> ACC{"Acceptance decision<br/>by authorised person"}
    ACC -->|"Deficiencies"| DEL
    ACC -->|Accepted| PAY["Payment status tracked"]
    PAY --> PAYNOTE["Status reflects recorded evidence only.<br/>NOT a claim that a bank disbursed funds<br/>unless a verified integration exists"]
    PAYNOTE --> CLOSE["Contract close-out<br/>with required completion evidence"]
    CLOSE --> RATE["Supplier performance recorded<br/>per a configured rating method"]

    VAR["Variation order"] -.->|"authorised trigger only;<br/>creates a new version,<br/>previous version preserved"| MS

    style PAYNOTE fill:#fff4e6
```

## Optional modules — only if BRHMC approves them

```mermaid
flowchart LR
    A["Public Transparency Portal"] --> A1["Off by default.<br/>Publishes only explicitly<br/>publishable data"]
    B["Framework Agreements"] --> B1["Only where applicable<br/>and approved as in scope"]

    style A1 fill:#fff4e6
    style B1 fill:#fff4e6
```

`docs/04` and `docs/06` both state the public surface is disabled by default. Neither of these is committed scope until approved in writing.

## Important: some of this is needed before Phase 6

Phase 3 cannot be completed without five capabilities that formally belong to later phases:

```mermaid
flowchart TD
    P3["Phase 3 — Procurement Activity"] --> N1["Supplier registration"]
    P3 --> N2["Supplier document validation with expiry"]
    P3 --> N3["Supplier eligibility status"]
    P3 --> N4["MYCA records"]
    P3 --> N5["BAC committee and TWG assignments"]

    N1 --> WHY1["needed for sealed bid submission"]
    N2 --> WHY2["needed for the eligibility gate"]
    N3 --> WHY3["needed for the eligibility gate"]
    N4 --> WHY4["needed for the MYCA gate"]
    N5 --> WHY5["needed for evaluator assignment and opening quorum"]

    style P3 fill:#ffe6e6
```

These five are pulled forward into a small slice between Phase 2 and Phase 3. See `PLAN.md` section 3 and `TASKS.md` Stage 3.5.

## Open questions affecting this phase

1. **How much post-award depth is required for version 1** — milestones only, or through close-out and performance rating.
2. **MYCA applicability rules** — when it is required, what data is needed, what counts as evidence.
3. **BAC committee structure** and how quorum is determined.
4. **Inspection and acceptance process** — who performs it and what evidence is required.
5. **Whether payment tracking connects to a finance system** or stays manual status entry.
6. **Supplier rating method** — criteria and who assigns it.
7. **Whether the transparency portal and framework agreements are in scope at all.**
