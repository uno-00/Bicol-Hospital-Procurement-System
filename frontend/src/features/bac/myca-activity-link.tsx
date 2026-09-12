"use client";

import Link from "next/link";
import { StatusBadge } from "@/components/ui/badge";
import { routes } from "@/config/routes";
import { useCollection } from "@/mock/hooks";
import { mycaGate } from "@/mock/modules/bac/rules";
import type { MycaRequest } from "@/mock/modules/bac/types";
import { useSession } from "@/mock/session";
import { spineByActivity } from "@/mock/spine";

/** The MYCA request covering a procurement activity, by activity link or the SPINE project's MYCA. */
export function useMycaForActivity(activityId: string | undefined): MycaRequest | undefined {
  const requests = useCollection<MycaRequest>("mycaRequests");

  if (!activityId) {
    return undefined;
  }

  const mycaId = spineByActivity(activityId)?.mycaId;

  return requests.find((request) => request.activityId === activityId) ?? (mycaId ? requests.find((request) => request.id === mycaId) : undefined);
}

/**
 * MYCA gate status of a procurement activity, for BAC screens. Links to the
 * MYCA request for users who may view it; renders nothing when the activity
 * needs no MYCA.
 */
export function MycaActivityStatus({ activityId }: { activityId: string }) {
  const { can } = useSession();
  const request = useMycaForActivity(activityId);
  const requiresMyca = spineByActivity(activityId)?.requiresMyca ?? false;

  if (!request && !requiresMyca) {
    return null;
  }

  const gate = mycaGate(request);

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
      <span className="font-medium text-slate-700">MYCA</span>
      {request ? (
        can("myca.request.view") ? (
          <Link href={routes.mycaRequest(request.id)} className="rounded font-medium tabular-nums text-slate-600 hover:text-slate-900">
            {request.number}
          </Link>
        ) : (
          <span>{request.number}</span>
        )
      ) : null}
      <StatusBadge label={gate.label} tone={gate.tone} />
    </span>
  );
}
