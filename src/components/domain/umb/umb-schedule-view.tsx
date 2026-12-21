"use client";

import { useUmbScheduleUrl } from "./use-umb-schedule-url";
import { useUmbScheduleData, type ScheduleProps } from "./use-umb-schedule-data";
import { GAME_NO_RE } from "./umb-schedule-params";
import { UmbDegradedBanner } from "./umb-subnav";
import { useEffect, useMemo, useState } from "react";
import type { UmbLiveTable, UmbMatch } from "@/lib/umb/types";
import { useUmbTzMode } from "./umb-time";
import {
  compareUmbMatchesSchedule,
  formatInstantInTimeZone,
  formatZonedDayHeader,
  isLiveTableActive,
  isMatchFinished,
  isPlayerTbd,
  matchSearchHaystack,
  matchesSearchTokens,
  parseUmbKickoffDate,
  shiftCalendarDay,
  umbFlagCode,
} from "./umb-format";
import { countryIndex } from "./umb-country-index";
import { groupPlayers, summarizeSchedule } from "./umb-schedule-model";
import { ScheduleControls } from "./umb-schedule-controls";
import { ScheduleResults } from "./umb-schedule-results";

export type { ScheduleViewMode } from "./umb-schedule-params";
const MAX_QUICK_SECONDARY = 10;

function useScheduleView(props: ScheduleProps) {
  const { tournaments } = props;
  const {
    selectedGameNo, setSelectedGameNo, country, setCountry, viewMode, setViewMode,
    selectedDay, setSelectedDay,
  } = useUmbScheduleUrl(props.defaultDraw.selectedTournament?.gameNo ?? null);
  const {
    selectedTournament, matches, pbaCodeByPlayerKey, loadingTournament, liveTables, header, failed,
  } = useUmbScheduleData(selectedGameNo, props);

  const venueTimeZone = selectedTournament?.venueTimeZone ?? null;
  const { mode, setMode, hydrated, targetTimeZone } = useUmbTzMode(venueTimeZone);

  const [query, setQuery] = useState<string>("");
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const tick = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(tick);
  }, []);

  // Index active (truly playing/paused) live tables by SOOP matchNo for real-time overlay.
  const activeTableByMatchNo = useMemo(() => {
    const map = new Map<number, UmbLiveTable>();
    for (const t of liveTables) {
      if (!isLiveTableActive(t) || !t.matchNo) continue;
      map.set(t.matchNo, t);
    }
    return map;
  }, [liveTables]);

  // Compute reference Today/Tomorrow/Yesterday ISO days in the active timezone.
  const zonedToday = useMemo(() => {
    if (nowMs === null) return { today: "", tomorrow: "", yesterday: "" };
    const ref = new Date(nowMs);
    const today = formatInstantInTimeZone(ref, targetTimeZone).isoDay;
    return {
      today,
      tomorrow: shiftCalendarDay(today, 1),
      yesterday: shiftCalendarDay(today, -1),
    };
  }, [nowMs, targetTimeZone]);

  // Precompute each match's calendar day in the active timezone.
  const matchDayByNo = useMemo(() => {
    const map = new Map<number, string>();
    for (const m of matches) {
      const dt = parseUmbKickoffDate(m.kickoffIso, m.datetime);
      if (dt) {
        map.set(m.matchNo, formatInstantInTimeZone(dt, targetTimeZone).isoDay);
      } else {
        map.set(m.matchNo, "tba");
      }
    }
    return map;
  }, [matches, targetTimeZone]);

  const countryStats = useMemo(() => countryIndex(matches, MAX_QUICK_SECONDARY), [matches]);

  // Filter by country + search first (before day filter, so the Day Strip shows exact counts for the active country!).
  const countryAndSearchMatches = useMemo(() => {
    const q = query.trim();
    return matches.filter((m) => {
      if (country !== "ALL") {
        const hasCountry = m.players.some(
          (p) => !isPlayerTbd(p) && umbFlagCode(p.nationality) === country,
        );
        if (!hasCountry) return false;
      }
      if (q && !matchesSearchTokens(matchSearchHaystack(m), q)) return false;
      return true;
    });
  }, [matches, country, query]);

  // Build ordered Day Strip buckets in the selected timezone.
  const dayOptions = useMemo(() => {
    const allDays = new Set<string>();
    for (const m of matches) {
      const day = matchDayByNo.get(m.matchNo);
      if (day && day !== "tba") allDays.add(day);
    }
    const filteredCounts = new Map<string, number>();
    for (const m of countryAndSearchMatches) {
      const day = matchDayByNo.get(m.matchNo) ?? "tba";
      filteredCounts.set(day, (filteredCounts.get(day) ?? 0) + 1);
    }

    return [...allDays]
      .sort()
      .map((isoDay) => ({
        isoDay,
        count: filteredCounts.get(isoDay) ?? 0,
        header: formatZonedDayHeader(
          isoDay,
          zonedToday.today,
          zonedToday.tomorrow,
          zonedToday.yesterday,
        ),
      }));
  }, [matches, countryAndSearchMatches, matchDayByNo, zonedToday]);

  // Deterministic smart default day: show active/upcoming day on large unfiltered draws
  // (keeps initial SSR HTML fast & focused) and show all days when a country or search is active.
  const smartDefaultDay = useMemo(() => {
    if (country !== "ALL" || query.trim() || matches.length <= 40 || dayOptions.length <= 1) {
      return "all";
    }
    const activeDaySet = new Set<string>();
    for (const m of matches) {
      if (!isMatchFinished(m)) {
        const d = matchDayByNo.get(m.matchNo);
        if (d && d !== "tba") activeDaySet.add(d);
      }
    }
    const firstActive = dayOptions.find((d) => activeDaySet.has(d.isoDay));
    if (firstActive) return firstActive.isoDay;
    return dayOptions[dayOptions.length - 1]?.isoDay ?? "all";
  }, [country, query, matches, dayOptions, matchDayByNo]);

  const effectiveDay =
    selectedDay === "auto"
      ? smartDefaultDay
      : selectedDay === "all" || dayOptions.some((d) => d.isoDay === selectedDay)
        ? selectedDay
        : smartDefaultDay;

  // Final filtered matches after day filter.
  const visibleMatches = useMemo(() => {
    const list =
      effectiveDay === "all"
        ? countryAndSearchMatches
        : countryAndSearchMatches.filter((m) => matchDayByNo.get(m.matchNo) === effectiveDay);
    return [...list].sort(compareUmbMatchesSchedule);
  }, [countryAndSearchMatches, effectiveDay, matchDayByNo]);

  // Group chronologically by selected-timezone calendar day.
  const chronologicalDays = useMemo(() => {
    const byDay = new Map<string, UmbMatch[]>();
    for (const m of visibleMatches) {
      const day = matchDayByNo.get(m.matchNo) ?? "tba";
      const list = byDay.get(day) ?? [];
      list.push(m);
      byDay.set(day, list);
    }
    return [...byDay.entries()]
      .sort((a, b) => {
        if (a[0] === "tba") return 1;
        if (b[0] === "tba") return -1;
        return a[0].localeCompare(b[0]);
      })
      .map(([isoDay, list]) => ({
        isoDay,
        header:
          isoDay === "tba"
            ? { title: "Time TBA", shortLabel: "TBA", dateStr: "TBA" }
            : formatZonedDayHeader(
                isoDay,
                zonedToday.today,
                zonedToday.tomorrow,
                zonedToday.yesterday,
              ),
        matches: [...list].sort(compareUmbMatchesSchedule),
      }));
  }, [visibleMatches, matchDayByNo, zonedToday]);

  const playerGroups = useMemo(
    () => viewMode === "players"
      ? groupPlayers(visibleMatches, activeTableByMatchNo, country, query, pbaCodeByPlayerKey)
      : [],
    [viewMode, visibleMatches, activeTableByMatchNo, country, query, pbaCodeByPlayerKey],
  );

  const activeSummary = useMemo(
    () => summarizeSchedule(countryAndSearchMatches, activeTableByMatchNo, country),
    [countryAndSearchMatches, activeTableByMatchNo, country],
  );

  const handleTournamentChange = (nextGameNo: string) => {
    if (!GAME_NO_RE.test(nextGameNo)) return;
    setSelectedGameNo(Number(nextGameNo));
    setSelectedDay("auto");
  };

  const resetFilters = () => {
    setCountry("ALL");
    setSelectedDay("all");
    setQuery("");
  };

  const hasActiveFilter = country !== "ALL" || effectiveDay !== "all" || Boolean(query.trim());

  return {
    tournaments, selectedGameNo, country, setCountry, viewMode, setViewMode, setSelectedDay,
    selectedTournament, matches, pbaCodeByPlayerKey, loadingTournament, header, failed,
    venueTimeZone, mode, setMode, hydrated, query, setQuery, nowMs, activeTableByMatchNo,
    zonedToday, countryStats, countryAndSearchMatches, dayOptions, effectiveDay,
    visibleMatches, chronologicalDays, playerGroups, activeSummary,
    handleTournamentChange, resetFilters, hasActiveFilter,
  };
}

export type ScheduleViewState = ReturnType<typeof useScheduleView>;

export function UmbScheduleView(props: ScheduleProps) {
  const schedule = useScheduleView(props);
  const { header, failed } = schedule;
  return (
    <>
      {header}
      <div className="wrap space-y-5 py-6 pb-12">
        {failed && <UmbDegradedBanner message="Could not load this tournament schedule. Retrying automatically." />}
        <div className="space-y-5">
          <ScheduleControls schedule={schedule} />
          <ScheduleResults schedule={schedule} />
        </div>
      </div>
    </>
  );
}
