"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Clock, Radio, Star } from "lucide-react";
import { flagClass, normalizeNationCode } from "@/lib/flag";
import { formatPlayerName, formatRoundLabel, isQualifyingRound } from "@/lib/format";
import { useFollowing } from "@/lib/following";
import { useLocale, useTimeMode } from "@/lib/prefs";
import { KickoffTime } from "@/components/site/kickoff-time";
import { Button } from "@/components/ui/button";
import { circuitTone } from "@/lib/circuit-tone";
import type { HomeCircuit, HomeDaySlice, HomeFixtureRow } from "./home-types";

type CircuitFilter = "ALL" | "PBA" | "LPBA" | "TEAM" | "FOLLOWING";

function roundPriority(round: string): number {
  const r = formatRoundLabel(round).toLowerCase();
  if (r === "final") return 0;
  if (r === "semi-final") return 1;
  if (r === "quarter-final") return 2;
  if (r.includes("16")) return 3;
  if (r.includes("32")) return 4;
  if (r.includes("64")) return 5;
  if (r.includes("128")) return 6;
  if (r.includes("256")) return 7;
  if (r.includes("512")) return 8;
  if (r.includes("team") || r.startsWith("round ")) return 9;
  if (isQualifyingRound(r)) return 20;
  return 10;
}

function fixturePairKey(home: string, away: string): string {
  return [home.trim().toLowerCase(), away.trim().toLowerCase()].sort().join("::");
}

function fixtureNation(row: HomeFixtureRow, side: "home" | "away"): string | null {
  const nation = side === "home" ? row.homeNation : row.awayNation;
  return nation ?? (row.circuit === "DREAM" ? "KOR" : null);
}

function pickDefaultDayKey(days: HomeDaySlice[]): HomeDaySlice["key"] {
  const byKey = new Map(days.map((d) => [d.key, d]));
  if ((byKey.get("today")?.rows.length ?? 0) > 0) return "today";
  if ((byKey.get("tomorrow")?.rows.length ?? 0) > 0) return "tomorrow";
  if ((byKey.get("yesterday")?.rows.length ?? 0) > 0) return "yesterday";
  return "today";
}

export function HomeFixturesCard({
  days,
  teamFallback,
  heroLiveKeys,
  heroLiveCount = 0,
  onRequestLiveRefresh,
}: {
  days: HomeDaySlice[];
  teamFallback: HomeFixtureRow[];
  heroLiveKeys?: Set<string>;
  heroLiveCount?: number;
  onRequestLiveRefresh?: () => void;
}) {
  const initialDayKey = pickDefaultDayKey(days);
  const [dayKey, setDayKey] = useState<HomeDaySlice["key"]>(initialDayKey);
  const [userPickedDay, setUserPickedDay] = useState(false);
  const [circuit, setCircuit] = useState<CircuitFilter>("ALL");
  const [nation, setNation] = useState<string>("ALL");
  const [liveOnly, setLiveOnly] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const { players: followedPlayers } = useFollowing();
  const { timeMode, hydrated: timeHydrated, toggleTimeMode } = useTimeMode();
  const { t } = useLocale();

  const followedCodes = useMemo(() => new Set(followedPlayers.map((p) => p.code)), [followedPlayers]);
  const followedNames = useMemo(
    () => new Set(followedPlayers.map((p) => p.name.trim().toLowerCase())),
    [followedPlayers],
  );
  const matchesFollowed = (row: HomeFixtureRow) =>
    Boolean(
      (row.homeMemCode && followedCodes.has(row.homeMemCode)) ||
        (row.awayMemCode && followedCodes.has(row.awayMemCode)) ||
        followedNames.has(row.home.trim().toLowerCase()) ||
        followedNames.has(row.away.trim().toLowerCase()),
    );

  const todayCount = days.find((d) => d.key === "today")?.rows.length ?? 0;
  // If the user hasn't manually switched tabs and live matches just appeared today, surface Today.
  const effectiveDayKey: HomeDaySlice["key"] =
    !userPickedDay && dayKey !== "today" && todayCount > 0 ? "today" : dayKey;

  const activeDay = useMemo(
    () => days.find((d) => d.key === effectiveDayKey) ?? days[1] ?? days[0],
    [days, effectiveDayKey],
  );

  const isShownInHero = (row: HomeFixtureRow): boolean => {
    if (row.state !== "live" || !heroLiveKeys || heroLiveKeys.size === 0) return false;
    if (row.pstCode && heroLiveKeys.has(`pst:${row.pstCode}`)) return true;
    return heroLiveKeys.has(`pair:${fixturePairKey(row.home, row.away)}`);
  };

  const activeNations = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of activeDay?.rows ?? []) {
      if (liveOnly && row.state !== "live") continue;
      if (circuit === "FOLLOWING") {
        if (!matchesFollowed(row)) continue;
      } else if (circuit !== "ALL" && row.circuit !== circuit) {
        continue;
      }
      const seen = new Set<string>();
      for (const n of [fixtureNation(row, "home"), fixtureNation(row, "away")]) {
        const code = normalizeNationCode(n);
        if (!code || seen.has(code)) continue;
        seen.add(code);
        counts.set(code, (counts.get(code) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => {
        if (a[0] === "VIE" && b[0] !== "VIE") return -1;
        if (b[0] === "VIE" && a[0] !== "VIE") return 1;
        return b[1] - a[1] || a[0].localeCompare(b[0]);
      })
      .slice(0, 7);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDay, circuit, liveOnly, followedCodes, followedNames]);

  const effectiveNation =
    nation === "ALL" || activeNations.some(([code]) => code === nation) ? nation : "ALL";

  const filteredFixtures = useMemo(() => {
    const source = activeDay?.rows ?? [];
    return source.filter((row) => {
      if (liveOnly && row.state !== "live") return false;
      // Avoid repeating the live tables already featured on the Arena stage above unless Live-only or a specific filter is active.
      if (!liveOnly && effectiveDayKey === "today" && effectiveNation === "ALL" && circuit === "ALL" && isShownInHero(row)) {
        return false;
      }
      if (circuit === "FOLLOWING") {
        if (!matchesFollowed(row)) return false;
      } else if (circuit !== "ALL" && row.circuit !== circuit) {
        return false;
      }
      if (effectiveNation !== "ALL") {
        const h = normalizeNationCode(fixtureNation(row, "home"));
        const a = normalizeNationCode(fixtureNation(row, "away"));
        if (h !== effectiveNation && a !== effectiveNation) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDay, circuit, liveOnly, effectiveNation, effectiveDayKey, heroLiveKeys, followedCodes, followedNames]);

  const circuitCounts = useMemo(() => {
    const counts = { PBA: 0, LPBA: 0, TEAM: 0, FOLLOWING: 0 };
    for (const row of activeDay?.rows ?? []) {
      if (liveOnly && row.state !== "live") continue;
      if (row.circuit === "PBA") counts.PBA += 1;
      else if (row.circuit === "LPBA") counts.LPBA += 1;
      else if (row.circuit === "TEAM") counts.TEAM += 1;
      if (matchesFollowed(row)) counts.FOLLOWING += 1;
    }
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDay, liveOnly, followedCodes, followedNames]);

  // Suggest other days that actually have matches when the active view is empty.
  const alternateDays = useMemo(() => {
    const order: HomeDaySlice["key"][] = ["tomorrow", "yesterday", "today"];
    return order
      .filter((k) => k !== effectiveDayKey)
      .map((k) => days.find((d) => d.key === k))
      .filter((d): d is HomeDaySlice => Boolean(d && d.rows.length > 0));
  }, [days, effectiveDayKey]);

  const allThreeDaysEmpty = useMemo(
    () => days.every((d) => d.rows.length === 0),
    [days],
  );

  const autoSwitchedFromToday =
    !userPickedDay && effectiveDayKey !== "today" && todayCount === 0;

  const showTeamRoundFallback =
    !liveOnly &&
    filteredFixtures.length === 0 &&
    teamFallback.length > 0 &&
    (circuit === "TEAM" || allThreeDaysEmpty);

  const liveTotal = useMemo(
    () => (activeDay?.rows ?? []).filter((r) => r.state === "live").length,
    [activeDay],
  );

  const groupedFixtures = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        circuit: HomeCircuit;
        circuitLabel: string;
        roundLabel: string;
        isQualifying: boolean;
        isPointsFormat: boolean;
        priority: number;
        rows: HomeFixtureRow[];
      }
    >();

    for (const row of filteredFixtures) {
      const roundLabel = formatRoundLabel(row.round);
      const key = `${row.circuitLabel}::${roundLabel}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          key,
          circuit: row.circuit,
          circuitLabel: row.circuitLabel,
          roundLabel,
          isQualifying: isQualifyingRound(roundLabel),
          isPointsFormat: Boolean(row.isPointsFormat),
          priority: roundPriority(roundLabel),
          rows: [],
        };
        groups.set(key, group);
      } else if (row.isPointsFormat) {
        group.isPointsFormat = true;
      }
      group.rows.push(row);
    }

    return [...groups.values()].sort((a, b) => a.priority - b.priority || b.rows.length - a.rows.length);
  }, [filteredFixtures]);

  const hasMainDrawGroup = groupedFixtures.some((g) => !g.isQualifying);
  const deduplicatedHeroCount =
    !liveOnly && effectiveDayKey === "today" && effectiveNation === "ALL" && circuit === "ALL" && heroLiveCount > 0
      ? (activeDay?.rows ?? []).filter((r) => isShownInHero(r)).length
      : 0;

  const selectDay = (next: HomeDaySlice["key"], resetFilters = false) => {
    setDayKey(next);
    setUserPickedDay(true);
    setExpandedGroups({});
    setNation("ALL");
    if (next !== "today") {
      setLiveOnly(false);
    }
    if (resetFilters) {
      setCircuit("ALL");
      setLiveOnly(false);
    }
  };

  const toggleGroup = (key: string) =>
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <section id="daily-fixtures" aria-label="Daily matches and fixtures" className="scroll-mt-24 border-t border-border pt-4">
      <div className="mb-3.5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            {t("Matches & Results")}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {autoSwitchedFromToday && (
              <span className="text-foreground/80">No matches today · Showing </span>
            )}
            {activeDay?.label} · {filteredFixtures.length + deduplicatedHeroCount}{" "}
            {filteredFixtures.length + deduplicatedHeroCount === 1 ? "match" : "matches"}
            {deduplicatedHeroCount > 0 && (
              <span> · {deduplicatedHeroCount} live on stage above</span>
            )}
          </p>
        </div>

        <div
          role="group"
          aria-label="Select match day"
          className="inline-flex h-auto items-center justify-center rounded-lg bg-secondary p-1 text-muted-foreground"
        >
          {days.map((d) => {
            const active = effectiveDayKey === d.key;
            return (
              <button
                key={d.key}
                type="button"
                aria-pressed={active}
                onClick={() => selectDay(d.key)}
                className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[32px] ${
                  active
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{t(d.shortLabel)}</span>
                {d.rows.length > 0 && (
                  <span className="mono text-[11px] text-muted-foreground">{d.rows.length}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filter by circuit"
          className="no-scrollbar inline-flex h-auto max-w-full items-center justify-start overflow-x-auto rounded-lg bg-secondary p-1 text-muted-foreground"
        >
          {(
            [
              { key: "ALL", label: t("All"), count: 0 },
              { key: "PBA", label: "PBA", count: circuitCounts.PBA },
              { key: "LPBA", label: "LPBA", count: circuitCounts.LPBA },
              { key: "TEAM", label: t("Team"), count: circuitCounts.TEAM },
              ...(followedPlayers.length > 0
                ? [{ key: "FOLLOWING", label: t("Following"), count: circuitCounts.FOLLOWING, star: true }]
                : []),
            ] as Array<{ key: CircuitFilter; label: string; count: number; star?: boolean }>
          ).map((item) => {
            const active = circuit === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCircuit(item.key);
                  setNation("ALL");
                  setExpandedGroups({});
                }}
                className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[32px] ${
                  active
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.star && (
                  <Star className="size-3 fill-amber-600 text-amber-600 dark:fill-amber-400 dark:text-amber-400" aria-hidden="true" />
                )}
                <span>{item.label}</span>
                {item.count > 0 && (
                  <span className="mono text-[10.5px] text-muted-foreground">{item.count}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleTimeMode}
            title={timeMode === "local" ? t("Local time") : t("KST time")}
            className="h-auto min-h-[38px] gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground sm:min-h-[32px]"
          >
            <Clock className="size-3.5" aria-hidden="true" />
            <span className="mono uppercase" suppressHydrationWarning>
              {timeHydrated ? (timeMode === "local" ? "Local" : "KST") : "KST"}
            </span>
          </Button>

          <Button
            type="button"
            variant={liveOnly ? "destructive" : "outline"}
            size="sm"
            onClick={() => {
              setLiveOnly((v) => {
                const next = !v;
                if (next) onRequestLiveRefresh?.();
                return next;
              });
            }}
            aria-pressed={liveOnly}
            className="h-auto min-h-[38px] gap-1.5 px-2.5 text-xs sm:min-h-[32px]"
          >
            <Radio className={`size-3.5 ${liveOnly ? "text-white" : "text-red-600 dark:text-red-400"}`} />
            <span>{t("Live")}{liveTotal > 0 ? ` (${liveTotal})` : ""}</span>
          </Button>
        </div>
      </div>

      {activeNations.length > 1 && (
        <div
          className="no-scrollbar mask-fade-r mb-3 flex items-center gap-1.5 overflow-x-auto pr-6 pb-0.5"
          aria-label="Filter by nation"
        >
          <button
            type="button"
            onClick={() => {
              setNation("ALL");
              setExpandedGroups({});
            }}
            aria-pressed={effectiveNation === "ALL"}
            className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center rounded-md px-2.5 text-xs font-medium transition-colors sm:min-h-[32px] sm:px-2 sm:text-[11px] ${
              effectiveNation === "ALL"
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            All nations
          </button>
          {activeNations.map(([code, count]) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                setNation((prev) => (prev === code ? "ALL" : code));
                setExpandedGroups({});
              }}
              aria-pressed={effectiveNation === code}
              className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors sm:min-h-[32px] sm:px-2 sm:text-[11px] ${
                effectiveNation === code
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <i className={flagClass(code)} aria-hidden="true" />
              <span className="mono">{code}</span>
              <span
                className={`mono text-[10.5px] ${
                  effectiveNation === code ? "text-background/90" : "text-muted-foreground"
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="overflow-hidden border-y border-border bg-card/60">
        {groupedFixtures.length > 0 ? (
          <div className="divide-y divide-border">
            {groupedFixtures.map((group) => {
              const isExpanded = Boolean(expandedGroups[group.key]);
              const defaultVisible =
                group.isQualifying && group.rows.length > 4
                  ? hasMainDrawGroup
                    ? 0
                    : 8
                  : 10;
              const shownRows = isExpanded ? group.rows : group.rows.slice(0, defaultVisible);
              const hiddenCount = group.rows.length - shownRows.length;

              return (
                <div key={group.key}>
                  <div className="flex items-center justify-between gap-2 bg-secondary/50 px-3.5 py-2 text-xs md:px-4">
                    <div className="flex items-center gap-2">
                      <span
                        className={`size-1.5 shrink-0 rounded-full ${circuitTone(group.circuit).dot}`}
                        aria-hidden="true"
                      />
                      <span className={`font-semibold ${circuitTone(group.circuit).text}`}>
                        {group.circuitLabel}
                      </span>
                      <span className="text-muted-foreground">·</span>
                      <span className="font-medium text-muted-foreground">{group.roundLabel}</span>
                      <span className="mono text-[11px] text-muted-foreground">
                        ({group.rows.length})
                      </span>
                      {group.isPointsFormat && (
                        <span className="hidden text-[11px] text-muted-foreground sm:inline">
                          · {group.circuit === "LPBA" ? "25 pts · 50 min" : "Points"}
                        </span>
                      )}
                    </div>
                    {group.rows.length > defaultVisible && (
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.key)}
                        className="-my-1.5 inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:-my-1 sm:min-h-[32px] sm:text-[11px]"
                      >
                        <span>
                          {isExpanded
                            ? "Collapse"
                            : defaultVisible === 0
                              ? `Show ${group.rows.length} matches`
                              : `Show all ${group.rows.length}`}
                        </span>
                        <ChevronDown
                          className={`size-3.5 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                        />
                      </button>
                    )}
                  </div>

                  {shownRows.length > 0 && (
                    <div className="divide-y divide-border/70">
                      {shownRows.map((row) => {
                        const isLive = row.state === "live";
                        const isFinal = row.state === "final";
                        const isNext = row.state === "next";
                        const isShootout =
                          !row.isPointsFormat && isFinal && row.homeScore === 2 && row.awayScore === 2;
                        const homeLabel = formatPlayerName(row.home);
                        const awayLabel = formatPlayerName(row.away);
                        // The Dream Tour's upcoming feed omits flags, while its fixture detail
                        // identifies these domestic draw players as Korean.
                        const homeNation = fixtureNation(row, "home");
                        const awayNation = fixtureNation(row, "away");

                        return (
                          <Link
                            key={row.key}
                            prefetch={false}
                            href={row.href}
                            className="group flex flex-col gap-1.5 px-3.5 py-2.5 transition-colors hover:bg-accent/40 sm:grid sm:grid-cols-[108px_minmax(0,1fr)_20px] sm:items-center sm:gap-3 md:px-4"
                          >
                            <div className="flex items-center justify-between gap-2 sm:block">
                              {isLive ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
                                  <Radio className="size-3" />
                                  Live
                                </span>
                              ) : isFinal ? (
                                <span className="mono inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                                  FT
                                  {isShootout && (
                                    <span
                                      title="Decided by sudden-death shootout (2–2 tie)"
                                      className="rounded bg-secondary px-1 py-0.5 text-[9.5px] font-semibold uppercase text-foreground"
                                    >
                                      SO
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <KickoffTime
                                  clock={row.clock}
                                  date={activeDay?.iso}
                                  className="text-xs font-medium text-muted-foreground"
                                />
                              )}
                              <span className="text-[11px] text-muted-foreground sm:hidden">
                                {group.roundLabel}
                              </span>
                            </div>

                            <div className="duel-spine min-w-0">
                              <div className="flex min-w-0 items-center justify-end gap-2 text-right">
                                <span
                                  title={homeLabel}
                                  className={`truncate text-[13.5px] ${
                                    isFinal && row.homeWon
                                      ? "font-semibold text-foreground"
                                      : isFinal && row.awayWon
                                        ? "font-normal text-muted-foreground"
                                        : "font-medium text-foreground"
                                  }`}
                                >
                                  {homeLabel}
                                </span>
                                {homeNation && <i className={flagClass(homeNation)} aria-hidden="true" />}
                              </div>

                              <div className="mono flex flex-col items-center justify-center gap-0.5">
                                {isNext ? (
                                  <span className="text-xs text-muted-foreground">vs</span>
                                ) : isLive && row.homeLivePoints != null && row.awayLivePoints != null ? (
                                  <>
                                    <span className="inline-flex min-w-[64px] items-center justify-center gap-1 rounded bg-red-600/15 px-2 py-0.5 text-[12.5px] font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-400">
                                      <span className="text-[10px] font-medium opacity-90">
                                        {row.liveSetNo ? `Set ${row.liveSetNo}:` : "Pts:"}
                                      </span>
                                      <span>{row.homeLivePoints}–{row.awayLivePoints}</span>
                                    </span>
                                    <span className="text-[10px] font-medium text-muted-foreground">
                                      Sets: {row.homeScore ?? 0}–{row.awayScore ?? 0}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span
                                      title={
                                        row.isPointsFormat
                                          ? row.circuit === "LPBA"
                                            ? "Points format (first to 25 pts or 50-min time limit)"
                                            : "Points format match"
                                          : undefined
                                      }
                                      className={`inline-flex min-w-[56px] items-center justify-center gap-1.5 rounded px-2 py-0.5 text-[13.5px] font-semibold ${
                                        isLive
                                          ? "bg-red-600/15 text-red-700 dark:bg-red-500/20 dark:text-red-400"
                                          : "bg-secondary/80 text-foreground"
                                      }`}
                                    >
                                      <span
                                        className={
                                          isFinal && !row.homeWon && row.awayWon
                                            ? "font-normal text-muted-foreground"
                                            : ""
                                        }
                                      >
                                        {row.homeScore ?? 0}
                                      </span>
                                      <span className="text-muted-foreground" aria-hidden="true">–</span>
                                      <span
                                        className={
                                          isFinal && !row.awayWon && row.homeWon
                                            ? "font-normal text-muted-foreground"
                                            : ""
                                        }
                                      >
                                        {row.awayScore ?? 0}
                                      </span>
                                    </span>
                                    <span className="text-[9.5px] font-medium uppercase tracking-wider text-muted-foreground">
                                      {row.isPointsFormat ? "pts" : "sets"}
                                    </span>
                                  </>
                                )}
                              </div>

                              <div className="flex min-w-0 items-center justify-start gap-2 text-left">
                                {awayNation && <i className={flagClass(awayNation)} aria-hidden="true" />}
                                <span
                                  title={awayLabel}
                                  className={`truncate text-[13.5px] ${
                                    isFinal && row.awayWon
                                      ? "font-semibold text-foreground"
                                      : isFinal && row.homeWon
                                        ? "font-normal text-muted-foreground"
                                        : "font-medium text-foreground"
                                  }`}
                                >
                                  {awayLabel}
                                </span>
                              </div>
                            </div>

                            <ChevronRight className="hidden size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground sm:block" />
                          </Link>
                        );
                      })}
                    </div>
                  )}

                  {hiddenCount > 0 && shownRows.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.key)}
                      className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 border-t border-border/60 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground sm:min-h-[36px] sm:py-2"
                    >
                      <span>
                        Show {hiddenCount} more {group.roundLabel.toLowerCase()} matches
                      </span>
                      <ChevronDown className="size-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-9 text-center">
            <p className="text-sm font-medium text-foreground">
              {deduplicatedHeroCount > 0
                ? `All ${deduplicatedHeroCount} active matches are live on the stage above.`
                : activeDay?.partial
                  ? "Match feed did not answer completely for this date."
                  : liveOnly
                    ? `No live tables on ${activeDay?.shortLabel.toLowerCase() ?? "this day"} right now.`
                    : circuit !== "ALL"
                      ? `No ${circuit} matches scheduled for ${activeDay?.shortLabel.toLowerCase() ?? "this day"}.`
                      : `No matches scheduled for ${activeDay?.label ?? "this day"}.`}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {alternateDays.length > 0
                ? "Jump to another matchday or browse the full tour calendar."
                : "Tour play resumes on the next scheduled stop."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {(circuit !== "ALL" || effectiveNation !== "ALL" || liveOnly) && (activeDay?.rows.length ?? 0) > 0 && (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => {
                    setCircuit("ALL");
                    setNation("ALL");
                    setLiveOnly(false);
                  }}
                >
                  Show all {activeDay?.rows.length} {activeDay?.shortLabel.toLowerCase()} matches
                </Button>
              )}
              {alternateDays.map((alt, i) => (
                <Button
                  key={alt.key}
                  type="button"
                  variant={i === 0 && (activeDay?.rows.length ?? 0) === 0 ? "default" : "outline"}
                  size="sm"
                  onClick={() => selectDay(alt.key, true)}
                >
                  {alt.shortLabel} ({alt.rows.length}) →
                </Button>
              ))}
              {alternateDays.length === 0 && (
                <Button size="sm" variant="outline" asChild>
                  <Link prefetch={false} href="/schedule">Open full tour schedule →</Link>
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-secondary/35 px-4 py-2.5 text-xs">
          <span className="text-muted-foreground">
            {activeDay?.label}
            {deduplicatedHeroCount > 0 ? ` · ${deduplicatedHeroCount} live above` : ""}
          </span>
          <Link
            prefetch={false}
            href={`/schedule?day=${activeDay?.iso ?? ""}`}
            className="font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Full day schedule →
          </Link>
        </div>
      </div>

      {showTeamRoundFallback && (
        <div className="mt-5 border-t border-border pt-3" aria-label="Current Team League round fixtures">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-foreground">
              Current Team League Round
              <span className="mono ml-1.5 font-normal text-muted-foreground">
                ({teamFallback.length})
              </span>
            </span>
            <Link
              prefetch={false}
              href="/teams/matches"
              className="font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              All round fixtures →
            </Link>
          </div>
          <div className="divide-y divide-border border-y border-border bg-card/60">
            {teamFallback.slice(0, 6).map((row) => {
              const isFinal = row.state === "final";
              return (
                <Link
                  key={row.key}
                  prefetch={false}
                  href={row.href}
                  className="group flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors hover:bg-accent/40"
                >
                  <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                    {row.home} <span className="text-muted-foreground">vs</span> {row.away}
                  </span>
                  <span className="mono shrink-0 font-semibold text-foreground">
                    {isFinal ? `${row.homeScore ?? 0}–${row.awayScore ?? 0}` : row.clock}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
