import { addRecord, newId, nowIso } from "@/mock/actions";
import type { ReportDefinition } from "@/mock/modules/reports/definitions";
import type { ReportFilters, ReportOutput, ReportRun } from "@/mock/modules/reports/types";
import { OUTPUT_LABELS } from "@/mock/modules/reports/workflows";
import { actorOf, type SessionUser } from "@/mock/session";
import { filterSummary, scopeLabel } from "./scope";

/** Next RUN-2026-nnnn number after the highest one recorded. Call from event handlers. */
export function nextRunNumber(existing: ReportRun[]): string {
  const highest = existing.reduce((max, run) => Math.max(max, Number(run.number.slice(-4)) || 0), 0);

  return `RUN-2026-${String(highest + 1).padStart(4, "0")}`;
}

/**
 * Records a report run (FR-RPT-005). Every on-screen run and every export is
 * logged with the user, scope, filters and row count, and audited.
 * Event handlers only — reads the real clock.
 */
export function recordReportRun(input: {
  user: SessionUser;
  definition: ReportDefinition;
  filters: ReportFilters;
  output: ReportOutput;
  rowCount: number;
  existing: ReportRun[];
  number?: string;
  fileName?: string;
}): ReportRun {
  const { user, definition, filters, output, rowCount } = input;
  const at = nowIso();
  const number = input.number ?? nextRunNumber(input.existing);
  const summary = filterSummary(filters, definition);
  const action = output === "screen" ? "Ran the report on screen" : `Exported the report — ${OUTPUT_LABELS[output]}`;
  const actor = actorOf(user);

  const run: ReportRun = {
    id: newId("run"),
    number,
    status: output !== "screen" ? "exported" : rowCount === 0 ? "no_results" : "completed",
    reportSlug: definition.slug,
    reportTitle: definition.title,
    category: definition.category,
    output,
    runById: user.id,
    runByName: user.name,
    runByRole: user.primaryRole.name,
    officeId: user.officeId,
    scopeLabel: scopeLabel(user),
    filters,
    filterSummary: summary,
    rowCount,
    fileName: input.fileName,
    runAt: at,
    history: [
      {
        id: newId("his"),
        at,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.primaryRole.name,
        action,
        actionCode: output === "screen" ? "run" : "export",
        note: `${rowCount} row${rowCount === 1 ? "" : "s"} · ${summary}`,
      },
    ],
    createdAt: at,
    updatedAt: at,
  };

  addRecord(
    "reportRuns",
    run as unknown as Parameters<typeof addRecord>[1],
    actor,
    `${output === "screen" ? "Ran" : "Exported"} ${definition.title}${output === "screen" ? "" : ` as ${OUTPUT_LABELS[output]}`} — ${rowCount} row${rowCount === 1 ? "" : "s"} (${number})`,
  );

  return run;
}
