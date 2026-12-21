import { useUmbLiveFeed } from "./use-umb-live-feed";
import { liveDraw, overlayLiveDraw } from "./umb-live-board-model";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { UmbLiveStream, UmbLiveTable } from "@/lib/umb/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, cn } from "@/components/ui/primitives";
import { UmbCountryFlag } from "./umb-media";
import { useUmbTzMode } from "./umb-time";
import {
  compareUmbMatchesSchedule,
  federationLabel,
  formatInstantInTimeZone,
  formatZonedDayHeader,
  isMatchFinished,
  isMatchLive,
  isPlayerTbd,
  parseUmbKickoffDate,
  shiftCalendarDay,
  shortZoneBadge,
  umbFlagCode,
} from "./umb-format";
import { countryIndex, PINNED_COUNTRIES } from "./umb-country-index";
import { ScheduleMatchListItem } from "./umb-live-schedule-row";

type StatusFilter = "all" | "live" | "scheduled" | "finished";

export function LiveSchedule({
  live, zone, activeTables, officialStreams, countryFilter, setCountryFilter,
  fullScheduleHref, pbaCodeByPlayerKey,
}: {
  live: ReturnType<typeof useUmbLiveFeed>;
  zone: ReturnType<typeof useUmbTzMode>;
  activeTables: UmbLiveTable[];
  officialStreams: UmbLiveStream[];
  countryFilter: string;
  setCountryFilter: (country: string) => void;
  fullScheduleHref: string;
  pbaCodeByPlayerKey: Record<string, string>;
}) {
  const { feed, nowMs, fetchFeed } = live;
  const { mode, hydrated, targetTimeZone } = zone;
  const activeTournament = feed.activeTournament;
  const venueTimeZone = activeTournament?.venueTimeZone ?? null;
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedDay, setSelectedDay] = useState<string>("auto");
  const lastZonedDayRef = useRef<string | null>(null);

  const draw = liveDraw(feed);
  const { schedulePool, activeTableByMatchNo } = useMemo(
    () => overlayLiveDraw(draw, activeTables), [draw, activeTables],
  );

  const zonedToday = useMemo(() => {
    const ref = new Date(nowMs ?? (Date.parse(feed.fetchedAt) || 0));
    const today = formatInstantInTimeZone(ref, targetTimeZone).isoDay;
    return {
      today,
      tomorrow: shiftCalendarDay(today, 1),
      yesterday: shiftCalendarDay(today, -1),
    };
  }, [nowMs, feed.fetchedAt, targetTimeZone]);

  // If the tab stays open across local midnight, refresh the full schedule automatically.
  useEffect(() => {
    if (!hydrated) return;
    if (lastZonedDayRef.current && lastZonedDayRef.current !== zonedToday.today) {
      void fetchFeed({ includeSchedule: true });
    }
    lastZonedDayRef.current = zonedToday.today;
  }, [hydrated, zonedToday.today, fetchFeed]);

  const matchDayByNo = useMemo(() => {
    const map = new Map<number, string>();
    for (const m of schedulePool) {
      const dt = parseUmbKickoffDate(m.kickoffIso, m.datetime);
      map.set(m.matchNo, dt ? formatInstantInTimeZone(dt, targetTimeZone).isoDay : "tba");
    }
    return map;
  }, [schedulePool, targetTimeZone]);

  const { matchCounts: countryCounts, secondaryCountries } = useMemo(
    () => countryIndex(schedulePool, 6), [schedulePool],
  );

  const countryFilteredPool = useMemo(() => {
    if (countryFilter === "ALL") return schedulePool;
    return schedulePool.filter((m) =>
      m.players.some((p) => !isPlayerTbd(p) && umbFlagCode(p.nationality) === countryFilter),
    );
  }, [schedulePool, countryFilter]);

  const dayTabs = useMemo(() => {
    const allDays = new Set<string>();
    for (const m of schedulePool) {
      const d = matchDayByNo.get(m.matchNo);
      if (d && d !== "tba") allDays.add(d);
    }
    const countsByDay = new Map<string, number>();
    const liveByDay = new Map<string, number>();
    for (const m of countryFilteredPool) {
      const d = matchDayByNo.get(m.matchNo) ?? "tba";
      countsByDay.set(d, (countsByDay.get(d) ?? 0) + 1);
      if (isMatchLive(m)) {
        liveByDay.set(d, (liveByDay.get(d) ?? 0) + 1);
      }
    }
    return [...allDays]
      .sort()
      .map((isoDay) => ({
        isoDay,
        count: countsByDay.get(isoDay) ?? 0,
        liveCount: liveByDay.get(isoDay) ?? 0,
        header: formatZonedDayHeader(
          isoDay,
          zonedToday.today,
          zonedToday.tomorrow,
          zonedToday.yesterday,
        ),
      }));
  }, [schedulePool, countryFilteredPool, matchDayByNo, zonedToday]);

  // Smart default day: Today if it has live matches, else any day with live matches,
  // else Today if it has matches, else earliest upcoming day >= today, else "all".
  const defaultDay = useMemo(() => {
    const todayLive = dayTabs.find((d) => d.isoDay === zonedToday.today && d.liveCount > 0);
    if (todayLive) return todayLive.isoDay;
    const anyLive = dayTabs.find((d) => d.liveCount > 0);
    if (anyLive) return anyLive.isoDay;
    const todayTab = dayTabs.find((d) => d.isoDay === zonedToday.today && d.count > 0);
    if (todayTab) return todayTab.isoDay;
    const nextUpcoming = dayTabs.find((d) => d.isoDay >= zonedToday.today && d.count > 0);
    if (nextUpcoming) return nextUpcoming.isoDay;
    return "all";
  }, [dayTabs, zonedToday.today]);

  const effectiveDay =
    selectedDay === "auto"
      ? defaultDay
      : selectedDay === "all" || dayTabs.some((d) => d.isoDay === selectedDay)
        ? selectedDay
        : defaultDay;

  const dayScopedMatches = useMemo(() => {
    if (effectiveDay === "all") return countryFilteredPool;
    return countryFilteredPool.filter((m) => matchDayByNo.get(m.matchNo) === effectiveDay);
  }, [countryFilteredPool, effectiveDay, matchDayByNo]);

  const statusCounts = useMemo(() => {
    let live = 0;
    let finished = 0;
    let scheduled = 0;
    for (const m of dayScopedMatches) {
      if (isMatchLive(m)) live += 1;
      else if (isMatchFinished(m)) finished += 1;
      else scheduled += 1;
    }
    return { all: dayScopedMatches.length, live, finished, scheduled };
  }, [dayScopedMatches]);

  const filteredMatches = useMemo(() => {
    const list =
      statusFilter === "all"
        ? dayScopedMatches
        : statusFilter === "live"
          ? dayScopedMatches.filter(isMatchLive)
          : statusFilter === "finished"
            ? dayScopedMatches.filter(isMatchFinished)
            : dayScopedMatches.filter((m) => !isMatchLive(m) && !isMatchFinished(m));
    return [...list].sort(compareUmbMatchesSchedule);
  }, [dayScopedMatches, statusFilter]);

  const activeTzBadge = shortZoneBadge(mode, hydrated, venueTimeZone, new Date(nowMs ?? (Date.parse(feed.fetchedAt) || 0)));

  return (
    <div id="today" className="min-w-0 space-y-5">
      <Card className="overflow-hidden" aria-label="UMB match schedule">
        <div className="space-y-3 border-b border-border bg-secondary/25 px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                Match Schedule
              </h2>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {filteredMatches.length}
                {effectiveDay !== "all" || countryFilter !== "ALL"
                  ? ` of ${schedulePool.length}`
                  : ""}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground" suppressHydrationWarning>
                · {activeTzBadge}
              </span>
            </div>

            <Link
              href={fullScheduleHref}
              prefetch={false}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--pba)] hover:underline"
            >
              <span>Full Country &amp; Player Schedule</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Day Strip bucketed in selected timezone */}
          {dayTabs.length > 0 && (
            <div
              className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
              role="group"
              aria-label="Filter schedule by day"
            >
              <button
                type="button"
                aria-pressed={effectiveDay === "all"}
                onClick={() => setSelectedDay("all")}
                className={cn(
                  "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px]",
                  effectiveDay === "all"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <span>All days</span>
                <span className="font-mono text-[10px]">
                  {countryFilteredPool.length}
                </span>
              </button>
              {dayTabs.map((d) => {
                const active = effectiveDay === d.isoDay;
                return (
                  <button
                    key={d.isoDay}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedDay(d.isoDay)}
                    className={cn(
                      "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px]",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : d.count === 0
                          ? "border-border/60 bg-secondary/30 text-muted-foreground/60"
                          : "border-border bg-card text-foreground hover:bg-accent/50",
                    )}
                    suppressHydrationWarning
                  >
                    {(d.isoDay === zonedToday.today || d.liveCount > 0) && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-1.5 rounded-full",
                          d.liveCount > 0
                            ? "bg-red-500 ring-2 ring-red-500/30"
                            : active
                              ? "bg-red-400"
                              : "bg-red-500",
                        )}
                      />
                    )}
                    <span>{d.header.shortLabel}</span>
                    <span className="font-mono text-[10px]">{d.count}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Country Quick-Filter Chips + Status Filter */}
          {schedulePool.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
                role="group"
                aria-label="Filter matches by country"
              >
                <button
                  type="button"
                  onClick={() => setCountryFilter("ALL")}
                  aria-pressed={countryFilter === "ALL"}
                  className={cn(
                    "inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[26px]",
                    countryFilter === "ALL"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  All nations
                </button>

                {PINNED_COUNTRIES.map((code) => {
                  const count = countryCounts.get(code) ?? 0;
                  const active = countryFilter === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setCountryFilter(active ? "ALL" : code)}
                      aria-pressed={active}
                      className={cn(
                        "inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-xs font-semibold transition-colors sm:min-h-[26px]",
                        active
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-[var(--pba)]/35 bg-[var(--pba)]/8 text-foreground hover:bg-[var(--pba)]/15",
                      )}
                    >
                      <UmbCountryFlag code={code} />
                      <span>{code}</span>
                      <span className="font-mono text-[10px] opacity-80">{count}</span>
                    </button>
                  );
                })}

                {secondaryCountries.map(([code, count]) => {
                  const active = countryFilter === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setCountryFilter(active ? "ALL" : code)}
                      aria-pressed={active}
                      className={cn(
                        "inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[26px]",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <UmbCountryFlag code={code} />
                      <span className="font-mono text-[10.5px]">{code}</span>
                      <span className="font-mono text-[10px] opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1" role="group" aria-label="Filter by status">
                {(
                  [
                    { id: "all", label: "All", count: statusCounts.all },
                    { id: "live", label: "Live", count: statusCounts.live },
                    { id: "scheduled", label: "Upcoming", count: statusCounts.scheduled },
                    { id: "finished", label: "Final", count: statusCounts.finished },
                  ] as const
                )
                  .filter((opt) => opt.id === "all" || opt.count > 0)
                  .map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
                      aria-pressed={statusFilter === opt.id}
                      className={cn(
                        "inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors sm:min-h-[26px]",
                        statusFilter === opt.id
                          ? "bg-foreground text-background"
                          : "bg-secondary text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span>{opt.label}</span>
                      <span className="font-mono text-[10px] opacity-75">{opt.count}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>

        {filteredMatches.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={
                schedulePool.length === 0
                  ? "No matches scheduled right now"
                  : countryFilter !== "ALL"
                    ? `No ${federationLabel(countryFilter)} matches on this day`
                    : "No matches in this filter"
              }
              description={
                schedulePool.length === 0
                  ? "Browse completed World Cups and World Championships on the UMB Overview page."
                  : "Switch to All days or clear the country/status filter to see the full tournament schedule."
              }
              action={
                schedulePool.length === 0 ? (
                  <Link
                    href="/umb"
                    prefetch={false}
                    className="mt-1 inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent hover:no-underline"
                  >
                    UMB Overview
                  </Link>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setStatusFilter("all");
                      setCountryFilter("ALL");
                      setSelectedDay("all");
                    }}
                  >
                    Show all tournament matches
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filteredMatches.map((match) => (
              <ScheduleMatchListItem
                key={match.matchNo}
                match={match}
                mode={mode}
                venueTimeZone={venueTimeZone}
                showDate={effectiveDay === "all"}
                referenceDay={effectiveDay !== "all" ? effectiveDay : undefined}
                highlightCountry={countryFilter}
                pbaCodeByPlayerKey={pbaCodeByPlayerKey}
                nowMs={nowMs}
                liveTable={activeTableByMatchNo.get(match.matchNo) ?? null}
                streams={officialStreams}
                activeGameNo={activeTournament?.gameNo ?? null}
              />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
