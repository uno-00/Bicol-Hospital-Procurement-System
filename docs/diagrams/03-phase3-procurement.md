# Phase 3 — Procurement Activity

Purchase Request through Notice to Proceed. This is the largest and highest-risk phase.

## Part A — Purchase Request to procurement mode

```mermaid
flowchart TD
    START(["Division needs to procure"]) --> SELECT["End User opens PR creation<br/>and selects an approved PPMP item"]
    SELECT --> FREETEXT{"Trying to create a PR<br/>without an approved PPMP item?"}
    FREETEXT -->|Yes| BLOCK1["Blocked. A PR cannot be free-standing"]
    FREETEXT -->|No| INHERIT["System carries forward planning information<br/>from the PPMP item — inherited fields are not editable"]

    INHERIT --> LINEAGE["Validate the full chain:<br/>PPMP item → proposal → division → allocation → fund"]
    LINEAGE --> LINEOK{"All upstream links exist<br/>and are accessible?"}
    LINEOK -->|No| BLOCK2["Blocked, missing link identified"]
    LINEOK -->|Yes| APPCHECK{"Item included in<br/>the approved APP?"}
    APPCHECK -->|No| BLOCK3["Blocked"]
    APPCHECK -->|Yes| ALLOCCHECK{"Within remaining<br/>allocation?"}
    ALLOCCHECK -->|No| BLOCK4["Blocked, or approved exception path"]
    ALLOCCHECK -->|Yes| MYCAGATE{"MYCA required<br/>for this project?"}

    MYCAGATE -->|"Yes, and valid MYCA on record"| PRDRAFT
    MYCAGATE -->|"Yes, missing or invalid"| BLOCK5["MYCA gate blocks submission"]
    MYCAGATE -->|No| PRDRAFT

    PRDRAFT["PR draft with line items"] --> PRSUBMIT["PR submitted"]
    PRSUBMIT --> PRREVIEW["Authorised reviewers review PR"]
    PRREVIEW --> PRDEC{"Decision"}
    PRDEC -->|Return| PRRET["Returned with reason"]
    PRRET --> PRDRAFT
    PRDEC -->|Reject| PRREJ["Rejected with reason"]
    PRDEC -->|Approve| PRAPP["PR approved"]

    PRAPP --> MS["Market Study recorded"]
    PRAPP --> TOR["TOR / specifications created or attached"]
    MS --> CAFPREP
    TOR --> CAFPREP

    CAFPREP["Budget Officer reviews funding information"]
    CAFPREP --> CAFISSUE["CAF issued:<br/>official number · certified amount · printable output"]
    CAFISSUE --> CAFLOCK["CAF amount locked.<br/>Cannot be altered after issuance"]
    CAFLOCK --> CAFGATE{"Valid CAF present?"}
    CAFGATE -->|No| BLOCK6["Procurement cannot start"]
    CAFGATE -->|Yes| MODEREC["System evaluates configured rules<br/>and presents a mode RECOMMENDATION"]

    MODEREC --> MODEHUMAN["Authorised decision maker selects and approves<br/>the procurement mode, with justification"]
    MODEHUMAN --> MODENOTE["The recommendation is never treated<br/>as the decision. A human decides"]
    MODENOTE --> PA["Procurement Activity record opened"]
    PA --> CAL["Calendar of Activities created.<br/>Every date from here is recorded there"]
    CAL --> PARTB(["Continue to Part B — Bidding"])

    style BLOCK1 fill:#ffe6e6
    style BLOCK2 fill:#ffe6e6
    style BLOCK3 fill:#ffe6e6
    style BLOCK4 fill:#ffe6e6
    style BLOCK5 fill:#ffe6e6
    style BLOCK6 fill:#ffe6e6
    style CAFLOCK fill:#e6f3ff
    style MODENOTE fill:#fff4e6
```

## Part B — Bidding through Notice to Proceed

```mermaid
flowchart TD
    START(["Procurement Activity open, mode approved"]) --> POST["BAC Secretariat posts the opportunity<br/>content · documents · dates · channels"]
    POST --> PUBLIC["Opportunity becomes visible on the public portal"]
    POST --> PREBID["Pre-bid activity recorded<br/>attendees · minutes · supporting media"]

    PREBID --> CLARIFY["Clarifications and answers recorded<br/>with responsible officer and timestamps"]
    CLARIFY --> BULLETIN{"Bid bulletin issued?"}
    BULLETIN -->|Yes| MATERIAL{"Is the amendment material?"}
    MATERIAL -->|Yes| EXTEND["Deadline extended.<br/>Reason, new deadline, and calendar impact recorded"]
    MATERIAL -->|No| NOEXTEND["Bulletin recorded, deadline unchanged"]
    EXTEND --> INTAKE
    NOEXTEND --> INTAKE
    BULLETIN -->|No| INTAKE

    INTAKE["Sealed bid intake open"]
    INTAKE --> SUPPLIER["Eligible supplier submits sealed bid<br/>see Phase 4"]
    SUPPLIER --> SEALED["Bid stored sealed:<br/>amount is genuinely absent from the database<br/>bid files encrypted in a separate protected location"]

    SEALED --> LATE{"Submitted after<br/>the deadline?"}
    LATE -->|Yes| REJECTLATE["Rejected. Submission timestamp preserved"]
    LATE -->|No| ACCEPTED["Submission accepted, receipt issued with hash"]

    ACCEPTED --> CLOSE["Deadline reached — intake closed<br/>timestamp preserved, submissions now immutable"]
    CLOSE --> OPENPREP["Opening prepared:<br/>time · authorising officers · quorum · observers"]
    OPENPREP --> QUORUM{"Required authorisation<br/>and quorum satisfied?"}
    QUORUM -->|No| REJECTOPEN["Opening refused"]
    QUORUM -->|Yes| OPENING["Bid Opening recorded as an official event<br/>authorisers · observers · evidence reference"]

    OPENING --> REVEAL["Only now do bid contents become readable,<br/>and only to actors authorised for this stage"]
    REVEAL --> COMPLETE["Completeness check recorded.<br/>Original supplier files are never altered"]
    COMPLETE --> ELIG["Eligibility confirmed by an authorised person<br/>not by the system alone"]
    ELIG --> TECH["Technical evaluation"]
    TECH --> FIN["Financial evaluation"]
    FIN --> ABSTRACT["Bid Abstract produced"]
    ABSTRACT --> RANKING["Ranking recorded per the configured method"]

    RANKING --> POSTQ["Post-Qualification of the ranked bidder"]
    POSTQ --> PQRESULT{"Result"}
    PQRESULT -->|Fail| NEXTRANK["Move to next-ranked bidder.<br/>Never jumps straight to award"]
    NEXTRANK --> POSTQ
    PQRESULT -->|"No bidders remain"| FAILED["Failed procurement — follow applicable next procedure.<br/>All prior proceedings preserved"]
    PQRESULT -->|Pass| PROTEST{"Unresolved protest<br/>or motion for reconsideration?"}

    PROTEST -->|Yes| SUSPEND["Downstream steps suspended<br/>until resolved. Enforced as a rule, not a banner"]
    SUSPEND --> PROTEST
    PROTEST -->|No| BO["Conflict-of-interest and beneficial-ownership check recorded"]
    BO --> RESOLUTION["BAC resolution recommending award"]
    RESOLUTION --> FUNDGATE{"Funding and applicable<br/>award gates satisfied?"}
    FUNDGATE -->|No| HOLD["Award held"]
    FUNDGATE -->|Yes| AWARD["HoPE or authorised approver approves award"]

    AWARD --> NOA["Notice of Award issued"]
    NOA --> PERFSEC["Performance security recorded"]
    PERFSEC --> CONTRACT["Contract prepared"]
    CONTRACT --> LADDER["Signature ladder completed<br/>in the configured sequence"]
    LADDER --> SIGNED{"Required signatures<br/>complete?"}
    SIGNED -->|No| BLOCKNTP["NTP cannot be issued"]
    SIGNED -->|Yes| NTP["Notice to Proceed issued.<br/>This starts the implementation clock"]
    NTP --> END(["Phase 3 complete — continue to implementation"])

    style SEALED fill:#ffe6e6
    style REJECTLATE fill:#ffe6e6
    style REJECTOPEN fill:#ffe6e6
    style OPENING fill:#ffe6e6
    style SUSPEND fill:#ffe6e6
    style BLOCKNTP fill:#ffe6e6
    style AWARD fill:#e6f3ff
    style NTP fill:#e6f3ff
    style FAILED fill:#fff4e6
```

## Swimlane

```mermaid
flowchart LR
    subgraph EU["End User / Division"]
        direction TB
        eu1["Select approved PPMP item"]
        eu2["Create PR"]
        eu3["Provide TOR / specifications"]
        eu4["Correct if returned"]
    end

    subgraph BOF["Budget Officer"]
        direction TB
        bo1["Review funding information"]
        bo2["Issue numbered CAF"]
        bo3["Print CAF"]
    end

    subgraph SEC["BAC Secretariat"]
        direction TB
        se1["Review PR"]
        se2["Record Market Study"]
        se3["Open procurement record"]
        se4["Create Calendar of Activities"]
        se5["Post opportunity"]
        se6["Issue bid bulletins"]
        se7["Record clarifications"]
        se8["Prepare opening"]
        se9["Record proceedings"]
    end

    subgraph BACC["BAC / Chair"]
        direction TB
        ba1["Approve procurement mode"]
        ba2["Conduct bid opening"]
        ba3["Review evaluation output"]
        ba4["Issue resolution recommending award"]
    end

    subgraph TWG["BAC TWG / Evaluators"]
        direction TB
        tw1["Completeness check"]
        tw2["Technical evaluation"]
        tw3["Financial evaluation"]
        tw4["Post-qualification"]
    end

    subgraph SUP["Supplier"]
        direction TB
        su1["View opportunity"]
        su2["Submit sealed bid"]
        su3["Respond in post-qualification"]
    end

    subgraph OBS["Observers"]
        direction TB
        ob1["Sign in at opening"]
    end

    subgraph HP["HoPE"]
        direction TB
        hp1["Approve award"]
        hp2["Issue Notice of Award"]
        hp3["Issue Notice to Proceed"]
    end

    subgraph LEG["Legal"]
        direction TB
        lg1["Contract review"]
        lg2["Protest support"]
    end

    eu1 --> eu2 --> se1
    se1 -->|returned| eu4
    eu4 --> se1
    se1 -->|approved| se2 --> eu3 --> bo1 --> bo2 --> bo3 --> ba1 --> se3 --> se4 --> se5
    se5 --> su1 --> su2
    se5 --> se6 --> se7
    su2 --> se8 --> ba2
    ob1 --> ba2
    ba2 --> tw1 --> tw2 --> tw3 --> ba3 --> tw4
    tw4 --> su3
    su3 --> ba4 --> lg1 --> hp1 --> hp2 --> hp3
    lg2 -.-> ba4
    se9 -.-> ba2
```

## How sealed bids are actually protected

This is the highest-risk control in the system, so it is worth being precise. "Sealed" does not mean hidden on screen — it means the information does not exist in readable form anywhere in the system until the authorised opening.

```mermaid
flowchart TD
    A["Supplier submits bid"] --> B["Bid amount is encrypted"]
    B --> C["Plain amount column stays genuinely empty (NULL)"]
    B --> D["Bid documents go to a separate protected location,<br/>not the ordinary document store"]
    C --> E["Ordinary screens and reports have no code path<br/>that can reach the plain amount"]
    D --> E
    E --> F{"Authorised opening event<br/>with required authorisation and quorum"}
    F -->|Not satisfied| G["Nothing is revealed.<br/>This includes system administrators"]
    F -->|Satisfied| H["Opening recorded: time, authorisers,<br/>observers, evidence reference"]
    H --> I["Amount decrypted and written<br/>as part of the opening transaction"]
    I --> J["Bid data visible only to actors<br/>authorised for this stage"]
    J --> K["Other suppliers' packets remain invisible.<br/>Only the published Bid Abstract is shared"]

    style G fill:#ffe6e6
    style C fill:#ffe6e6
    style H fill:#e6f3ff
```

Three consequences worth understanding:

- A system administrator cannot read a sealed bid. Administering the platform and having procurement authority are separate things.
- If the opening record needs correcting, it is superseded with a reason — the original is never overwritten.
- A supplier's submitted file is never edited or deleted by evaluators. If there is a problem with a file, the handling is recorded separately.

## Open questions affecting this phase

1. **"EPA"** — referenced in `docs/08` as a gate before Notice of Award, but never defined anywhere.
2. **Who holds the key that unlocks sealed bids** — a server-held key, or split among BAC members so no single person can decrypt. This is a security and operational trade-off, not a technical default.
3. **Quorum size** for bid opening, and whether video recording is a blocking requirement or recorded evidence.
4. **CAF format** — the official BRHMC layout and numbering scheme.
5. **Procurement mode conditions** — the actual thresholds and conditions per mode, with legal source.
6. **Evaluation method variants** and their criteria.
7. **Protest and motion-for-reconsideration process** — what suspends, for how long, who resolves.
8. **Failed-bidding path** — the exact next procedure.
9. **Signature ladder sequence** and whether electronic signatures are accepted.
10. **Whether bidding happens entirely in BPMS**, or whether PhilGEPS remains the system of record for specific steps.
