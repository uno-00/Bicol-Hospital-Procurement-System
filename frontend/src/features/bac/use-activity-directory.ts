"use client";

import { useMemo } from "react";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { useCollection } from "@/mock/hooks";
import { SPINE, STAGES, type ActivityStage } from "@/mock/spine";

/**
 * Procurement activities as the BAC screens need them. The Procurement module
 * owns `procurementActivities`; it may still be empty, so every activity falls
 * back to the SPINE storyline and only well-formed fields override it.
 */
export interface ActivityInfo {
  id: string;
  ref: string;
  title: string;
  officeId: string;
  abc: string;
  stage: ActivityStage;
  projectKey?: string;
  modeLabel?: string;
  fiscalYear: number;
  supplierId?: string;
  bidderIds: string[];
}

function isStage(value: unknown): value is ActivityStage {
  return typeof value === "string" && value in STAGES;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

export function useActivityDirectory(): { list: ActivityInfo[]; byId: Map<string, ActivityInfo> } {
  const records = useCollection<Record<string, unknown>>("procurementActivities");

  return useMemo(() => {
    const byId = new Map<string, ActivityInfo>();

    // Connected mode lists the real activities only; the sample storyline is for demonstration data.
    for (const project of PROCUREMENT_FROM_API ? [] : SPINE) {
      if (!project.activityId) {
        continue;
      }

      byId.set(project.activityId, {
        id: project.activityId,
        ref: project.activityRef ?? project.activityId,
        title: project.title,
        officeId: project.officeId,
        abc: project.abc,
        stage: project.stage,
        projectKey: project.key,
        modeLabel: project.modeLabel,
        fiscalYear: project.fiscalYear,
        supplierId: project.supplierId,
        bidderIds: project.bidderIds ?? [],
      });
    }

    for (const record of records) {
      const id = text(record.id);

      if (!id) {
        continue;
      }

      const base = byId.get(id);
      const ref = text(record.referenceNo) ?? base?.ref;
      const title = text(record.title) ?? base?.title;

      if (!ref || !title) {
        continue;
      }

      byId.set(id, {
        id,
        ref,
        title,
        officeId: text(record.officeId) ?? base?.officeId ?? "off-bac",
        abc: text(record.abc) ?? base?.abc ?? "0.00",
        stage: isStage(record.status) ? record.status : (base?.stage ?? "preparation"),
        projectKey: base?.projectKey,
        modeLabel: text(record.modeLabel) ?? base?.modeLabel,
        fiscalYear: base?.fiscalYear ?? 2026,
        supplierId: base?.supplierId,
        bidderIds: base?.bidderIds ?? [],
      });
    }

    const list = Array.from(byId.values()).sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true }));

    return { list, byId };
  }, [records]);
}
