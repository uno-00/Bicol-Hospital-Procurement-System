import Link from "next/link";
import { cn } from "@/lib/cn";

export interface LinkedRecord {
  label: string;
  reference?: string;
  href?: string;
}

/**
 * Label / reference rows in the style of TraceabilityChain variant="list", for
 * records outside the procurement chain (a meeting, or a project still in planning).
 */
export function LinkedRecordList({ records, className }: { records: LinkedRecord[]; className?: string }) {
  if (records.length === 0) {
    return null;
  }

  return (
    <ul className={cn("divide-y divide-slate-100 text-sm", className)}>
      {records.map((record) => (
        <li key={record.label} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
          <span className="text-slate-500">{record.label}</span>
          {!record.reference ? (
            <span className="text-slate-500">Not yet</span>
          ) : record.href ? (
            <Link href={record.href} className="rounded font-medium tabular-nums text-slate-900 underline-offset-4 hover:underline">
              {record.reference}
            </Link>
          ) : (
            <span className="font-medium tabular-nums text-slate-900">{record.reference}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
