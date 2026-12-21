import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  decodeDirectoryPlayer,
  directoryOptions,
  directoryResults,
  paginate,
  parseUrlParams,
  type DirectoryFilters,
  type SortKey,
  type UmbPlayerDirectoryTuple,
} from "./umb-directory-model";

const PAGE_SIZE = 60;

export type UmbDirectoryState = ReturnType<typeof useUmbDirectoryState>;

export function useUmbDirectoryState(rows: UmbPlayerDirectoryTuple[]) {
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState(() => parseUrlParams(searchParams));
  const [page, setPage] = useState(1);

  const searchKey = searchParams.toString();
  const prevSearchKeyRef = useRef(searchKey);
  useEffect(() => {
    if (prevSearchKeyRef.current === searchKey) return;
    prevSearchKeyRef.current = searchKey;
    setFilters(parseUrlParams(searchParams));
    setPage(1);
  }, [searchKey, searchParams]);

  const players = useMemo(() => rows.map(decodeDirectoryPlayer), [rows]);
  const options = useMemo(() => directoryOptions(players), [players]);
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
    playerCount: players.length,
    matchCount: results.length,
    pagination: paginate(results, page, PAGE_SIZE),
    updateFilters,
    selectSort,
    resetFilters,
    setPage,
  };
}
