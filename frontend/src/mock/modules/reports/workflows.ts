import { defineWorkflow } from "@/mock/workflow";
import type { ReportOutput, ReportRun } from "./types";

/**
 * Report runs are audit evidence (FR-RPT-005, FR-RPT-010): the log is
 * append-only, so a run is created in its final outcome state and has no
 * transitions. The definition exists so statuses read consistently in search,
 * the run history and Admin → Workflows.
 */
export const reportRunWorkflow = defineWorkflow<ReportRun>({
  id: "reports.run",
  name: "Report run log (append-only)",
  entityLabel: "Report run",
  collection: "reportRuns",
  states: {
    completed: {
      label: "Viewed on screen",
      tone: "neutral",
      description: "The report was generated on screen for the user's scope. Nothing left the system.",
      terminal: true,
    },
    exported: {
      label: "Exported",
      tone: "neutral",
      description: "The report was generated and exported to a file (CSV) or printed to PDF. The export itself is recorded.",
      terminal: true,
    },
    no_results: {
      label: "No matching records",
      tone: "neutral",
      description: "The report ran, but no records within the user's scope matched the filters.",
      terminal: true,
    },
  },
  actions: [],
});

export const OUTPUT_LABELS: Record<ReportOutput, string> = {
  screen: "On screen",
  csv: "CSV file",
  xlsx: "Excel file",
  pdf: "PDF (print)",
};
