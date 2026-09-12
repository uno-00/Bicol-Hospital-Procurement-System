import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { TextLink } from "@/components/ui/text-link";
import { TraceabilityChain } from "@/components/workflow/lifecycle";
import { SPINE_BY_KEY } from "@/mock/spine";

export interface LinkedItem {
  label: string;
  value: ReactNode;
  href?: string;
}

/**
 * The single side card of a bidding record: its sibling bidding records first,
 * then the procurement's traceability chain from proposal to contract.
 * `fallback` rows are shown only when the procurement is not on the chain.
 */
export function LinkedRecordsCard({ projectKey, items, fallback = [] }: { projectKey: string; items: LinkedItem[]; fallback?: LinkedItem[] }) {
  const onChain = SPINE_BY_KEY.has(projectKey);
  const rows = onChain ? items : [...items, ...fallback];

  return (
    <Card title="Linked records">
      {rows.length > 0 ? (
        <ul className="divide-y divide-slate-100 text-sm">
          {rows.map((item) => (
            <li key={item.label} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="text-slate-500">{item.label}</span>
              {item.href ? (
                <TextLink href={item.href} className="text-right">
                  {item.value}
                </TextLink>
              ) : (
                <span className="text-right text-slate-500">{item.value}</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {onChain ? <TraceabilityChain projectKey={projectKey} variant="list" className={rows.length > 0 ? "mt-2 border-t border-slate-100 pt-2" : undefined} /> : null}
    </Card>
  );
}
