import { useCallback, useMemo, useState } from "react";
import {
  DEFAULT_FILTERS,
  decodeDirectoryPlayer,
  directoryResults,
  paginate,
  type DirectoryFilters,
  type DirectoryOptions,
  type SortKey,
  type UmbPlayerDirectoryTuple,
} from "./umb-directory-model";
import { useFullRows } from "./use-full-rows";

const PAGE_SIZE = 60;

export type UmbDirectoryState = ReturnType<typeof useUmbDirectoryState>;

/** Counted on the server over every player, since only page one is sent with the HTML. */
export interface UmbDirectorySummary {
  total: number;
  options: DirectoryOptions;
}

export function useUmbDirectoryState(initialRows: UmbPlayerDirectoryTuple[], { total, options }: UmbDirectorySummary) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);

  /** Replaces every filter at once, which is what a change of URL means. */
  const applyFilters = useCallback((next: DirectoryFilters) => {
    setFilters(next);
    setPage(1);
  }, []);

  const { query, country, pbaOnly, sortKey, sortDir } = filters;
  const needsAll = Boolean(query) || country !== "ALL" || pbaOnly || sortKey !== "rank" || sortDir !== "asc" || page > 1;
  const full = useFullRows<UmbPlayerDirectoryTuple>("/api/umb/players", needsAll);
  const complete = Boolean(full.rows) || needsAll;

  const players = useMemo(() => (full.rows ?? initialRows).map(decodeDirectoryPlayer), [full.rows, initialRows]);
  const results = useMemo(() => directoryResults(players, filters), [players, filters]);

  function updateFilters(changes: Partial<DirectoryFilters>) {
    setFilters((current) => ({ ...current, ...changes }));
    setPage(1);
  }

  function selectSort(sortKey: SortKey) {
    const ascending = sortKey === filters.sortKey ? filters.sortDir === "desc" : sortKey === "rank";
    updateFilters({ sortKey, sortDir: ascending ? "asc" : "desc" });
  }

  function resetFilters() {
    updateFilters({ query: "", country: "ALL", pbaOnly: false });
  }

  return {
    filters,
    options,
    playerCount: total,
    matchCount: complete ? results.length : total,
    pagination: complete
      ? paginate(results, page, PAGE_SIZE)
      : { page: 1, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)), start: 0, visible: results },
    waiting: needsAll && !full.rows,
    failed: full.failed,
    load: full.load,
    applyFilters,
    updateFilters,
    selectSort,
    resetFilters,
    setPage,
  };
}
