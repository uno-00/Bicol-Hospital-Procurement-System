# Phase 5 — Reports and Compliance

Reporting is not a procurement stage. It reads authoritative data from the operational areas and presents it. It never changes a procurement record.

## How reporting works

```mermaid
flowchart TD
    subgraph SOURCES["Operational areas — the authoritative data"]
        S1["Planning"]
        S2["Budget"]
        S3["Procurement Activity"]
        S4["Bidding and Evaluation"]
        S5["Supplier"]
        S6["Contract"]
        S7["Workflow and Gates"]
        S8["Audit"]
    end

    REGISTRY["Report registry:<br/>each report is a named, registered definition —<br/>not an arbitrary query typed by the user"]
    S1 --> REGISTRY
    S2 --> REGISTRY
    S3 --> REGISTRY
    S4 --> REGISTRY
    S5 --> REGISTRY
    S6 --> REGISTRY
    S7 --> REGISTRY
    S8 --> REGISTRY

    REGISTRY --> FILTERS["User applies allowed filters:<br/>fiscal year · office · mode · state · dates"]
    FILTERS --> SCOPE{"Scope check:<br/>which records is this user<br/>allowed to see?"}
    SCOPE --> RESULT["Result set contains only authorised records"]
    RESULT --> RUNLOG["Report run recorded:<br/>who ran it, when, row count"]
    RUNLOG --> OUTPUT["View on screen, or export to PDF / CSV / XLSX"]
    OUTPUT --> READONLY["Reporting never writes to procurement records"]

    style SCOPE fill:#e6f3ff
    style READONLY fill:#e6f3ff
```

Two rules that matter:

**Scope is enforced on the server.** A division user running the same report as the HoPE gets a smaller result set, because the filter is applied in the query — not by hiding rows in the browser.

**Running a report is itself recorded.** Especially audit exports. Someone pulling the full audit trail for a procurement leaves a trace that they did so.

## The reports

```mermaid
flowchart LR
    subgraph OPS["Operational"]
        O1["Planning and proposal status"]
        O2["PPMP and APP consolidation status"]
        O3["Procurement pipeline:<br/>current stage vs calendar"]
        O4["Calendar and deadline monitoring"]
        O5["Bid participation and evaluation summary"]
        O6["Award and contract status"]
    end

    subgraph FIN["Budget"]
        F1["Allocation and remaining balance"]
        F2["Budget utilisation"]
    end

    subgraph COMP["Compliance"]
        C1["Supplier document validity"]
        C2["PPMP vs APP variance"]
        C3["Red flags: overdue steps,<br/>failed gates, expiring documents,<br/>ownership conflicts"]
    end

    subgraph AUD["Audit"]
        A1["Audit trail export for COA"]
        A2["Change and decision history"]
    end

    subgraph DASH["Dashboards by role"]
        D1["End User"]
        D2["Division Head"]
        D3["Planning"]
        D4["Budget"]
        D5["BAC Secretariat"]
        D6["BAC / Chair"]
        D7["HoPE"]
        D8["Supplier"]
        D9["Audit / Compliance"]
    end
```

## Two things reports will not do

**Budget utilisation will not claim money was disbursed.** It shows what the system has evidence for. Payment *tracking* is not the same as bank disbursement, and the report will say so unless a real finance integration confirms it.

**Red flags will not invent policy.** The exception conditions — what counts as overdue, what counts as a conflict — come from configured rules with a legal or policy source. The system does not decide on its own what a violation is.

## Open questions affecting this phase

1. **The official report layouts** BRHMC actually uses, and which need to match a prescribed format exactly.
2. **Required export formats** per report.
3. **Dashboard content** — which numbers each role actually wants to see.
4. **Red-flag rules** — the specific exception conditions and their thresholds.
5. **Audit retention** — how far back reports must reach.
6. **Whether reporting volume needs separate database infrastructure**, which depends on expected procurement volume.
