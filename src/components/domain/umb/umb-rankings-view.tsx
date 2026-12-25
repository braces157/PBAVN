"use client";

import Link from "@/components/ui/link";
import { useMemo, useState } from "react";
import { Search, Sparkles, X } from "lucide-react";
import { grouped } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { EmptyState, RankBadge, cn } from "@/components/ui/primitives";
import { paginate, type SortDir } from "./umb-directory-model";
import { UmbPagination } from "./umb-pagination";
import { UmbSortableHeader } from "./umb-sort-button";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import { FullRowsStatus, useFullRows } from "./use-full-rows";
import {
  federationLabel,
  matchesSearchTokens,
  umbFlagCode,
  unpackUmbPhotoUrl,
} from "./umb-format";

export type UmbRankingTuple =
  | [pos: number, name: string, federation: string, points: number]
  | [pos: number, name: string, federation: string, points: number, playerNo: number | null]
  | [
      pos: number,
      name: string,
      federation: string,
      points: number,
      playerNo: number | null,
      photo: string | null,
    ]
  | [
      pos: number,
      name: string,
      federation: string,
      points: number,
      playerNo: number | null,
      photo: string | null,
      pbaMemCode: string | null,
    ];

export interface UmbRankingsSummary {
  total: number;
  crossover: number;
  /** `[code, players]`, largest federation first. */
  federations: [string, number][];
}

export interface UmbRankingEntry {
  pos: number;
  name: string;
  federation: string;
  points: number;
  playerNo: number | null;
  photoUrl: string | null;
  pbaMemCode: string | null;
}

type SortField = "pos" | "name" | "federation" | "points";

const PAGE_SIZE = 100;
const PINNED_FEDERATIONS = ["VN", "KR"] as const;
const SECONDARY_FEDERATIONS = ["BE", "TR", "NL", "ES", "IT", "DE", "FR", "EG", "JP", "CO"] as const;

export function UmbRankingsView({ initialRows, summary }: { initialRows: UmbRankingTuple[]; summary: UmbRankingsSummary }) {
  const [query, setQuery] = useState("");
  const [federation, setFederation] = useState<string>("ALL");
  const [pbaOnly, setPbaOnly] = useState(false);
  const [sortField, setSortField] = useState<SortField>("pos");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState(1);

  // `initialRows` is page one in official order. Anything else needs the whole table.
  const needsAll = Boolean(query.trim()) || federation !== "ALL" || pbaOnly || sortField !== "pos" || sortDir !== "asc" || page > 1;
  const full = useFullRows<UmbRankingTuple>("/api/umb/rankings", needsAll);
  const waiting = needsAll && !full.rows;

  const rows = useMemo<UmbRankingEntry[]>(
    () =>
      (full.rows ?? initialRows).map((t) => ({
        pos: t[0],
        name: t[1],
        federation: t[2],
        points: t[3],
        playerNo: t[4] ?? null,
        photoUrl: unpackUmbPhotoUrl(t[5]),
        pbaMemCode: t[6] ?? null,
      })),
    [full.rows, initialRows],
  );

  const { total, federations: allFederations, crossover: crossoverCount } = summary;
  const federationCounts = useMemo(() => new Map(allFederations), [allFederations]);

  const quickSecondary = useMemo(
    () => SECONDARY_FEDERATIONS.filter((code) => (federationCounts.get(code) ?? 0) > 0),
    [federationCounts],
  );

  const filteredAndSorted = useMemo(() => {
    const q = query.trim();
    const filtered = rows.filter((row) => {
      const normFed = umbFlagCode(row.federation) || row.federation.toUpperCase();
      if (federation !== "ALL" && normFed !== federation) return false;
      if (pbaOnly && !row.pbaMemCode) return false;
      if (q) {
        const fedFull = federationLabel(normFed);
        const hay = `${row.name} ${row.federation} ${normFed} ${fedFull} ${row.pos}`;
        if (!matchesSearchTokens(hay, q)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === "pos") cmp = a.pos - b.pos;
      else if (sortField === "points") cmp = a.points - b.points;
      else if (sortField === "federation") cmp = a.federation.localeCompare(b.federation);
      else cmp = a.name.localeCompare(b.name, "en", { sensitivity: "base" });
      if (cmp === 0) cmp = a.pos - b.pos;
      return sortDir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [rows, query, federation, pbaOnly, sortField, sortDir]);

  const complete = Boolean(full.rows) || needsAll;
  const matchCount = complete ? filteredAndSorted.length : total;
  const pagination = complete
    ? paginate(filteredAndSorted, page, PAGE_SIZE)
    : { page: 1, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)), start: 0, visible: filteredAndSorted };
  const visibleRows = pagination.visible;

  const toggleSort = (field: SortField) => {
    setPage(1);
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "points" ? "desc" : "asc");
    }
  };

  const selectFederation = (code: string) => {
    setFederation(code);
    setPage(1);
  };

  const resetFilters = () => {
    setQuery("");
    setFederation("ALL");
    setPbaOnly(false);
    setPage(1);
  };

  const hasActiveFilter = Boolean(query.trim()) || federation !== "ALL" || pbaOnly;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            WorldPlayers Standings
          </h2>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {waiting ? "…" : grouped(matchCount)}
            {hasActiveFilter ? ` of ${grouped(total)}` : ""} players
          </span>
        </div>
        <p className="text-xs text-muted-foreground">Official UMB # rank stays pinned when filtering</p>
      </div>

      <div className="space-y-3 border-b border-border bg-secondary/20 px-4 py-3.5 sm:px-5" onFocusCapture={full.load}>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={`Search all ${grouped(total)} players by name or country…`}
              aria-label="Search UMB WorldPlayers rankings"
              className="h-9 w-full rounded-md border border-input bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none sm:h-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <select
            value={federation}
            onChange={(e) => selectFederation(e.target.value)}
            aria-label="Filter by federation"
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus:border-ring focus:outline-none sm:h-8"
          >
            <option value="ALL">All federations ({allFederations.length})</option>
            {allFederations.map(([code, count]) => (
              <option key={code} value={code}>
                {code} — {federationLabel(code)} ({count})
              </option>
            ))}
          </select>

          {crossoverCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setPbaOnly((v) => !v);
                setPage(1);
              }}
              aria-pressed={pbaOnly}
              className={cn(
                "inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[32px]",
                pbaOnly
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-border bg-card text-foreground hover:bg-accent",
              )}
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>PBA Crossover</span>
              <span className="font-mono text-[12px] opacity-80">{crossoverCount}</span>
            </button>
          )}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:text-foreground sm:min-h-[32px]"
            >
              <X className="size-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>

        <div
          className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="group"
          aria-label="Quick country filters"
        >
          <button
            type="button"
            onClick={() => selectFederation("ALL")}
            aria-pressed={federation === "ALL"}
            className={cn(
              "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px]",
              federation === "ALL"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <span>All</span>
            <span className="font-mono text-[12px] opacity-75">{grouped(total)}</span>
          </button>

          {PINNED_FEDERATIONS.map((code) => {
            const count = federationCounts.get(code) ?? 0;
            const active = federation === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => selectFederation(active ? "ALL" : code)}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-semibold transition-colors sm:min-h-[28px]",
                  active
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-[var(--pba)]/35 bg-[var(--pba)]/8 text-foreground hover:bg-[var(--pba)]/15",
                )}
              >
                <UmbCountryFlag code={code} />
                <span>{code}</span>
                <span className="hidden text-[12px] font-medium opacity-85 sm:inline">
                  {federationLabel(code)}
                </span>
                <span className="font-mono text-[12px] opacity-80">{count}</span>
              </button>
            );
          })}

          <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />

          {quickSecondary.map((code) => {
            const count = federationCounts.get(code) ?? 0;
            const active = federation === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => selectFederation(active ? "ALL" : code)}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[28px]",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <UmbCountryFlag code={code} />
                <span className="font-mono text-[12px]">{code}</span>
                <span className="font-mono text-[12px] opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {waiting ? (
        <FullRowsStatus total={total} failed={full.failed} onRetry={full.load} />
      ) : visibleRows.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title="No players match your filter"
            description="Try searching another surname or resetting the federation filter."
            action={
              <button
                type="button"
                onClick={resetFilters}
                className="mt-1 inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
              >
                Reset filters
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-secondary/50 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <UmbSortableHeader
                    className="w-[46px] px-2.5 py-2.5 sm:w-[72px] sm:px-4"
                    label="#"
                    active={sortField === "pos"}
                    dir={sortDir}
                    onClick={() => toggleSort("pos")}
                  />
                  <UmbSortableHeader
                    className="px-2 py-2.5 sm:px-3"
                    label="Player"
                    active={sortField === "name"}
                    dir={sortDir}
                    onClick={() => toggleSort("name")}
                  />
                  <UmbSortableHeader
                    className="hidden px-3 py-2.5 sm:table-cell"
                    label="Federation"
                    active={sortField === "federation"}
                    dir={sortDir}
                    onClick={() => toggleSort("federation")}
                  />
                  <UmbSortableHeader
                    className="px-3 py-2.5 text-right sm:px-4"
                    label="Points"
                    align="right"
                    active={sortField === "points"}
                    dir={sortDir}
                    onClick={() => toggleSort("points")}
                  />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {visibleRows.map((row) => {
                  const normFed = umbFlagCode(row.federation) || row.federation.toUpperCase();
                  return (
                    <tr
                      key={`${row.pos}-${row.name}-${row.federation}`}
                      className="transition-colors hover:bg-accent/40"
                    >
                      <td className="px-2.5 py-2.5 sm:px-4">
                        <RankBadge rank={row.pos} size="sm" />
                      </td>
                      <td className="px-2 py-2.5 sm:px-3">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {row.playerNo ? (
                            <Link
                              href={`/umb/players/${row.playerNo}`}
                              prefetch={false}
                              className="inline-flex min-w-0 max-w-[175px] items-center gap-2 font-medium text-foreground hover:text-[var(--pba)] hover:underline sm:max-w-none"
                            >
                              <UmbPlayerAvatar photoUrl={row.photoUrl} name={row.name} size="xs" />
                              <span className="truncate">{row.name}</span>
                            </Link>
                          ) : (
                            <span className="inline-flex min-w-0 max-w-[175px] items-center gap-2 font-medium text-foreground sm:max-w-none">
                              <UmbPlayerAvatar photoUrl={row.photoUrl} name={row.name} size="xs" />
                              <span className="truncate">{row.name}</span>
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-[12px] text-muted-foreground sm:hidden">
                            <UmbCountryFlag code={normFed} />
                            <span className="font-mono">{normFed}</span>
                          </span>
                          {row.pbaMemCode && (
                            <Link
                              href={`/players/${encodeURIComponent(row.pbaMemCode)}`}
                              prefetch={false}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-[var(--pba)] transition-colors hover:bg-[var(--pba)]/20 hover:no-underline"
                              title="Open player's PBA Tour profile"
                            >
                              PBA ↗
                            </Link>
                          )}
                        </div>
                      </td>
                      <td className="hidden px-3 py-2.5 sm:table-cell">
                        <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                          <UmbCountryFlag code={normFed} />
                          <span className="font-mono font-semibold text-foreground">{normFed}</span>
                          <span className="hidden sm:inline">{federationLabel(normFed)}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-sm font-semibold tabular-nums text-foreground sm:px-4">
                        {grouped(row.points)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <UmbPagination
            pagination={pagination}
            total={matchCount}
            onPageChange={setPage}
          />
        </>
      )}
    </Card>
  );
}
