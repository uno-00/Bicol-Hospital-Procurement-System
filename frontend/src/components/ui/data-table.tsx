"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, SearchX } from "lucide-react";
import { useCanOpen } from "@/lib/access/can-open";
import { cn } from "@/lib/cn";
import { EmptyState } from "./feedback";
import { INPUT_BASE } from "./form";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  align?: "left" | "right" | "center";
  className?: string;
  headerClassName?: string;
  /** Hide on narrow screens. */
  hideBelow?: "sm" | "md" | "lg" | "xl";
}

export interface TableFilter<T> {
  key: string;
  label: string;
  options: Array<{ value: string; label: string }>;
  predicate: (row: T, value: string) => boolean;
}

export interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  rowHref?: (row: T) => string;
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  filters?: TableFilter<T>[];
  initialSort?: { key: string; direction: "asc" | "desc" };
  pageSize?: number;
  toolbar?: ReactNode;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
  emptyAction?: ReactNode;
  className?: string;
  caption?: string;
}

const HIDE = { sm: "hidden sm:table-cell", md: "hidden md:table-cell", lg: "hidden lg:table-cell", xl: "hidden xl:table-cell" };

/** Header styles shared with hand-built tables: sentence case, quiet, no letter-spacing. */
export const THEAD_CLASS = "border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500";
export const TH_CLASS = "h-9 whitespace-nowrap px-4 text-xs font-medium text-slate-500";
const ALIGN = { left: "text-left", right: "text-right", center: "text-center" };

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  rowHref,
  searchText,
  searchPlaceholder = "Search…",
  filters = [],
  initialSort,
  pageSize = 10,
  toolbar,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  emptyAction,
  className,
  caption,
}: DataTableProps<T>) {
  const router = useRouter();
  const canOpen = useCanOpen();
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return rows.filter((row) => {
      if (needle && searchText && !searchText(row).toLowerCase().includes(needle)) {
        return false;
      }

      return filters.every((filter) => {
        const value = filterValues[filter.key];

        return !value || filter.predicate(row, value);
      });
    });
  }, [rows, query, searchText, filters, filterValues]);

  const sorted = useMemo(() => {
    if (!sort) {
      return filtered;
    }

    const column = columns.find((candidate) => candidate.key === sort.key);

    if (!column?.sortValue) {
      return filtered;
    }

    const value = column.sortValue;

    return [...filtered].sort((a, b) => {
      const left = value(a);
      const right = value(b);
      const comparison = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right), undefined, { numeric: true });

      return sort.direction === "asc" ? comparison : -comparison;
    });
  }, [filtered, sort, columns]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const hasActiveFilter = query.trim() !== "" || Object.values(filterValues).some(Boolean);

  function toggleSort(key: string) {
    setSort((previous) => (previous?.key === key ? { key, direction: previous.direction === "asc" ? "desc" : "asc" } : { key, direction: "asc" }));
  }

  return (
    <div className={cn("overflow-hidden rounded-lg border border-slate-200 bg-white", className)}>
      {searchText || filters.length > 0 || toolbar ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-2.5">
          {searchText ? (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                aria-label="Search table"
                className={cn(INPUT_BASE, "h-8 py-1 pl-8 text-[13px]")}
              />
            </div>
          ) : null}
          {filters.map((filter) => (
            <select
              key={filter.key}
              aria-label={filter.label}
              value={filterValues[filter.key] ?? ""}
              onChange={(event) => {
                setFilterValues((values) => ({ ...values, [filter.key]: event.target.value }));
                setPage(1);
              }}
              className={cn(INPUT_BASE, "h-8 truncate py-1 pr-8 text-[13px] sm:w-44")}
            >
              <option value="">{filter.label}: All</option>
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ))}
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilterValues({});
                setPage(1);
              }}
              className="text-sm font-medium text-slate-500 hover:text-slate-800"
            >
              Clear
            </button>
          ) : null}
          {toolbar ? <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}</div> : null}
        </div>
      ) : null}

      <div className="relative overflow-x-auto scroll-thin">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="bg-slate-50/70">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(TH_CLASS, ALIGN[column.align ?? "left"], column.hideBelow && HIDE[column.hideBelow], column.headerClassName)}
                  aria-sort={sort?.key === column.key ? (sort.direction === "asc" ? "ascending" : "descending") : undefined}
                >
                  {column.sortValue ? (
                    <button type="button" onClick={() => toggleSort(column.key)} className="group/sort inline-flex items-center gap-1 rounded hover:text-slate-800">
                      {column.header}
                      {sort?.key === column.key ? (
                        sort.direction === "asc" ? <ArrowUp className="size-3.5 text-slate-700" /> : <ArrowDown className="size-3.5 text-slate-700" />
                      ) : (
                        <ArrowUpDown className="size-3.5 opacity-0 transition-opacity group-hover/sort:opacity-50 group-focus-visible/sort:opacity-50" />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  {hasActiveFilter ? (
                    <EmptyState icon={SearchX} title="No matching records" description="Try a different search term or clear the filters." compact />
                  ) : (
                    <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} compact />
                  )}
                </td>
              </tr>
            ) : (
              visible.map((row) => {
                const target = rowHref?.(row);
                const href = target && canOpen(target) ? target : undefined;

                return (
                  <tr
                    key={rowKey(row)}
                    onClick={href ? () => router.push(href) : undefined}
                    onKeyDown={
                      href
                        ? (event) => {
                            if (event.key === "Enter") {
                              router.push(href);
                            }
                          }
                        : undefined
                    }
                    tabIndex={href ? 0 : undefined}
                    className={cn(href && "row-link cursor-pointer")}
                  >
                    {columns.map((column) => (
                      <td key={column.key} className={cn("px-4 py-2.5 align-middle text-slate-700", ALIGN[column.align ?? "left"], column.hideBelow && HIDE[column.hideBelow], column.className)}>
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {sorted.length > pageSize ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
          <span>
            Showing <span className="font-medium text-slate-900">{(currentPage - 1) * pageSize + 1}</span>–
            <span className="font-medium text-slate-900">{Math.min(currentPage * pageSize, sorted.length)}</span> of{" "}
            <span className="font-medium text-slate-900">{sorted.length}</span>
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
              className="inline-flex size-8 items-center justify-center rounded-md ring-1 ring-inset ring-slate-300 hover:bg-slate-50 disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="px-2 tabular-nums">
              Page {currentPage} of {pageCount}
            </span>
            <button
              type="button"
              onClick={() => setPage(Math.min(pageCount, currentPage + 1))}
              disabled={currentPage === pageCount}
              className="inline-flex size-8 items-center justify-center rounded-md ring-1 ring-inset ring-slate-300 hover:bg-slate-50 disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      ) : sorted.length > 0 ? (
        <div className="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
          {sorted.length} record{sorted.length === 1 ? "" : "s"}
        </div>
      ) : null}
    </div>
  );
}
