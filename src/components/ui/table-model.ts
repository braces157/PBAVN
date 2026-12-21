import { matchesPlayerQuery } from "../../lib/player-search.ts";
import type { CellValue, TableColumn, TablePayload, TableRow } from "./data-table";

export type TableSort = NonNullable<TablePayload["initialSort"]> | null;

export interface TableState {
  query: string;
  nation: string;
  sort: TableSort;
}

function defaultDirection(column: TableColumn) {
  return column.defaultDirection ?? (column.numeric ? "desc" : "asc");
}

export function toggleSort(current: TableSort, column: TableColumn): TableSort {
  const direction = current?.id === column.id
    ? current.direction === "desc" ? "asc" : "desc"
    : defaultDirection(column);
  return { id: column.id, direction };
}

export function isDefaultSort(sort: TableSort, initialSort?: TableSort) {
  return sort?.id === initialSort?.id && sort?.direction === initialSort?.direction;
}

export function readTableState(search: string, { columns, initialSort }: TablePayload): TableState {
  const params = new URLSearchParams(search);
  const id = params.get("sort");
  const column = columns.find((col) => col.id === id);
  const dir = params.get("dir");
  return {
    query: params.get("q") ?? "",
    nation: params.get("nation")?.trim().toUpperCase() ?? "",
    sort: column
      ? { id: column.id, direction: dir === "asc" || dir === "desc" ? dir : defaultDirection(column) }
      : initialSort ?? null,
  };
}

export function tableUrl(
  location: Pick<Location, "pathname" | "search" | "hash">,
  { query, nation, sort }: TableState,
  initialSort?: TableSort,
) {
  const params = new URLSearchParams(location.search);
  const override = isDefaultSort(sort, initialSort) ? null : sort;
  const values = { q: query.trim(), nation, sort: override?.id, dir: override?.direction };
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const search = params.toString();
  return location.pathname + (search ? "?" + search : "") + location.hash;
}

function sortKey(value: CellValue | undefined): number | string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return value;
  if (typeof value === "string") return value;
  if (value.kind === "rank") return value.value;
  if (value.kind === "person") return value.name;
  if (value.kind === "nation") return value.code;
  return value.text;
}

function compareValues(a: number | string, b: number | string): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en", { numeric: true, sensitivity: "base" });
}

export function filterRows(rows: TableRow[], query: string, nation: string) {
  const trimmed = query.trim();
  if (!trimmed && !nation) return rows;
  return rows.filter((row) => {
    if (nation && (row.nationCode ?? "").trim().toUpperCase() !== nation) return false;
    if (!trimmed) return true;
    const cellTexts = Object.values(row.cells).map((c) => {
      if (typeof c === "string" || typeof c === "number") return String(c);
      if (c && typeof c === "object" && "kind" in c) {
        if (c.kind === "person") return `${c.name} ${c.sub ?? ""}`;
        if (c.kind === "nation") return c.code;
        if ("text" in c) return c.text;
      }
      return "";
    });
    return matchesPlayerQuery(trimmed, [row.searchText, ...cellTexts]);
  });
}

export function sortRows(filtered: TableRow[], sort: TableSort) {
  if (!sort) return filtered;
  const factor = sort.direction === "asc" ? 1 : -1;
  return filtered
    .map((row, position) => ({ row, position }))
    .sort(
      (a, b) =>
        factor *
          compareValues(
            sortKey(a.row.sortValues?.[sort.id] ?? a.row.cells[sort.id]),
            sortKey(b.row.sortValues?.[sort.id] ?? b.row.cells[sort.id]),
          ) || a.position - b.position,
    )
    .map((entry) => entry.row);
}

export function rowDisplay(
  row: TableRow,
  position: number,
  { ranks, preserveRanks, initialSort }: TablePayload,
  { sort, query, nation }: TableState,
) {
  const defaultOrder = isDefaultSort(sort, initialSort);
  const rank = preserveRanks || defaultOrder ? ranks?.[row.key] : undefined;
  return {
    rankNumber: rank ?? position + 1,
    divider: defaultOrder && !query.trim() && !nation ? row.dividerBefore : undefined,
  };
}
