# Phase 1 — Planning and Indicative APP

From Budget Call to a locked Indicative APP and the DBM submission package.

## Flowchart

```mermaid
flowchart TD
    START(["Fiscal planning cycle begins"]) --> BC["Planning / Budget Unit opens Budget Call<br/>with dates, instructions, eligibility rules"]
    BC --> BCG{"Budget Call open?"}
    BCG -->|No| BLOCK1["Proposals not accepted"]
    BCG -->|Yes| PROP["End User creates Project Proposal<br/>title · objective · estimated amount · division · target implementation"]

    PROP --> MYCAQ{"Does the project need<br/>Multi-Year Contract Authority?"}
    MYCAQ -->|Yes| MYCAFLAG["Mark proposal as MYCA-required<br/>captured now, gate enforced in Phase 3"]
    MYCAQ -->|No| DOCS
    MYCAFLAG --> DOCS

    DOCS["Attach planning documents"]
    DOCS --> D1["HGDG"]
    DOCS --> D2["Market Scoping"]
    DOCS --> D3["Terms of Reference"]
    DOCS --> D4["Work and Financial Plan"]

    D1 --> COMPLETE
    D2 --> COMPLETE
    D3 --> COMPLETE
    D4 --> COMPLETE

    COMPLETE{"Required information<br/>and documents complete?"}
    COMPLETE -->|No| BLOCK2["Submission blocked<br/>missing items listed"]
    BLOCK2 --> DOCS
    COMPLETE -->|Yes| SUBMIT["Proposal submitted"]

    SUBMIT --> REVIEW["Division Head reviews"]
    REVIEW --> DEC{"Decision"}
    DEC -->|Return| RET["Returned with reason<br/>previous version preserved"]
    RET --> PROP
    DEC -->|Reject| REJ["Rejected with reason<br/>history preserved, no downstream use"]
    DEC -->|Endorse| PLANREV["Planning / Budget Unit reviews"]

    PLANREV --> APPROVED["Proposal approved"]
    APPROVED --> PPMP["Consolidate Indicative PPMP per division<br/>traceability to source proposal preserved"]
    PPMP --> BP202["Consolidate BP202 and WFP"]

    BP202 --> RANK["Ranking portal<br/>eligible projects only"]
    RANK --> RANKREC["Ranking recorded<br/>who ranked, when, resulting order"]
    RANKREC --> HOPE["HoPE reviews ranked list"]
    HOPE --> SELECT["HoPE records selection<br/>selected AND non-selected both preserved"]

    SELECT --> APP["BAC users generate agency-wide Indicative APP<br/>from the selected set only"]
    APP --> APPAPPROVE{"APP approved?"}
    APPAPPROVE -->|No| APP
    APPAPPROVE -->|Yes| LOCK["Indicative APP locked<br/>version immutable; changes require controlled revision"]

    LOCK --> DBM["Prepare DBM submission package<br/>Indicative PPMP · BP202 · WFP"]
    DBM --> DBMNOTE["Recorded as a submission package.<br/>NOT marked 'submitted to DBM'<br/>unless a real integration confirms it"]
    DBMNOTE --> END(["Phase 1 complete"])

    style BLOCK1 fill:#ffe6e6
    style BLOCK2 fill:#ffe6e6
    style REJ fill:#ffe6e6
    style LOCK fill:#e6f3ff
    style DBMNOTE fill:#fff4e6
```

## Swimlane

Who does what, and where the record hands off.

```mermaid
flowchart LR
    subgraph PB["Planning / Budget Unit"]
        direction TB
        pb1["Open Budget Call"]
        pb2["Review endorsed proposal"]
        pb3["Consolidate Indicative PPMP"]
        pb4["Consolidate BP202 and WFP"]
    end

    subgraph EU["End User / Project Proponent"]
        direction TB
        eu1["Create Project Proposal"]
        eu2["Complete HGDG, Market Scoping,<br/>TOR, WFP"]
        eu3["Flag MYCA requirement"]
        eu4["Submit proposal"]
        eu5["Correct and resubmit if returned"]
    end

    subgraph DH["Division Head"]
        direction TB
        dh1["Review and endorse<br/>or return with reason"]
    end

    subgraph RANKU["Authorised Ranking Users"]
        direction TB
        rk1["Rank eligible projects"]
    end

    subgraph HP["HoPE"]
        direction TB
        hp1["Review ranked projects"]
        hp2["Record selection decisions"]
        hp3["Approve Indicative APP"]
    end

    subgraph BAC["BAC Secretariat / BAC"]
        direction TB
        bc1["Generate agency-wide<br/>Indicative APP"]
        bc2["Lock approved APP"]
        bc3["Prepare DBM package"]
    end

    pb1 --> eu1 --> eu2 --> eu3 --> eu4 --> dh1
    dh1 -->|returned| eu5
    eu5 --> dh1
    dh1 -->|endorsed| pb2 --> pb3 --> pb4 --> rk1
    rk1 --> hp1 --> hp2 --> bc1 --> hp3 --> bc2 --> bc3
```

## What the system records at each decision

| Step | Recorded permanently |
|---|---|
| Budget Call opened | Who opened it, dates, configuration used |
| Proposal submitted | Submitting user, timestamp, the version submitted |
| Proposal returned | Reviewer, reason, timestamp, the version being returned |
| Proposal rejected | Decision maker, reason, timestamp |
| Ranking completed | Who ranked, when, the full resulting order |
| HoPE selection | Decision maker, which projects selected, which not, reason |
| APP locked | Approver, timestamp, the exact locked version |

## Open questions affecting this phase

1. **Ranking methodology** — criteria, scoring method, how ties are handled, whether HoPE can override the ranking order. Nothing in `docs/01` through `docs/08` specifies this, and it cannot be invented.
2. **"EPA"** — referenced in `docs/08` as something applied at Indicative APP stage, but never defined in any document.
3. **Which planning documents are mandatory versus optional** at submission.
4. **Official layouts** for PPMP, BP202, and WFP output.
5. **Approval route** — whether Planning/Budget review is required after Division Head endorsement, or whether it varies.
