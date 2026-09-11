import { routes } from "@/config/routes";
import { defineSource, type MockModule } from "@/mock/module-types";
import { REPORT_AUDIT, REPORT_NOTIFICATIONS, REPORT_RUNS } from "./data";
import type { ReportRun } from "./types";
import { OUTPUT_LABELS, reportRunWorkflow } from "./workflows";

/**
 * Reports & Dashboards (Phase 5): the report registry, the append-only
 * report-run log and module notifications. Reports read the other modules'
 * data and never write to procurement records.
 */
export const reportsModule: MockModule = {
  id: "reports",
  label: "Reports",
  seed: {
    collections: { reportRuns: REPORT_RUNS },
    notifications: REPORT_NOTIFICATIONS,
    audit: REPORT_AUDIT,
  },
  sources: [
    defineSource<ReportRun>({
      collection: "reportRuns",
      entityLabel: "Report run",
      moduleLabel: "Reports",
      viewPermission: "report.run_history.view",
      workflow: reportRunWorkflow,
      title: (run) => `${run.reportTitle} — ${OUTPUT_LABELS[run.output]}`,
      reference: (run) => run.number,
      href: (run) => `${routes.reportHistory}?run=${run.id}`,
      searchText: (run) => `${run.runByName} ${run.runByRole} ${run.filterSummary} ${run.fileName ?? ""} ${run.purpose ?? ""}`,
    }),
  ],
};
