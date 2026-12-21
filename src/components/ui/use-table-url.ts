import { useEffect, useState } from "react";
import type { TableColumn, TablePayload } from "./data-table";
import { isDefaultSort, readTableState, tableUrl, toggleSort, type TableSort } from "./table-model";

export function useTableUrl(payload: TablePayload, syncUrl: boolean) {
  const { initialSort } = payload;
  const seed = initialSort ? `${initialSort.id}:${initialSort.direction}` : "";
  const [query, setQuery] = useState("");
  const [nation, setNation] = useState("");
  const [urlReady, setUrlReady] = useState(false);
  const [order, setOrder] = useState({ seed, sort: initialSort ?? null });
  const sort = order.seed === seed ? order.sort : initialSort ?? null;
  if (order.seed !== seed) setOrder({ seed, sort });

  // Read once on mount without requiring a useSearchParams Suspense boundary.
  useEffect(() => {
    if (!syncUrl) {
      setUrlReady(false);
      return;
    }
    const state = readTableState(window.location.search, payload);
    setQuery(state.query);
    setNation(state.nation);
    setOrder({ seed, sort: state.sort });
    setUrlReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncUrl]);

  useEffect(() => {
    if (!syncUrl || !urlReady) return;
    const { location, history } = window;
    const next = tableUrl(location, { query, nation, sort }, initialSort);
    if (next !== location.pathname + location.search + location.hash) {
      history.replaceState(history.state, "", next);
    }
  }, [syncUrl, urlReady, query, nation, sort, initialSort]);

  function setSort(next: TableSort) {
    setOrder({ seed, sort: next });
  }

  return {
    query, nation, sort, setQuery, setNation,
    isDefaultSort: isDefaultSort(sort, initialSort),
    isFiltered: Boolean(query.trim() || nation),
    toggle: (column: TableColumn) => setSort(toggleSort(sort, column)),
    resetOrder: () => setSort(initialSort ?? null),
  };
}

export type TableControlsState = ReturnType<typeof useTableUrl>;
