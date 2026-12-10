"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { grouped } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { EmptyState, RankBadge, cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import {
  federationLabel,
  formatAvg,
  matchesSearchTokens,
  umbFlagCode,
  unpackUmbPhotoUrl,
} from "./umb-format";

export type UmbPlayerDirectoryTuple = [
  playerNo: number,
  nameEn: string,
  nameKo: string,
  nationality: string,
  photo: string | null,
  matches: number,
  wins: number,
  losses: number,
  draws: number,
  average: number | null,
  bestHighRun: number,
  eventsCount: number,
  worldRank: number | null,
  worldPoints: number | null,
  pbaMemCode: string | null,
];

interface DirectoryPlayer {
  playerNo: number;
  nameEn: string;
  nameKo: string;
  nationality: string;
  photoUrl: string | null;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  average: number | null;
  bestHighRun: number;
  eventsCount: number;
  worldRank: number | null;
  worldPoints: number | null;
  pbaMemCode: string | null;
}

type SortKey = "rank" | "avg" | "hr" | "matches" | "wins";
type SortDir = "asc" | "desc";

const PAGE_SIZE = 60;
const PINNED_COUNTRIES = ["VN", "KR"] as const;
const SECONDARY_COUNTRIES = ["TR", "BE", "NL", "ES", "EG", "DE", "FR", "IT", "JP", "CO"] as const;
const VALID_SORTS = new Set<SortKey>(["rank", "avg", "hr", "matches", "wins"]);

function displayNameOf(p: DirectoryPlayer): string {
  return (p.nameEn || p.nameKo || `Player #${p.playerNo}`).trim();
}

function parseUrlParams(sp: URLSearchParams) {
  const rawCountry = sp.get("country");
  const normCountry = rawCountry ? umbFlagCode(rawCountry) : "";
  const country = normCountry && /^[A-Z]{2}$/.test(normCountry) ? normCountry : "ALL";
  const query = sp.get("q")?.trim() ?? "";
  const rawSort = (sp.get("sort")?.trim().toLowerCase() ?? "") as SortKey;
  const sortKey: SortKey = VALID_SORTS.has(rawSort) ? rawSort : "rank";
  const sortDir: SortDir = sortKey === "rank" ? "asc" : "desc";
  const rawCrossover = sp.get("crossover")?.trim().toLowerCase() ?? "";
  const pbaOnly = rawCrossover === "1" || rawCrossover === "true";
  return { country, query, sortKey, sortDir, pbaOnly };
}

export function UmbPlayersDirectory({ rows }: { rows: UmbPlayerDirectoryTuple[] }) {
  const searchParams = useSearchParams();
  const initialFromUrl = parseUrlParams(searchParams);

  const [query, setQuery] = useState(initialFromUrl.query);
  const [country, setCountry] = useState<string>(initialFromUrl.country);
  const [pbaOnly, setPbaOnly] = useState(initialFromUrl.pbaOnly);
  const [sortKey, setSortKey] = useState<SortKey>(initialFromUrl.sortKey);
  const [sortDir, setSortDir] = useState<SortDir>(initialFromUrl.sortDir);
  const [page, setPage] = useState(1);

  const searchKey = searchParams.toString();
  const prevSearchKeyRef = useRef(searchKey);
  useEffect(() => {
    if (prevSearchKeyRef.current === searchKey) return;
    prevSearchKeyRef.current = searchKey;
    const parsed = parseUrlParams(searchParams);
    setCountry(parsed.country);
    setQuery(parsed.query);
    setSortKey(parsed.sortKey);
    setSortDir(parsed.sortDir);
    setPbaOnly(parsed.pbaOnly);
    setPage(1);
  }, [searchKey, searchParams]);

  const players = useMemo<DirectoryPlayer[]>(
    () =>
      rows.map((r) => ({
        playerNo: r[0],
        nameEn: r[1],
        nameKo: r[2],
        nationality: r[3],
        photoUrl: unpackUmbPhotoUrl(r[4]),
        matches: r[5],
        wins: r[6],
        losses: r[7],
        draws: r[8],
        average: r[9],
        bestHighRun: r[10],
        eventsCount: r[11],
        worldRank: r[12],
        worldPoints: r[13],
        pbaMemCode: r[14],
      })),
    [rows],
  );

  const countryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of players) {
      const iso2 = umbFlagCode(p.nationality);
      if (!iso2) continue;
      map.set(iso2, (map.get(iso2) ?? 0) + 1);
    }
    return map;
  }, [players]);

  const allCountries = useMemo(
    () =>
      [...countryCounts.entries()].sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0]);
      }),
    [countryCounts],
  );

  const quickSecondary = useMemo(
    () => SECONDARY_COUNTRIES.filter((c) => (countryCounts.get(c) ?? 0) > 0),
    [countryCounts],
  );

  const crossoverCount = useMemo(
    () => players.filter((p) => Boolean(p.pbaMemCode)).length,
    [players],
  );

  const filteredAndSorted = useMemo(() => {
    const q = query.trim();
    const filtered = players.filter((p) => {
      const iso2 = umbFlagCode(p.nationality);
      if (country !== "ALL" && iso2 !== country) return false;
      if (pbaOnly && !p.pbaMemCode) return false;
      if (q) {
        const hay = [
          p.nameEn,
          p.nameKo,
          p.nationality,
          iso2,
          federationLabel(iso2),
          String(p.playerNo),
        ]
          .filter(Boolean)
          .join(" ");
        if (!matchesSearchTokens(hay, q)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "rank") {
        const ra = a.worldRank ?? Number.MAX_SAFE_INTEGER;
        const rb = b.worldRank ?? Number.MAX_SAFE_INTEGER;
        cmp = ra - rb;
        if (cmp === 0) cmp = (b.average ?? -1) - (a.average ?? -1);
      } else if (sortKey === "avg") {
        // Require a baseline sample only on tie; always keep null averages last
        const aa = a.average ?? -1;
        const ab = b.average ?? -1;
        cmp = aa - ab;
      } else if (sortKey === "hr") {
        cmp = a.bestHighRun - b.bestHighRun;
      } else if (sortKey === "matches") {
        cmp = a.matches - b.matches;
      } else if (sortKey === "wins") {
        cmp = a.wins - b.wins;
      }
      if (cmp === 0) cmp = b.matches - a.matches;
      if (cmp === 0) cmp = displayNameOf(a).localeCompare(displayNameOf(b));
      return sortDir === "asc" ? cmp : -cmp;
    });

    return sorted;
  }, [players, query, country, pbaOnly, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const visible = filteredAndSorted.slice(startIdx, startIdx + PAGE_SIZE);

  const selectSort = (nextKey: SortKey) => {
    setPage(1);
    if (sortKey === nextKey) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(nextKey);
      setSortDir(nextKey === "rank" ? "asc" : "desc");
    }
  };

  const resetFilters = () => {
    setQuery("");
    setCountry("ALL");
    setPbaOnly(false);
    setPage(1);
  };

  const hasActiveFilter = Boolean(query.trim()) || country !== "ALL" || pbaOnly;

  return (
    <Card className="overflow-hidden">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            UMB Player Directory
          </h2>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {grouped(filteredAndSorted.length)}
            {hasActiveFilter ? ` of ${grouped(players.length)}` : ""} players
          </span>
        </div>

        <div className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible" role="group" aria-label="Sort players">
          <span className="shrink-0 text-[11px] font-medium text-muted-foreground">Sort:</span>
          {(
            [
              { id: "rank", label: "World Rank" },
              { id: "avg", label: "Career AVG" },
              { id: "hr", label: "Best HR" },
              { id: "matches", label: "Matches" },
              { id: "wins", label: "Wins" },
            ] as const
          ).map((opt) => {
            const active = sortKey === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => selectSort(opt.id)}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-[28px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 text-[11px] font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{opt.label}</span>
                {active &&
                  (sortDir === "asc" ? (
                    <ArrowUp className="size-3" aria-hidden="true" />
                  ) : (
                    <ArrowDown className="size-3" aria-hidden="true" />
                  ))}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search + Country Select + Quick Chips */}
      <div className="space-y-3 border-b border-border bg-secondary/20 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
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
              placeholder={`Search ${grouped(players.length)} UMB players (e.g. Merckx, Quyet Chien)…`}
              aria-label="Search UMB players"
              className="h-9 w-full rounded-md border border-input bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none sm:h-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
                aria-label="Clear player search"
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <select
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by country"
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus:border-ring focus:outline-none sm:h-8"
          >
            <option value="ALL">All countries ({allCountries.length})</option>
            {allCountries.map(([code, count]) => (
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
              <span className="font-mono text-[10.5px] opacity-80">{crossoverCount}</span>
            </button>
          )}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>

        {/* Highlighted Quick Country Filter Chips */}
        <div
          className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="group"
          aria-label="Quick country filters"
        >
          <button
            type="button"
            onClick={() => {
              setCountry("ALL");
              setPage(1);
            }}
            aria-pressed={country === "ALL"}
            className={cn(
              "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px]",
              country === "ALL"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <span>All</span>
            <span className="font-mono text-[10.5px] opacity-75">{grouped(players.length)}</span>
          </button>

          {PINNED_COUNTRIES.map((code) => {
            const count = countryCounts.get(code) ?? 0;
            const active = country === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setCountry(active ? "ALL" : code);
                  setPage(1);
                }}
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
                <span className="hidden text-[11px] font-medium opacity-85 sm:inline">
                  {federationLabel(code)}
                </span>
                <span className="font-mono text-[10.5px] opacity-80">{count}</span>
              </button>
            );
          })}

          {quickSecondary.length > 0 && (
            <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
          )}

          {quickSecondary.map((code) => {
            const count = countryCounts.get(code) ?? 0;
            const active = country === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setCountry(active ? "ALL" : code);
                  setPage(1);
                }}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[28px]",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <UmbCountryFlag code={code} />
                <span className="font-mono text-[11px]">{code}</span>
                <span className="font-mono text-[10px] opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table */}
      {visible.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title="No players match your filter"
            description="Try searching another name or resetting the country filter."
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
                <tr className="border-b border-border bg-secondary/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th scope="col" className="w-[46px] px-2.5 py-2.5 sm:w-[68px] sm:px-4">
                    <ColSortBtn
                      label="Rank"
                      active={sortKey === "rank"}
                      dir={sortDir}
                      onClick={() => selectSort("rank")}
                    />
                  </th>
                  <th scope="col" className="px-2 py-2.5 sm:px-3">
                    Player
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 sm:table-cell">
                    Nation
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    <ColSortBtn
                      label="AVG"
                      align="right"
                      active={sortKey === "avg"}
                      dir={sortDir}
                      onClick={() => selectSort("avg")}
                    />
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 text-right sm:table-cell">
                    <ColSortBtn
                      label="Best HR"
                      align="right"
                      active={sortKey === "hr"}
                      dir={sortDir}
                      onClick={() => selectSort("hr")}
                    />
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 text-right md:table-cell">
                    <ColSortBtn
                      label="W–L"
                      align="right"
                      active={sortKey === "wins"}
                      dir={sortDir}
                      onClick={() => selectSort("wins")}
                    />
                  </th>
                  <th scope="col" className="hidden px-4 py-2.5 text-right lg:table-cell">
                    <ColSortBtn
                      label="Matches"
                      align="right"
                      active={sortKey === "matches"}
                      dir={sortDir}
                      onClick={() => selectSort("matches")}
                    />
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border/60">
                {visible.map((p) => {
                  const name = displayNameOf(p);
                  const iso2 = umbFlagCode(p.nationality);
                  const winPct =
                    p.matches > 0 ? Math.round((p.wins / p.matches) * 100) : null;

                  return (
                    <tr
                      key={p.playerNo}
                      className="transition-colors hover:bg-accent/40"
                    >
                      <td className="px-2.5 py-2.5 sm:px-4">
                        {p.worldRank ? (
                          <RankBadge rank={p.worldRank} size="sm" />
                        ) : (
                          <span className="font-mono text-xs text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="px-2 py-2.5 sm:px-3">
                        <div className="flex items-center gap-2.5">
                          <Link
                            href={`/umb/players/${p.playerNo}`}
                            prefetch={false}
                            className="shrink-0 hover:no-underline"
                            tabIndex={-1}
                            aria-hidden="true"
                          >
                            <UmbPlayerAvatar photoUrl={p.photoUrl} name={name} size="sm" />
                          </Link>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`/umb/players/${p.playerNo}`}
                                prefetch={false}
                                className="truncate font-semibold text-foreground hover:text-[var(--pba)] hover:underline"
                              >
                                {name}
                              </Link>
                              {p.pbaMemCode && (
                                <Link
                                  href={`/players/${encodeURIComponent(p.pbaMemCode)}`}
                                  prefetch={false}
                                  className="inline-flex shrink-0 items-center rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--pba)] transition-colors hover:bg-[var(--pba)]/20 hover:no-underline"
                                  title="Open PBA Tour profile"
                                >
                                  PBA ↗
                                </Link>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                              <span className="inline-flex items-center gap-1 sm:hidden">
                                <UmbCountryFlag code={iso2} />
                                <span className="font-mono">{iso2 || p.nationality}</span>
                              </span>
                              {p.nameKo && p.nameKo !== name && (
                                <span className="truncate">{p.nameKo}</span>
                              )}
                              {p.worldPoints !== null && (
                                <span className="font-mono tabular-nums">
                                  {grouped(p.worldPoints)} pts
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="hidden px-3 py-2.5 sm:table-cell">
                        {iso2 ? (
                          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                            <UmbCountryFlag code={iso2} />
                            <span className="font-mono font-semibold text-foreground">{iso2}</span>
                            <span className="hidden xl:inline">{federationLabel(iso2)}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="px-3 py-2.5 text-right font-mono text-sm font-semibold tabular-nums text-foreground">
                        {formatAvg(p.average)}
                      </td>

                      <td className="hidden px-3 py-2.5 text-right font-mono text-sm tabular-nums text-foreground sm:table-cell">
                        {p.bestHighRun > 0 ? p.bestHighRun : "—"}
                      </td>

                      <td className="hidden px-3 py-2.5 text-right font-mono text-xs tabular-nums md:table-cell">
                        <span className="font-semibold text-foreground">
                          {p.wins}–{p.losses}
                          {p.draws > 0 ? `–${p.draws}` : ""}
                        </span>
                        {winPct !== null && (
                          <span className="ml-1.5 text-muted-foreground">({winPct}%)</span>
                        )}
                      </td>

                      <td className="hidden px-4 py-2.5 text-right font-mono text-xs tabular-nums text-muted-foreground lg:table-cell">
                        <span className="font-medium text-foreground">{p.matches}</span>
                        <span className="ml-1">({p.eventsCount} ev)</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-secondary/30 px-4 py-3 text-xs sm:px-5">
            <span className="font-mono tabular-nums text-muted-foreground">
              Showing {grouped(startIdx + 1)}–{grouped(Math.min(startIdx + PAGE_SIZE, filteredAndSorted.length))} of{" "}
              {grouped(filteredAndSorted.length)}
            </span>

            {pageCount > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  Prev
                </button>
                <span className="px-2 font-mono tabular-nums text-muted-foreground">
                  {safePage} / {pageCount}
                </span>
                <button
                  type="button"
                  disabled={safePage >= pageCount}
                  onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Next
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

function ColSortBtn({
  label,
  active,
  dir,
  align = "left",
  onClick,
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  align?: "left" | "right";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1 uppercase tracking-wider transition-colors hover:text-foreground",
        align === "right" && "ml-auto justify-end",
        active && "text-foreground",
      )}
    >
      <span>{label}</span>
      {!active ? (
        <ArrowUpDown className="size-3 opacity-45" aria-hidden="true" />
      ) : dir === "asc" ? (
        <ArrowUp className="size-3" aria-hidden="true" />
      ) : (
        <ArrowDown className="size-3" aria-hidden="true" />
      )}
    </button>
  );
}
