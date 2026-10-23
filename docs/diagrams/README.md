# BPMS Diagrams

These are the flowcharts and swimlanes for the procurement lifecycle. They are written in Mermaid, which renders as a picture automatically in VS Code, Cursor, and GitHub — no separate tool needed.

**If the diagrams show as code instead of pictures:** open the markdown preview (`Ctrl+Shift+V` in Cursor/VS Code). In GitHub they render on their own.

## Contents

| File | What it shows |
|---|---|
| `00-lifecycle-overview.md` | The whole chain, Budget Call through Reports, on one page |
| `01-phase1-planning.md` | Planning and Indicative APP — flowchart + swimlane |
| `02-phase2-budget.md` | Budget allocation and Final APP — flowchart + swimlane |
| `03-phase3-procurement.md` | Procurement activity, PR through NTP — flowchart + swimlane |
| `04-phase4-supplier.md` | Supplier portal and bid participation — flowchart + swimlane |
| `05-phase5-reports.md` | Reporting and compliance |
| `06-phase6-related.md` | BAC, MYCA, contract implementation and supporting modules |
| `07-procurement-state-machine.md` | The exact statuses a procurement passes through, including failure paths |
| `08-platform-mechanics.md` | How a workflow transition, gate check, and audit entry actually work |

## Reading the diagrams

- **Diamond shapes** are decisions or gates. A gate can block, warn, or allow.
- **Dashed arrows** are notifications or information passing between areas, not the record moving.
- **Red-tinted boxes** are the highest-risk controls — sealed bids, CAF lock, award, NTP.
- **Swimlanes** group each step under the person or office responsible for it.

## Important

These diagrams show the process structure described in `docs/01` through `docs/08`. They deliberately contain **no statutory day counts, thresholds, or peso amounts**, because those are unvalidated and must come from BRHMC. Where a deadline exists, the diagram says "configured deadline" rather than inventing a number.

See `docs/brhmc/QUESTIONS-FOR-BRHMC.md` for what still needs answering.
