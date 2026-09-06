# Platform Mechanics

How the foundation actually works. This is the machinery every phase sits on, built once in P0 and reused everywhere.

## What happens when someone clicks an action button

```mermaid
flowchart TD
    A["User clicks 'Approve' in the browser"] --> B["Request reaches the server"]
    B --> C{"1. Who is this?<br/>Authentication"}
    C -->|"Not logged in"| X1["Refused"]
    C -->|"Internal staff or supplier"| D{"2. Is this action permitted?<br/>Permission check"}
    D -->|"No permission"| X2["Refused — 403"]
    D -->|"Has permission"| E{"3. Is this record in the<br/>user's office scope?"}
    E -->|"Out of scope"| X3["Refused — and the record's<br/>existence is not revealed"]
    E -->|"In scope"| F{"4. Is this module enabled,<br/>and is the move legal from<br/>the current status?"}
    F -->|"No"| X4["Refused"]
    F -->|"Yes"| G["Open database transaction"]

    G --> H["Lock the record"]
    H --> I{"Evaluate all gates<br/>for this move"}
    I -->|"A gate blocks"| X5["Refused with the reason.<br/>Nothing is partially saved"]
    I -->|"Needs override"| J{"Valid authorised<br/>override present?"}
    J -->|No| X5
    J -->|Yes| K
    I -->|"All pass or warn"| K["Apply the change.<br/>The record enforces its own rules"]

    K --> L["Save the new status<br/>and the transition history"]
    L --> M["Write the audit entry<br/>in the SAME transaction"]
    M --> N["Commit"]
    N --> O["Only now: send notifications,<br/>queue background work"]
    O --> P["Return the new state<br/>and the newly available actions"]

    style X1 fill:#ffe6e6
    style X2 fill:#ffe6e6
    style X3 fill:#ffe6e6
    style X4 fill:#ffe6e6
    style X5 fill:#ffe6e6
    style M fill:#e6f3ff
```

Two details that matter more than they look:

**The audit entry is written inside the same transaction as the change.** So an approval that was not recorded did not happen. There is no window where the record moved but the trail is missing.

**Notifications are sent only after the commit succeeds.** Otherwise a change that got rolled back would still have emailed the Division Head that it was approved.

## How the browser knows which buttons to show

The frontend does not work out who is allowed to do what. The server tells it.

```mermaid
flowchart LR
    A["Browser asks for a record"] --> B["Server checks permissions,<br/>scope, status, and gates"]
    B --> C["Server returns the record<br/>PLUS the list of actions<br/>this user may take right now<br/>PLUS why other actions are blocked"]
    C --> D["Browser renders buttons<br/>from that list"]
    D --> E["Browser never calculates<br/>eligibility itself"]

    style E fill:#e6f3ff
```

This is what stops procurement rules from being duplicated in two places and drifting apart. Add a gate on the server, and every screen reflects it immediately. It also means hiding a button is never the security control — the server refuses the action regardless.

## Where the legal numbers live

```mermaid
flowchart TD
    subgraph CODE["In code — changes with a release"]
        C1["The list of statuses"]
        C2["Which moves are allowed"]
        C3["Which permission each move needs"]
        C4["Which gates apply to each move"]
    end

    subgraph CONFIG["Configuration — changes without a release"]
        F1["Thresholds and amounts"]
        F2["Day counts and deadlines"]
        F3["Required-document checklists"]
        F4["Approval and delegation chains"]
        F5["Procurement mode conditions"]
        F6["Working days and holidays"]
        F7["Numbering formats"]
    end

    CONFIG --> EFF["Every configuration entry carries:<br/>legal source · section reference<br/>· effective from · effective to"]
    EFF --> HIST["A record created last year still resolves<br/>against the rule that applied last year.<br/>Changing a rule does not rewrite history"]

    CODE --> ENGINE["Workflow and gate engine"]
    CONFIG --> ENGINE

    style HIST fill:#e6f3ff
```

The dividing line: **code owns the shape of the process, configuration owns the numbers.** A new status means new screens, new permissions, and new tests, so it belongs in code. A changed threshold does not, so it belongs in configuration.

## How the audit trail is protected

Three independent layers, because any single one can be misconfigured.

```mermaid
flowchart TD
    A["Audit entry created"] --> B["Layer 1: the application has<br/>no code path that edits or deletes<br/>an audit entry"]
    B --> C["Layer 2: the database account used<br/>for audit tables can only INSERT and SELECT.<br/>It has no UPDATE or DELETE permission"]
    C --> D["Layer 3: database triggers reject<br/>any update or delete attempt outright"]
    D --> E["Plus: each entry carries a fingerprint<br/>of itself and of the previous entry"]
    E --> F["Deleting, inserting, or altering an entry<br/>breaks the chain and is detectable"]
    F --> G["Periodic checkpoints make<br/>verifying long chains practical"]

    style B fill:#e6f3ff
    style C fill:#e6f3ff
    style D fill:#e6f3ff
```

The fingerprint chain is tamper *detection*. The restricted database account and the triggers are tamper *prevention*. Both are needed — detection alone tells you something was destroyed after the fact.

## How documents are stored

```mermaid
flowchart TD
    A["User uploads a file"] --> B{"Validation:<br/>type · size · file signature · filename safety"}
    B -->|Fails| X["Rejected. No document record<br/>pointing to a bad file"]
    B -->|Passes| C["Stored in private file storage<br/>with an unguessable key"]
    C --> D["Malware scan"]
    D -->|Infected| Q["Quarantined and retained.<br/>Not deleted, not released to workflow"]
    D -->|Clean| E["Version record created:<br/>version number · fingerprint · uploader<br/>· timestamp · classification"]
    E --> F{"Later correction needed?"}
    F -->|"Version not yet approved"| G["New version replaces the draft"]
    F -->|"Version approved"| H["A NEW version is created.<br/>The approved one is marked superseded<br/>with a reason. It is never overwritten"]

    E --> I["Download requires an authorisation check<br/>every time. The storage path is never public"]
    I --> J["Sensitive access is logged"]

    K["Bid documents"] -.->|"separate protected location,<br/>separate credentials, never in<br/>ordinary document lists"| L["Sealed bid vault"]

    style X fill:#ffe6e6
    style Q fill:#ffe6e6
    style H fill:#e6f3ff
    style L fill:#ffe6e6
```

## Module boundaries

```mermaid
flowchart TD
    subgraph FOUND["Foundation — built in P0, used by everything"]
        F1["Identity: users, permissions, offices"]
        F2["Workflow: transitions and gates"]
        F3["Policy: legal configuration, numbering, calendars"]
        F4["Documents"]
        F5["Audit"]
        F6["Notifications"]
    end

    subgraph BUS["Business areas — one folder each"]
        B1["Planning"]
        B2["Procurement Planning — PPMP and APP"]
        B3["Budget"]
        B4["Procurement Activity"]
        B5["Bidding and Evaluation"]
        B6["Supplier"]
        B7["BAC and MYCA"]
        B8["Contract"]
        B9["Reporting"]
    end

    FOUND --> BUS
    B1 -->|"approved planning facts"| B2
    B2 -->|"approved plan"| B3
    B3 -->|"funded plan and CAF"| B4
    B4 -->|"procurement activity"| B5
    B6 -->|"eligible supplier"| B5
    B7 -->|"assignments and MYCA status"| B5
    B5 -->|"award"| B8
    BUS -.->|"read only"| B9
```

Rules enforced automatically in the build:

- A business area never reaches into another area's internals. Information crosses through defined openings only.
- Downstream areas depend on upstream facts. They never change upstream records directly.
- Reporting reads from everything and writes to nothing.

If code violates these, the build fails. This is what stops the system from turning into one tangled mass as it grows.
