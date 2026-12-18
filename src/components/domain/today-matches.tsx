"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Radio, Search, X } from "lucide-react";
import { cn } from "@/components/ui/primitives";
import { Badge } from "@/components/ui/badge";
import { KickoffTime, TimeModeToggle } from "@/components/site/kickoff-time";
import type { MatchState } from "@/lib/pba/matches-on-day";
import { circuitTone } from "@/lib/circuit-tone";
import { flagClass } from "@/lib/flag";
import { matchesPlayerQuery } from "@/lib/player-search";

export interface TodayMatchEventSummary {
  id: string;
  title: string;
  league: string;
}

export interface TodayMatchItem {
  key: string;
  state: MatchState;
  home: string;
  away: string;
  homeAliases?: string[];
  awayAliases?: string[];
  homeMemCode: string | null;
  awayMemCode: string | null;
  homeNation?: string | null;
  awayNation?: string | null;
  homeSets: number | null;
  awaySets: number | null;
  homeWon: boolean;
  awayWon: boolean;
  homeAverage: number | null;
  awayAverage: number | null;
  homeHighRun: number | null;
  awayHighRun: number | null;
  clock: string | null;
  round: string;
  href: string | null;
  isPointsFormat?: boolean;
  eventId: string | null;
}

export interface TodayMatchesBoard {
  day: string;
  partial: boolean;
  events: TodayMatchEventSummary[];
  matches: TodayMatchItem[];
}

const ISO3_TO_ISO2: Record<string, string> = {
  KOR: "KR",
  VIE: "VN",
  VNM: "VN",
  ESP: "ES",
  TUR: "TR",
  BEL: "BE",
  GRE: "GR",
  GRC: "GR",
  COL: "CO",
  NED: "NL",
  NLD: "NL",
  JPN: "JP",
  AUT: "AT",
  FRA: "FR",
  GER: "DE",
  DEU: "DE",
  USA: "US",
  DEN: "DK",
  DNK: "DK",
  EGY: "EG",
  ITA: "IT",
  POR: "PT",
  PRT: "PT",
  SWE: "SE",
  MEX: "MX",
  CHN: "CN",
  ECU: "EC",
  PER: "PE",
  CAM: "KH",
  KHM: "KH",
  GBR: "GB",
  UK: "GB",
  TPE: "TW",
  TWN: "TW",
  BRA: "BR",
  ARG: "AR",
  SUI: "CH",
  CHE: "CH",
  POL: "PL",
  CZE: "CZ",
  ROU: "RO",
  HUN: "HU",
  THA: "TH",
  MAS: "MY",
  MYS: "MY",
  PHI: "PH",
  PHL: "PH",
  AUS: "AU",
  CAN: "CA",
};

const COUNTRY_NAME: Record<string, string> = {
  VN: "Vietnam",
  KR: "Korea",
  ES: "Spain",
  TR: "Turkey",
  BE: "Belgium",
  NL: "Netherlands",
  JP: "Japan",
  CO: "Colombia",
  GR: "Greece",
  KH: "Cambodia",
  FR: "France",
  DE: "Germany",
  IT: "Italy",
  EG: "Egypt",
  AT: "Austria",
  PT: "Portugal",
  US: "USA",
  DK: "Denmark",
  SE: "Sweden",
  MX: "Mexico",
  CN: "China",
  EC: "Ecuador",
  PE: "Peru",
  GB: "Great Britain",
  TW: "Chinese Taipei",
  BR: "Brazil",
  AR: "Argentina",
  CH: "Switzerland",
  PL: "Poland",
  CZ: "Czechia",
  RO: "Romania",
  HU: "Hungary",
  TH: "Thailand",
  MY: "Malaysia",
  PH: "Philippines",
  AU: "Australia",
  CA: "Canada",
};

function toIso2(code: string | null | undefined): string | null {
  const upper = (code ?? "").trim().toUpperCase();
  if (!upper || upper === "—" || upper === "-") return null;
  if (ISO3_TO_ISO2[upper]) return ISO3_TO_ISO2[upper];
  if (/^[A-Z]{2}$/.test(upper)) return upper;
  return null;
}

function countryLabel(iso2: string): string {
  return COUNTRY_NAME[iso2] ?? iso2;
}

function shortCircuitTag(code: string | null | undefined): string {
  const upper = (code ?? "").trim().toUpperCase();
  if (upper === "PBA1") return "PBA";
  if (upper === "LPBA1") return "LPBA";
  if (upper === "PBA2") return "DRM";
  if (upper === "PBA3") return "CHL";
  if (upper === "TLG") return "TLG";
  return upper || "—";
}

export function TodayMatches({
  board,
  className,
  showTimeToggle = false,
}: {
  board: TodayMatchesBoard;
  className?: string;
  showTimeToggle?: boolean;
}) {
  const [selectedCountry, setSelectedCountry] = useState<string>("ALL");
  const [query, setQuery] = useState("");

  const countryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const match of board.matches) {
      const seen = new Set<string>();
      const h = toIso2(match.homeNation);
      const a = toIso2(match.awayNation);
      if (h) seen.add(h);
      if (a) seen.add(a);
      for (const code of seen) {
        counts.set(code, (counts.get(code) ?? 0) + 1);
      }
    }
    const pinned = ["VN", "KR"];
    return [...counts.entries()].sort(([codeA, countA], [codeB, countB]) => {
      const pinA = pinned.indexOf(codeA);
      const pinB = pinned.indexOf(codeB);
      if (pinA !== -1 || pinB !== -1) {
        if (pinA === -1) return 1;
        if (pinB === -1) return -1;
        return pinA - pinB;
      }
      if (countB !== countA) return countB - countA;
      return codeA.localeCompare(codeB);
    });
  }, [board.matches]);

  const activeCountry =
    selectedCountry !== "ALL" && countryCounts.some(([code]) => code === selectedCountry)
      ? selectedCountry
      : "ALL";

  const filteredMatches = useMemo(() => {
    const trimmed = query.trim();
    return board.matches.filter((match) => {
      const hIso = toIso2(match.homeNation);
      const aIso = toIso2(match.awayNation);
      if (activeCountry !== "ALL" && hIso !== activeCountry && aIso !== activeCountry) {
        return false;
      }
      if (!trimmed) return true;
      const candidates = [
        match.home,
        match.away,
        ...(match.homeAliases ?? []),
        ...(match.awayAliases ?? []),
      ];
      const extra = [
        match.round,
        hIso ?? "",
        hIso ? countryLabel(hIso) : "",
        aIso ?? "",
        aIso ? countryLabel(aIso) : "",
      ].join(" ");
      return matchesPlayerQuery(trimmed, candidates, extra);
    });
  }, [board.matches, activeCountry, query]);

  if (board.matches.length === 0) {
    return (
      <div className={cn("px-4 py-6 text-center", className)}>
        <p className="text-[13px] font-medium text-foreground">
          {board.partial
            ? "Live match feed did not respond completely for this date."
            : "No matches recorded for this date."}
        </p>
        {board.events.length > 0 && (
          <p className="mt-1.5 text-[12px] text-muted-foreground">
            Active event:{" "}
            <Link
              prefetch={false}
              href={`/schedule/${board.events[0].id}`}
              className="font-semibold text-[var(--pba)] hover:underline"
            >
              {board.events[0].title}
            </Link>
            {board.events.length > 1 ? ` (+${board.events.length - 1} more)` : ""}
          </p>
        )}
      </div>
    );
  }

  const groups: {
    key: string;
    event: TodayMatchEventSummary | null;
    matches: TodayMatchItem[];
  }[] = [];

  for (const match of filteredMatches) {
    const key = match.eventId ?? "other";
    const bucket = groups.find((g) => g.key === key);
    if (bucket) bucket.matches.push(match);
    else groups.push({ key, event: board.events.find(event => event.id === key) ?? null, matches: [match] });
  }

  const hasFilters = activeCountry !== "ALL" || query.trim().length > 0;

  return (
    <div className={className}>
      <div className="space-y-2.5 border-b border-border bg-secondary/25 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search player or country…"
              aria-label="Filter matches by player or country"
              className="h-9 w-full rounded-md border border-border bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          {showTimeToggle && <TimeModeToggle compact />}
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSelectedCountry("ALL");
                setQuery("");
              }}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-md border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:h-8"
            >
              Reset ({filteredMatches.length}/{board.matches.length})
            </button>
          )}
        </div>

        {countryCounts.length > 0 && (
          <div
            className="no-scrollbar mask-fade-r flex items-center gap-1.5 overflow-x-auto pr-4"
            role="group"
            aria-label="Filter matches by country"
          >
            <button
              type="button"
              onClick={() => setSelectedCountry("ALL")}
              aria-pressed={activeCountry === "ALL"}
              className={cn(
                "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px] sm:text-[11px]",
                activeCountry === "ALL"
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <span>All</span>
              <span
                className={cn(
                  "mono text-[10.5px]",
                  activeCountry === "ALL" ? "text-background/85" : "text-muted-foreground",
                )}
              >
                {board.matches.length}
              </span>
            </button>
            {countryCounts.map(([iso2, count]) => {
              const selected = activeCountry === iso2;
              const pinned = iso2 === "VN" || iso2 === "KR";
              return (
                <button
                  key={iso2}
                  type="button"
                  onClick={() => setSelectedCountry((prev) => (prev === iso2 ? "ALL" : iso2))}
                  aria-pressed={selected}
                  title={`Filter ${countryLabel(iso2)} players`}
                  className={cn(
                    "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px] sm:text-[11px]",
                    selected
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  <i className={flagClass(iso2)} aria-hidden="true" />
                  <span className="mono font-semibold">{iso2}</span>
                  {pinned && <span className="hidden sm:inline">{countryLabel(iso2)}</span>}
                  <span
                    className={cn(
                      "mono text-[10.5px]",
                      selected ? "text-background/85" : "text-muted-foreground",
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {groups.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-[13px] font-medium text-foreground">No matches match your filter.</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Try clearing the player search or switching back to all countries.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {groups.map((group) => (
            <section key={group.key}>
              {group.event && (
                <header className="flex items-center justify-between gap-2 border-b border-border bg-secondary/60 px-3.5 py-2">
                  <Link
                    prefetch={false}
                    href={`/schedule/${group.event.id}`}
                    className="flex min-w-0 items-center gap-2 transition-colors hover:text-[var(--pba)]"
                  >
                    <span
                      className={cn(
                        "shrink-0 rounded-[4px] border px-1.5 py-[1px] text-[9.5px] font-bold uppercase tracking-[0.06em]",
                        circuitTone(group.event.league).badge,
                      )}
                    >
                      {shortCircuitTag(group.event.league)}
                    </span>
                    <span className="truncate text-[12px] font-bold text-foreground hover:text-[var(--pba)]">
                      {group.event.title}
                    </span>
                  </Link>
                  <span className="tnum shrink-0 text-[10.5px] font-semibold text-muted-foreground">
                    {group.matches.length}
                  </span>
                </header>
              )}
              <ul className="divide-y divide-border/70">
                {group.matches.map((match) => (
                  <MatchLine
                    key={match.key}
                    match={match}
                    day={board.day}
                    highlightCountry={activeCountry !== "ALL" ? activeCountry : null}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function MatchLine({
  match,
  day,
  highlightCountry,
}: {
  match: TodayMatchItem;
  day: string;
  highlightCountry: string | null;
}) {
  const drawn = match.homeWon && match.awayWon;
  const upcoming = match.state !== "final";
  const homeIso = toIso2(match.homeNation);
  const awayIso = toIso2(match.awayNation);
  const body = (
    <>
      <span className="flex w-[64px] shrink-0 flex-col items-start gap-0.5">
        {match.state === "live" ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
            <Radio className="size-3" />
            Live
          </span>
        ) : match.state === "final" ? (
          <span className="mono text-xs font-semibold leading-none text-foreground">FT</span>
        ) : (
          <span className="text-[11px] font-semibold leading-none text-muted-foreground">
            Scheduled
          </span>
        )}
        <span className="truncate text-[11px] font-medium text-muted-foreground">
          {shortRound(match.round)}
        </span>
      </span>

      <span className="min-w-0 flex-1 space-y-1">
        <SideRow
          name={match.home}
          nation={homeIso}
          highlighted={Boolean(highlightCountry && homeIso === highlightCountry)}
          won={match.homeWon && !drawn}
          dim={!upcoming && !match.homeWon && !drawn}
          average={upcoming ? null : match.homeAverage}
          highRun={upcoming ? null : match.homeHighRun}
          sideIndex={0}
        />
        <span className="sr-only"> vs </span>
        <SideRow
          name={match.away}
          nation={awayIso}
          highlighted={Boolean(highlightCountry && awayIso === highlightCountry)}
          won={match.awayWon && !drawn}
          dim={!upcoming && !match.awayWon && !drawn}
          average={upcoming ? null : match.awayAverage}
          highRun={upcoming ? null : match.awayHighRun}
          sideIndex={1}
        />
      </span>

      {match.state === "next" ? (
        <Badge variant="outline" className="mono shrink-0 text-[11px]">
          {match.clock ? <KickoffTime clock={match.clock} date={day} /> : "TBA"}
        </Badge>
      ) : (
        <span className="flex shrink-0 items-center gap-1.5">
          {!upcoming &&
            !match.isPointsFormat &&
            match.homeSets !== null &&
            match.awaySets !== null &&
            match.homeSets === 2 &&
            match.awaySets === 2 && (
              <span
                title="Decided by sudden-death shootout (2–2 tie)"
                className="rounded bg-amber-500/15 px-1 py-0.5 font-mono text-[9.5px] font-semibold uppercase text-amber-800 dark:text-amber-300"
              >
                SO
              </span>
            )}
          <span
            title={match.isPointsFormat ? "Points format match" : undefined}
            className="flex min-w-[36px] flex-col items-end justify-center gap-1"
          >
            <ScoreCell value={match.homeSets} won={match.homeWon} points={match.isPointsFormat} />
            <ScoreCell value={match.awaySets} won={match.awayWon} points={match.isPointsFormat} />
          </span>
        </span>
      )}
    </>
  );

  return (
    <li>
      {match.href ? (
        <Link
          prefetch={false}
          href={match.href}
          className="row-hover flex items-center gap-3 px-3.5 py-2.5"
        >
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-3.5 py-2.5">{body}</div>
      )}
    </li>
  );
}

function ScoreCell({
  value,
  won,
  points = false,
}: {
  value: number | null;
  won: boolean;
  points?: boolean;
}) {
  return (
    <span
      className={cn(
        "score-cell flex h-[18px] items-center text-[14px]",
        value === null
          ? "text-muted-foreground"
          : won
            ? "font-bold text-emerald-700 dark:text-emerald-400"
            : "text-muted-foreground",
      )}
    >
      {value !== null ? (
        <>
          {value}
          {points && <span className="ml-0.5 text-[10px] font-normal text-muted-foreground">p</span>}
        </>
      ) : (
        "–"
      )}
    </span>
  );
}

function SideRow({
  name,
  nation,
  highlighted = false,
  won,
  dim,
  average,
  highRun,
  sideIndex = 0,
}: {
  name: string;
  nation: string | null;
  highlighted?: boolean;
  won: boolean;
  dim: boolean;
  average: number | null;
  highRun: number | null;
  sideIndex?: number;
}) {
  return (
    <span className="flex h-[20px] items-center gap-2">
      <i className={sideIndex === 0 ? "ball w" : "ball y"} aria-hidden="true" />
      {nation && <i className={flagClass(nation)} aria-hidden="true" />}
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[13px] leading-none",
          highlighted
            ? "font-semibold text-[var(--pba)]"
            : won
              ? "font-bold text-foreground"
              : dim
                ? "text-muted-foreground"
                : "font-medium text-foreground",
        )}
      >
        {name}
      </span>
      {average !== null && (
        <span className="tnum hidden shrink-0 text-[11px] text-muted-foreground sm:inline">
          <abbr title="Points per inning (Average)" className="cursor-help no-underline">
            AVG
          </abbr>{" "}
          {average.toFixed(3)}
          {highRun !== null ? (
            <>
              {" · "}
              <abbr title="Highest consecutive scoring run" className="cursor-help no-underline">
                HR
              </abbr>{" "}
              {highRun}
            </>
          ) : null}
        </span>
      )}
    </span>
  );
}

function shortRound(round: string): string {
  const map: Record<string, string> = {
    Final: "Final",
    "Semi-final": "SF",
    "Quarter-final": "QF",
    "Round of 128": "R128",
    "Round of 256": "R256",
    "Round of 512": "R512",
    Qualifying: "Q",
    "Round of 64": "R64",
    "Round of 32": "R32",
    "Round of 16": "R16",
    "Team League": "TLG",
  };
  return map[round] ?? round;
}
