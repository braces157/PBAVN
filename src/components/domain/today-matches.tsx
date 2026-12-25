"use client";

import Link from "@/components/ui/link";
import { useMemo, useState } from "react";
import { cn } from "@/components/ui/primitives";
import { circuitTone } from "@/lib/circuit-tone";
import { matchesPlayerQuery } from "@/lib/player-search";
import { countryCounts as countCountries, countryLabel, groupTodayMatches, toIso2, type TodayMatchesBoard } from "./today-match-model";
import { TodayMatchFilters } from "./today-match-filters";
import { MatchLine } from "./today-match-line";
import { leagueShort } from "@/lib/normalize/leagues";

export type { TodayMatchEventSummary, TodayMatchItem, TodayMatchesBoard } from "./today-match-model";

export function TodayMatches({
  board,
  className,
}: {
  board: TodayMatchesBoard;
  className?: string;
}) {
  const [selectedCountry, setSelectedCountry] = useState<string>("ALL");
  const [query, setQuery] = useState("");

  const countryCounts = useMemo(() => countCountries(board.matches), [board.matches]);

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
        <p className="text-[14px] font-medium text-foreground">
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

  const groups = groupTodayMatches(filteredMatches, board.events);

  return (
    <div className={className}>
      <TodayMatchFilters
        query={query}
        setQuery={setQuery}
        activeCountry={activeCountry}
        setSelectedCountry={setSelectedCountry}
        countryCounts={countryCounts}
        total={board.matches.length}
        visible={filteredMatches.length}
      />

      {groups.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-[14px] font-medium text-foreground">No matches match your filter.</p>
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
                        "shrink-0 rounded-[4px] border px-1.5 py-[1px] text-[12px] font-bold uppercase tracking-[0.06em]",
                        circuitTone(group.event.league).badge,
                      )}
                    >
                      {leagueShort(group.event.league.trim().toUpperCase())}
                    </span>
                    <span className="truncate text-[12px] font-bold text-foreground hover:text-[var(--pba)]">
                      {group.event.title}
                    </span>
                  </Link>
                  <span className="tnum shrink-0 text-[12px] font-semibold text-muted-foreground">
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
