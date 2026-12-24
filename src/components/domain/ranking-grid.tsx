"use client";

import { DataTable, type CellValue, type TableColumn, type TableRow } from "@/components/ui/data-table";

export type Standing = [
  code: string, officialRank: number, name: string, korean: string, nation: string,
  photo: string | null, prize: number, points: number,
];

function money(value: number): string {
  if (!value) return "—";
  const trim = (input: string) => input.replace(/\.0$/, "");
  if (value >= 1_000_000_000) return `₩${trim((value / 1_000_000_000).toFixed(1))}B`;
  if (value >= 1_000_000) return `₩${trim((value / 1_000_000).toFixed(1))}M`;
  if (value >= 1_000) return `₩${trim((value / 1_000).toFixed(0))}K`;
  return `₩${value}`;
}

function buildRankingColumns(metric: "prize" | "point", dense: boolean): TableColumn[] {
  const columns: TableColumn[] = [
    { id: "player", label: "Player", align: "left", defaultDirection: "asc" },
    { id: "nation", label: "Nation", align: "left", hideBelow: "sm", defaultDirection: "asc" },
    metric === "prize"
      ? { id: "prize", label: "Prize money", shortLabel: "Prize", numeric: true, defaultDirection: "desc" }
      : { id: "points", label: "Ranking points", shortLabel: "Points", numeric: true, defaultDirection: "desc" },
  ];

  if (!dense) {
    columns.push(
      metric === "prize"
        ? { id: "points", label: "Points", shortLabel: "Points", numeric: true, hideBelow: "md", defaultDirection: "desc" }
        : { id: "prize", label: "Prize", shortLabel: "Prize", numeric: true, hideBelow: "md", defaultDirection: "desc" },
    );
  }

  return columns;
}

export interface RankingCutline {
  /** Official rank threshold — renders before the first row whose Rank exceeds `afterRank` (keeps ties intact). */
  afterRank?: number;
  /** Legacy positional index fallback when `afterRank` is omitted. */
  afterIndex?: number;
  label: string;
  tone?: "carom" | "amber" | "rose";
}

function buildRankingRows(
  rows: Standing[],
  dense: boolean,
  cutlines: RankingCutline[] = [],
): TableRow[] {
  const cutlineByIndex = new Map<number, RankingCutline>();
  for (const cut of cutlines) {
    if (typeof cut.afterRank === "number") {
      const idx = rows.findIndex((r, i) => (r[1] || i + 1) > cut.afterRank!);
      if (idx > 0 && !cutlineByIndex.has(idx)) {
        cutlineByIndex.set(idx, cut);
      }
    } else if (typeof cut.afterIndex === "number" && cut.afterIndex > 0 && cut.afterIndex < rows.length) {
      if (!cutlineByIndex.has(cut.afterIndex)) {
        cutlineByIndex.set(cut.afterIndex, cut);
      }
    }
  }
  return rows.map(([code, rank, cleanName, korean, nation, photo, prize, points], index) => {
    const cells: Record<string, CellValue> = {
      player: {
        kind: "person",
        href: `/players/${code}`,
        name: cleanName,
        sub: dense ? undefined : korean,
        photo,
      },
      nation: nation ? { kind: "nation", code: nation } : null,
      prize: money(prize),
      points: points ? points.toLocaleString("en-US") : "—",
    };
    const cut = cutlineByIndex.get(index);
    return {
      key: `${code}-${rank}-${index}`,
      href: `/players/${code}`,
      linkLabel: `Open ${cleanName}`,
      cells,
      searchText: `${cleanName} ${korean ?? ""} ${nation ?? ""}`,
      nationCode: nation || "",
      ...(cut ? { dividerBefore: { label: cut.label, tone: cut.tone } } : {}),
      sortValues: {
        prize: prize || 0,
        points: points || 0,
      },
    };
  });
}

export function RankingGrid({
  rows,
  metric = "prize",
  dense = false,
  className,
  maxHeight,
  hideSortBar = false,
  searchable = false,
  nationFilter = false,
  syncUrl = false,
  cutlines = [],
  initialRows,
}: {
  rows: Standing[];
  metric?: "prize" | "point";
  dense?: boolean;
  className?: string;
  maxHeight?: string;
  hideSortBar?: boolean;
  searchable?: boolean;
  nationFilter?: boolean;
  syncUrl?: boolean;
  cutlines?: RankingCutline[];
  initialRows?: number;
}) {
  return (
    <DataTable
      className={className}
      hideSortBar={hideSortBar}
      syncUrl={syncUrl}
      payload={{
        columns: buildRankingColumns(metric, dense),
        rows: buildRankingRows(rows, dense, cutlines),
        ranks: Object.fromEntries(rows.map(([code, rank], index) => [`${code}-${rank}-${index}`, rank || index + 1])),
        preserveRanks: true,
        initialSort: metric === "prize" ? { id: "prize", direction: "desc" } : { id: "points", direction: "desc" },
        maxHeight,
        searchable,
        searchPlaceholder: "Search player in table (EN / KO)…",
        nationFilter,
        initialRows,
      }}
    />
  );
}
