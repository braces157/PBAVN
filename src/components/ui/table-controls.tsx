import { useMemo } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search, X } from "lucide-react";
import { flagClass } from "@/lib/flag";
import type { SortDirection, TableColumn, TablePayload } from "./data-table";
import { cn } from "./primitives";
import type { TableControlsState } from "./use-table-url";

const BREAKPOINT_RANK: Record<NonNullable<TableColumn["hideBelow"]>, number> = {
  sm: 1,
  md: 2,
  lg: 3,
  xl: 4,
};

const HIDE_ABOVE_CLASS: Record<NonNullable<TableColumn["hideBelow"]>, string> = {
  sm: "sm:hidden",
  md: "md:hidden",
  lg: "lg:hidden",
  xl: "xl:hidden",
};

export function SortIcon({ active, direction }: { active: boolean; direction?: SortDirection }) {
  if (!active) return <ArrowUpDown className="h-3 w-3 opacity-40" aria-hidden="true" />;
  return direction === "desc" ? (
    <ArrowDown className="h-3 w-3 text-foreground" aria-hidden="true" />
  ) : (
    <ArrowUp className="h-3 w-3 text-foreground" aria-hidden="true" />
  );
}

export function TableControls({ payload, controls, rowCount, hideSortBar }: {
  payload: TablePayload;
  controls: TableControlsState;
  rowCount: number;
  hideSortBar: boolean;
}) {
  const { columns, rows, searchable, nationFilter, searchPlaceholder = "Filter players…" } = payload;
  const { query, nation, sort, setQuery, setNation, isDefaultSort, isFiltered, toggle, resetOrder } = controls;
  const allNationOptions = useMemo(() => {
    if (!nationFilter) return [];
    const counts = new Map<string, number>();
    for (const row of rows) {
      const code = (row.nationCode ?? "").trim().toUpperCase();
      if (!code) continue;
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [rows, nationFilter]);
  const topNations = allNationOptions.slice(0, 8);
  const extraNations = allNationOptions.slice(8);
  const selectedIsExtra = Boolean(nation && extraNations.some(([code]) => code === nation));

  const hiddenSortable = columns.filter((col) => Boolean(col.hideBelow) && col.id !== "note");
  const maxHiddenBreakpoint = hiddenSortable.reduce<NonNullable<TableColumn["hideBelow"]> | null>(
    (highest, col) => {
      if (!col.hideBelow) return highest;
      if (!highest || BREAKPOINT_RANK[col.hideBelow] > BREAKPOINT_RANK[highest]) return col.hideBelow;
      return highest;
    },
    null,
  );
  const mobileSortHideClass = maxHiddenBreakpoint ? HIDE_ABOVE_CLASS[maxHiddenBreakpoint] : "hidden";
  const showReset = !isDefaultSort;

  return (
    <>
      {(searchable || (nationFilter && allNationOptions.length > 1)) && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-secondary/20 px-3 py-2.5 sm:px-4">
          {searchable && (
            <div className="relative min-w-[180px] flex-1 sm:max-w-[260px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-10 w-full rounded-md border border-border bg-background pl-8 pr-10 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring sm:h-8 sm:pr-8"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-0 top-1/2 inline-flex min-h-10 min-w-10 -translate-y-1/2 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground sm:right-0.5 sm:min-h-7 sm:min-w-7"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          {nationFilter && allNationOptions.length > 1 && (
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto" role="group" aria-label="Filter by nationality">
              <button
                type="button"
                onClick={() => setNation("")}
                className={cn(
                  "inline-flex min-h-[38px] cursor-pointer items-center rounded-md border px-2.5 py-1 text-[12px] font-medium whitespace-nowrap transition-colors sm:min-h-[32px] sm:px-2",
                  nation === ""
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                All ({rows.length.toLocaleString("en-US")})
              </button>
              {topNations.map(([code, count]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setNation((curr) => (curr === code ? "" : code))}
                  className={cn(
                    "inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[12px] font-medium whitespace-nowrap transition-colors sm:min-h-[32px] sm:px-2",
                    nation === code
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  <i className={flagClass(code)} aria-hidden="true" />
                  <span>{code}</span>
                  <span>{count}</span>
                </button>
              ))}
              {extraNations.length > 0 && (
                <select
                  aria-label="More nationalities"
                  value={selectedIsExtra ? nation : ""}
                  onChange={(e) => setNation(e.target.value)}
                  className={cn(
                    "min-h-[38px] cursor-pointer rounded-md border px-2 py-1 font-mono text-[12px] font-medium transition-colors sm:min-h-[32px]",
                    selectedIsExtra
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  <option value="">More (+{extraNations.length})</option>
                  {extraNations.map(([code, count]) => (
                    <option key={code} value={code}>
                      {code} ({count})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          <span className="mono ml-auto shrink-0 text-[12px] text-muted-foreground">
            {isFiltered
              ? `Showing ${rowCount.toLocaleString("en-US")} of ${rows.length.toLocaleString("en-US")}`
              : `${rows.length.toLocaleString("en-US")} rows`}
          </span>
        </div>
      )}
      {!hideSortBar && rowCount > 0 && (showReset || hiddenSortable.length > 0) && (
        <div
          className={cn(
            "flex items-center gap-2 border-b border-border bg-secondary/40 px-3 py-2 text-xs",
            !showReset && mobileSortHideClass,
          )}
        >
          {hiddenSortable.length > 0 && (
            <div className={cn("no-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible", mobileSortHideClass)}>
              <span className="mr-0.5 shrink-0 text-[12px] font-medium text-muted-foreground">Sort</span>
              {hiddenSortable.map((column) => {
                const active = sort?.id === column.id;
                return (
                  <button
                    key={column.id}
                    type="button"
                    onClick={() => toggle(column)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors sm:min-h-[32px] sm:px-2 sm:py-0.5",
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {column.shortLabel ?? column.label}
                    {active && <SortIcon active direction={sort?.direction} />}
                  </button>
                );
              })}
            </div>
          )}
          {showReset && (
            <button
              type="button"
              onClick={resetOrder}
              className="ml-auto inline-flex min-h-[34px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-md border border-border bg-background px-2.5 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground sm:min-h-[32px] sm:px-2 sm:py-0.5"
            >
              Reset order
            </button>
          )}
        </div>
      )}
    </>
  );
}
