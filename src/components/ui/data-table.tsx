"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { cn } from "./primitives";
import { SortIcon, TableControls } from "./table-controls";
import { filterRows, rowDisplay, sortRows } from "./table-model";
import { HIDE_CLASS, RowWithDivider } from "./table-row";
import { useScrollCues } from "./use-scroll-cues";
import { useTableUrl } from "./use-table-url";

export type SortDirection = "asc" | "desc";

export type CellValue =
  | string
  | number
  | null
  | {
      kind: "person";
      href: string;
      name: string;
      sub?: string;
      photo?: string | null;
      badge?: string;
    }
  | { kind: "rank"; value: number }
  | { kind: "tag"; text: string; tone?: string }
  | { kind: "nation"; code: string }
  | { kind: "link"; href: string; text: string };

export interface TableColumn {
  id: string;
  label: string;
  shortLabel?: string;
  numeric?: boolean;
  align?: "left" | "right";
  hideBelow?: "sm" | "md" | "lg" | "xl";
  defaultDirection?: SortDirection;
}

export interface TableRow {
  key: string;
  href?: string;
  linkLabel?: string;
  cells: Record<string, CellValue>;
  sortValues?: Record<string, number | string>;
  /** Searchable text used when `searchable` is enabled on DataTable. */
  searchText?: string;
  /** Nation code used when `nationFilter` is enabled on DataTable. */
  nationCode?: string;
  /** Optional PBA cutline banner rendered directly before this row in default order. */
  dividerBefore?: {
    label: string;
    tone?: "carom" | "amber" | "rose";
  };
}

export interface TablePayload {
  columns: TableColumn[];
  rows: TableRow[];
  ranks?: Record<string, number>;
  /** Keep official `ranks` intact even when sorting by another column or filtering. */
  preserveRanks?: boolean;
  initialSort?: { id: string; direction: SortDirection } | null;
  rankLabel?: string;
  maxHeight?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  nationFilter?: boolean;
  /** Rows shown before "Show all"; search and nation filters always cover every row. */
  initialRows?: number;
}

export function DataTable({
  payload,
  empty,
  className,
  hideSortBar = false,
  syncUrl = false,
}: {
  payload: TablePayload;
  empty?: string;
  className?: string;
  hideSortBar?: boolean;
  syncUrl?: boolean;
}) {
  const { columns, rows, rankLabel = "#", maxHeight } = payload;
  const router = useRouter();
  const controls = useTableUrl(payload, syncUrl);
  const { query, nation, sort, setQuery, setNation, isDefaultSort, isFiltered, toggle, resetOrder } = controls;
  const filtered = useMemo(() => filterRows(rows, query, nation), [rows, query, nation]);
  const ordered = useMemo(() => sortRows(filtered, sort), [filtered, sort]);
  const [expanded, setExpanded] = useState(false);
  const limit = payload.initialRows;
  const collapsed = Boolean(limit && !expanded && !isFiltered && ordered.length > limit + 5);
  const visible = collapsed ? ordered.slice(0, limit) : ordered;
  const { scrollRef, scrollCue } = useScrollCues(visible.length, columns.length, sort?.id);

  return (
    <div className={cn("overflow-hidden rounded-xl border border-border bg-card", className)}>
      <TableControls payload={payload} controls={controls} rowCount={ordered.length} hideSortBar={hideSortBar} />
      {ordered.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-muted-foreground">
          <p>{isFiltered ? "No rows match the current filter." : (empty ?? "No rows to show.")}</p>
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setNation("");
              }}
              className="mt-3 inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-accent sm:min-h-8"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="relative">
          {scrollCue.left && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-20 w-6 bg-gradient-to-r from-card/90 to-transparent"
            />
          )}
          {scrollCue.right && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-20 w-8 bg-gradient-to-l from-card/95 via-card/55 to-transparent"
            />
          )}
          <div
            ref={scrollRef}
            className="overflow-auto"
            style={maxHeight ? { maxHeight } : undefined}
            data-sticky-table={maxHeight ? "true" : undefined}
          >
            <table className="stat-table">
              <thead>
                <tr>
                  <th scope="col" className="!w-10 !py-0">
                    {!isDefaultSort ? (
                      <button
                        type="button"
                        onClick={resetOrder}
                        title="Reset to default order"
                        aria-label="Reset to default order"
                        className="inline-flex cursor-pointer items-center py-2.5 font-sans text-[12px] font-semibold uppercase tracking-wider text-foreground underline-offset-2 hover:underline"
                      >
                        {rankLabel}
                      </button>
                    ) : (
                      <span className="inline-block py-2.5">{rankLabel}</span>
                    )}
                  </th>
                  {columns.map((column) => {
                    const active = sort?.id === column.id;
                    const alignRight = column.align === "right" || (column.align === undefined && column.numeric);
                    return (
                      <th
                        key={column.id}
                        scope="col"
                        className={cn(
                          "!py-0",
                          column.hideBelow && !active && HIDE_CLASS[column.hideBelow],
                          !alignRight && "!text-left",
                          active && "!text-foreground",
                        )}
                        aria-sort={active ? (sort?.direction === "desc" ? "descending" : "ascending") : "none"}
                      >
                        <button
                          type="button"
                          onClick={() => toggle(column)}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1 py-2.5 font-sans text-[12px] font-medium uppercase tracking-wider transition-colors hover:text-foreground",
                            alignRight && "ml-auto",
                          )}
                        >
                          {column.shortLabel ? (
                            <>
                              <span className="sm:hidden">{column.shortLabel}</span>
                              <span className="hidden sm:inline">{column.label}</span>
                            </>
                          ) : (
                            column.label
                          )}
                          <SortIcon active={active} direction={sort?.direction} />
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {visible.map((row, position) => (
                  <RowWithDivider
                    key={row.key}
                    row={row}
                    {...rowDisplay(row, position, payload, controls)}
                    columns={columns}
                    activeSortId={sort?.id}
                    onNavigate={(href) => router.push(href)}
                  />
                ))}
              </tbody>
            </table>
          </div>
          {collapsed && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="flex min-h-11 w-full cursor-pointer items-center justify-center border-t border-border bg-secondary/40 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              Show all {ordered.length}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
