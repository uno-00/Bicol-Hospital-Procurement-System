import { appItemNumber, APP_ITEM_IDS } from "./data-plans";
import type { AppItem, FinalApp, FinalPpmp, PpmpItem } from "./types";

/** The approved, not-superseded Final PPMP of a division with the highest version. */
export function currentPpmp(ppmps: FinalPpmp[], divisionId: string, fiscalYear: number): FinalPpmp | undefined {
  return ppmps
    .filter((ppmp) => ppmp.officeId === divisionId && ppmp.fiscalYear === fiscalYear && ppmp.status === "approved" && !ppmp.supersededById)
    .sort((a, b) => b.version - a.version)[0];
}

/** The locked Final APP version of record for the fiscal year. */
export function currentApp(apps: FinalApp[], fiscalYear: number): FinalApp | undefined {
  return apps
    .filter((app) => app.fiscalYear === fiscalYear && app.status === "locked" && !app.supersededById)
    .sort((a, b) => b.version - a.version)[0];
}

/** A Final APP version still moving through draft → approval → lock. */
export function inFlightApp(apps: FinalApp[], fiscalYear: number): FinalApp | undefined {
  return apps.find((app) => app.fiscalYear === fiscalYear && ["draft", "for_approval", "approved"].includes(app.status));
}

export function isCurrentPpmp(ppmp: FinalPpmp): boolean {
  return ppmp.status === "approved" && !ppmp.supersededById;
}

/** A Final PPMP line and the version it is read from: the current approved version first, then the newest one. */
export function findPpmpItem(ppmps: FinalPpmp[], ppmpItemId: string | undefined): { ppmp: FinalPpmp; item: PpmpItem } | undefined {
  if (!ppmpItemId) {
    return undefined;
  }

  const ordered = [...ppmps].sort((a, b) => Number(isCurrentPpmp(b)) - Number(isCurrentPpmp(a)) || b.version - a.version);

  for (const ppmp of ordered) {
    const item = ppmp.items.find((entry) => entry.id === ppmpItemId);

    if (item) {
      return { ppmp, item };
    }
  }

  return undefined;
}

/** A Final APP line and its version: the version of record first, then the newest one. */
export function findAppItem(apps: FinalApp[], appItemId: string | undefined): { app: FinalApp; item: AppItem } | undefined {
  if (!appItemId) {
    return undefined;
  }

  const isRecord = (app: FinalApp) => app.status === "locked" && !app.supersededById;
  const ordered = [...apps].sort((a, b) => Number(isRecord(b)) - Number(isRecord(a)) || b.version - a.version);

  for (const app of ordered) {
    const item = app.items.find((entry) => entry.id === appItemId);

    if (item) {
      return { app, item };
    }
  }

  return undefined;
}

/** The APP item id a Final PPMP line keeps across versions; new lines take the next free number. */
export function appItemIdFor(ppmpItemId: string, apps: FinalApp[], taken: Set<string>): string {
  for (const app of apps) {
    const existing = app.items.find((entry) => entry.ppmpItemId === ppmpItemId);

    if (existing) {
      return existing.id;
    }
  }

  const seeded = APP_ITEM_IDS[ppmpItemId];

  if (seeded && !taken.has(seeded)) {
    return seeded;
  }

  let sequence = 1;

  while (taken.has(appItemNumber(sequence))) {
    sequence += 1;
  }

  return appItemNumber(sequence);
}

export type AppChange = { kind: "added" | "removed" | "changed"; id: string; description: string; detail: string };

/** What changed between two Final APP versions (by APP item id). */
export function appChanges(previous: FinalApp | undefined, next: FinalApp): AppChange[] {
  if (!previous) {
    return [];
  }

  const before = new Map(previous.items.map((entry) => [entry.id, entry]));
  const after = new Map(next.items.map((entry) => [entry.id, entry]));
  const changes: AppChange[] = [];

  for (const entry of next.items) {
    const old = before.get(entry.id);

    if (!old) {
      changes.push({ kind: "added", id: entry.id, description: entry.description, detail: "New line" });
      continue;
    }

    const details: string[] = [];

    if (old.abc !== entry.abc) details.push("ABC changed");
    if (old.quarter !== entry.quarter) details.push(`Schedule ${old.quarter} → ${entry.quarter}`);
    if (old.modeLabel !== entry.modeLabel) details.push("Mode changed");
    if (old.fundId !== entry.fundId) details.push("Fund source changed");
    if (old.description !== entry.description) details.push("Description changed");

    if (details.length > 0) {
      changes.push({ kind: "changed", id: entry.id, description: entry.description, detail: details.join(" · ") });
    }
  }

  for (const entry of previous.items) {
    if (!after.has(entry.id)) {
      changes.push({ kind: "removed", id: entry.id, description: entry.description, detail: "Removed" });
    }
  }

  return changes;
}
