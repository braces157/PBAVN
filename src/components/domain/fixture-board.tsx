"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDownUp, Clock, X } from "lucide-react";
import { EmptyState, cn } from "@/components/ui/primitives";
import { useTimeMode } from "@/lib/prefs";
import { fixtureLeaguePoints, groupFixturesByMatchday } from "@/lib/team-fixtures";
import type { TeamFixture } from "@/lib/pba/team-matches-parse";
import { ClubLogo, MatchdaySection, type FixtureClub } from "./fixture-board-section";

export type { FixtureClub };

export function FixtureBoard({
  fixtures,
  clubs,
  season,
  round,
  today,
  initialClub = "",
  hideClubFilter = false,
  clearClubHref,
  emptyTitle = "No fixtures match this filter",
  emptyDescription = "Try switching Matchday or clearing the club filter.",
}: {
  fixtures: TeamFixture[];
  clubs?: Record<string, FixtureClub>;
  season?: string;
  round?: string;
  today?: string;
  initialClub?: string;
  hideClubFilter?: boolean;
  clearClubHref?: string;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const { timeMode, hydrated, toggleTimeMode } = useTimeMode();
  const [selectedDay, setSelectedDay] = useState<string>("all");
  const [selectedClub, setSelectedClub] = useState<string>(initialClub);
  const [order, setOrder] = useState<"smart" | "asc" | "desc">("smart");

  const clubInfo = (code: string | null, fallback: string): FixtureClub => {
    const known = code ? clubs?.[code] : undefined;
    return known ?? { name: fallback, shortName: fallback, logo: null };
  };

  // Canonical list of all matchdays in the round (for the Day 1..9 quick-jump bar).
  const allMatchdays = useMemo(
    () => groupFixturesByMatchday(fixtures, { order: "asc", today }),
    [fixtures, today],
  );
  const datedDays = useMemo(() => allMatchdays.filter((g) => g.key !== "tbd"), [allMatchdays]);

  // Available clubs sorted alphabetically for the club filter dropdown.
  const clubOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const f of fixtures) {
      if (f.home.clubCode) {
        const info = clubInfo(f.home.clubCode, f.home.name);
        seen.set(f.home.clubCode, info.shortName || info.name);
      }
      if (f.away.clubCode) {
        const info = clubInfo(f.away.clubCode, f.away.name);
        seen.set(f.away.clubCode, info.shortName || info.name);
      }
    }
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixtures, clubs]);

  // Apply club filter first, then group with canonical day numbers preserved.
  const clubFiltered = useMemo(() => {
    if (!selectedClub) return fixtures;
    return fixtures.filter(
      (f) => f.home.clubCode === selectedClub || f.away.clubCode === selectedClub,
    );
  }, [fixtures, selectedClub]);

  const groups = useMemo(() => {
    const grouped = groupFixturesByMatchday(clubFiltered, {
      allRoundFixtures: fixtures,
      order,
      today,
    });
    if (selectedDay === "all") return grouped;
    return grouped.filter((g) => g.key === selectedDay);
  }, [clubFiltered, fixtures, order, selectedDay, today]);

  // Club record summary strip when a single club is selected.
  const clubSummary = useMemo(() => {
    if (!selectedClub) return null;
    const info = clubInfo(selectedClub, selectedClub);
    let played = 0;
    let wins = 0;
    let losses = 0;
    let pts = 0;
    let setsFor = 0;
    let setsAgainst = 0;
    for (const f of clubFiltered) {
      if (!f.played) continue;
      played += 1;
      const isHome = f.home.clubCode === selectedClub;
      const own = isHome ? f.home : f.away;
      const opp = isHome ? f.away : f.home;
      if (own.won) wins += 1;
      else if (opp.won) losses += 1;
      setsFor += own.sets ?? 0;
      setsAgainst += opp.sets ?? 0;
      const lp = fixtureLeaguePoints(f);
      if (lp) pts += isHome ? lp.homePts : lp.awayPts;
    }
    return { info, played, wins, losses, pts, setsFor, setsAgainst, total: clubFiltered.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClub, clubFiltered, clubs]);

  const isChronoAsc =
    order === "asc" ||
    (order === "smart" && !allMatchdays.some((g) => g.upcomingCount > 0 && g.playedCount > 0));
  const visibleCount = groups.reduce((acc, g) => acc + g.rows.length, 0);

  if (fixtures.length === 0) {
    return <EmptyState className="border-0" title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div>
      {/* Matchday & Club control bar */}
      <div className="border-b border-border/70 bg-secondary/25 px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {datedDays.length > 1 ? (
            <div
              className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none]"
              role="tablist"
              aria-label="Filter by matchday"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedDay === "all"}
                onClick={() => setSelectedDay("all")}
                className={cn(
                  "inline-flex min-h-[38px] shrink-0 items-center rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:h-7 sm:min-h-0 sm:py-1",
                  selectedDay === "all"
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                All days
              </button>
              {datedDays.map((g) => {
                const isActive = selectedDay === g.key;
                const isToday = g.key === today;
                return (
                  <button
                    key={g.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    title={`Day ${g.dayNumber} · ${g.dateLabel} (${g.rows.length} matches)`}
                    onClick={() => setSelectedDay(g.key)}
                    className={cn(
                      "inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono text-xs font-medium tabular-nums transition-colors sm:h-7 sm:min-h-0 sm:min-w-0 sm:px-2 sm:py-1 sm:text-[11.5px]",
                      isActive
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    {isToday && (
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          isActive ? "bg-red-400" : "bg-red-500",
                        )}
                        aria-hidden="true"
                      />
                    )}
                    <span>D{g.dayNumber}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-xs font-medium text-muted-foreground">
              {visibleCount} {visibleCount === 1 ? "fixture" : "fixtures"}
            </span>
          )}

          {/* Right controls: club selector, sort order, timezone */}
          <div className="flex flex-wrap items-center gap-1.5">
            {!hideClubFilter && clubOptions.length > 1 && (
              <label className="relative inline-flex items-center">
                <span className="sr-only">Filter by club</span>
                <select
                  value={selectedClub}
                  onChange={(e) => setSelectedClub(e.target.value)}
                  className="min-h-[38px] max-w-[185px] rounded-md border border-border bg-background px-2.5 pr-6 text-xs font-medium text-foreground outline-none transition-colors hover:border-foreground/30 focus:border-foreground/50 sm:h-7 sm:min-h-0 sm:px-2"
                >
                  <option value="">All clubs ({clubOptions.length})</option>
                  {clubOptions.map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {datedDays.length > 1 && selectedDay === "all" && (
              <button
                type="button"
                onClick={() => setOrder(isChronoAsc ? "desc" : "asc")}
                title={isChronoAsc ? "Switch to latest matchday first" : "Switch to Day 1 first"}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:h-7 sm:min-h-0 sm:px-2 sm:text-[11.5px]"
              >
                <ArrowDownUp className="h-3 w-3" aria-hidden="true" />
                <span>{isChronoAsc ? "Day 1 → " + datedDays.length : "Latest first"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTimeMode}
              title="Toggle kickoff times between your local timezone and Korea Standard Time (KST)"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-border bg-background px-2.5 font-mono text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:h-7 sm:min-h-0 sm:px-2 sm:text-[11px]"
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>{hydrated && timeMode === "local" ? "Local" : "KST"}</span>
            </button>
          </div>
        </div>

        {/* Active club record bar */}
        {clubSummary && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <ClubLogo
                src={clubSummary.info.logo}
                name={clubSummary.info.name}
                className="h-5 w-5"
              />
              <span className="truncate font-semibold text-foreground">{clubSummary.info.name}</span>
              <span className="text-border">·</span>
              <span className="font-mono text-[11.5px] tabular-nums text-muted-foreground">
                <strong className="font-semibold text-foreground">{clubSummary.wins}W–{clubSummary.losses}L</strong>
                {" · "}
                {clubSummary.pts} pts
                {" · "}
                {clubSummary.setsFor}–{clubSummary.setsAgainst} sets
              </span>
            </div>
            {hideClubFilter && clearClubHref ? (
              <Link
                prefetch={false}
                href={clearClubHref}
                scroll={false}
                onClick={() => setSelectedDay("all")}
                className="inline-flex min-h-[38px] items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:no-underline sm:min-h-0 sm:text-[11.5px]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                Clear filter
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSelectedClub("");
                  setSelectedDay("all");
                }}
                className="inline-flex min-h-[38px] items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:min-h-0 sm:text-[11.5px]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                Clear filter
              </button>
            )}
          </div>
        )}
      </div>

      {/* Matchday sections */}
      {groups.length === 0 ? (
        <EmptyState className="border-0" title={emptyTitle} description={emptyDescription} />
      ) : (
        <div>
          {groups.map((group) => (
            <MatchdaySection
              key={group.key}
              group={group}
              today={today}
              season={season}
              round={round}
              timeMode={timeMode}
              hydrated={hydrated}
              focusClubCode={selectedClub}
              clubInfo={clubInfo}
            />
          ))}
        </div>
      )}

      {/* Subtle footer legend for scoring */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-secondary/15 px-4 py-2 text-[11px] text-muted-foreground">
        <span>
          7-set team matches · 4–0/4–1/4–2 = 3–0 pts · 4–3 = 2–1 pts · Click any match for set-by-set bouts
        </span>
        <span className="font-mono tabular-nums">
          {visibleCount} of {fixtures.length} shown
        </span>
      </div>
    </div>
  );
}
