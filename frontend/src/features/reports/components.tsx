"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ChartLegend } from "@/components/charts/charts";
import { Card } from "@/components/ui/card";
import { DataTable, type Column, type DataTableProps } from "@/components/ui/data-table";
import { cn } from "@/lib/cn";

/** Row of KPI tiles at the top of a report. */
export function KpiGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

/** Card holding one chart; the legend (with values) keeps identity readable without colour. */
export function ChartCard({
  title,
  description,
  icon,
  legend,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  legend?: Array<{ label: string; value?: string; color?: string }>;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card title={title} description={description} icon={icon} className={cn("min-w-0 break-inside-avoid", className)}>
      {children}
      {legend && legend.length > 0 ? (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <ChartLegend items={legend} />
        </div>
      ) : null}
    </Card>
  );
}

/** Full, unpaginated table shown only when printing (the on-screen DataTable is hidden in print). */
export function PrintTable<T>({ title, columns, rows, rowKey }: { title: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string }) {
  return (
    <div className="hidden print:block">
      <h3 className="mb-2 text-sm font-semibold text-slate-900">
        {title} <span className="font-normal text-slate-500">({rows.length} row{rows.length === 1 ? "" : "s"})</span>
      </h3>
      <table className="w-full border-collapse text-[10px] leading-snug">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={cn("border-b border-slate-300 px-1.5 py-1 text-left font-semibold uppercase text-slate-600", column.align === "right" && "text-right")}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="break-inside-avoid">
              {columns.map((column) => (
                <td key={column.key} className={cn("border-b border-slate-200 px-1.5 py-1 align-top text-slate-800", column.align === "right" && "text-right")}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** DataTable on screen, full PrintTable on paper. */
export function ReportTable<T>({ printTitle, ...props }: DataTableProps<T> & { printTitle: string }) {
  return (
    <>
      <div className="print:hidden">
        <DataTable {...props} />
      </div>
      <PrintTable title={printTitle} columns={props.columns} rows={props.rows} rowKey={props.rowKey} />
    </>
  );
}

/** Section heading inside a report body. */
export function ReportSection({ title, description, actions, children }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
        </div>
        {actions ? <div className="no-print flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
