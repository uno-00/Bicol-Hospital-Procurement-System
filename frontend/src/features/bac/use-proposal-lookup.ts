"use client";

import { useCallback, useMemo } from "react";
import { PROCUREMENT_FROM_API } from "@/config/env";
import { useCollection } from "@/mock/hooks";
import { SPINE } from "@/mock/spine";

/**
 * Project proposals as the MYCA screens need them. The Planning module owns
 * `proposals`; it may still be empty, so the SPINE proposals are the fallback
 * and only well-formed planning records override them.
 */
export interface ProposalLink {
  id?: string;
  number: string;
  title?: string;
}

export interface ProposalReference {
  proposalId?: string;
  proposalRef?: string;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

export function useProposalLookup(): (reference: ProposalReference) => ProposalLink | undefined {
  const records = useCollection<Record<string, unknown>>("proposals");

  const index = useMemo(() => {
    const byId = new Map<string, ProposalLink>();
    const byNumber = new Map<string, ProposalLink>();

    for (const project of PROCUREMENT_FROM_API ? [] : SPINE) {
      const link: ProposalLink = { id: project.proposalId, number: project.proposalNo, title: project.title };

      byId.set(project.proposalId, link);
      byNumber.set(project.proposalNo, link);
    }

    for (const record of records) {
      const id = text(record.id);
      const number = text(record.number) ?? text(record.proposalNo) ?? text(record.referenceNo);

      if (!id || !number) {
        continue;
      }

      const link: ProposalLink = { id, number, title: text(record.title) };

      byId.set(id, link);
      byNumber.set(number, link);
    }

    return { byId, byNumber };
  }, [records]);

  return useCallback(
    (reference: ProposalReference): ProposalLink | undefined => {
      if (reference.proposalId) {
        return index.byId.get(reference.proposalId) ?? { id: reference.proposalId, number: reference.proposalRef ?? reference.proposalId };
      }

      if (reference.proposalRef) {
        return index.byNumber.get(reference.proposalRef) ?? { number: reference.proposalRef };
      }

      return undefined;
    },
    [index],
  );
}
