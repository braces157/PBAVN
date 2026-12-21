"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { normalizeNationCode } from "@/lib/flag";
import { useFollowing } from "@/lib/following";
import { useLocale } from "@/lib/prefs";
import type { HomeDaySlice, HomeFixtureRow } from "./home-types";
import { fixtureNation, followsFixture, groupFixtures, pickDefaultDayKey, type CircuitFilter } from "./home-fixture-model";
import { FixtureFilters } from "./fixture-filters";
import { FixtureGroup } from "./fixture-group";
import { FixtureEmptyState } from "./fixture-empty-state";
import { TeamFallback } from "./team-fallback";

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
  const { t } = useLocale();

  const matchesFollowed = useCallback(
    (row: HomeFixtureRow) => followsFixture(row, followedPlayers),
    [followedPlayers],
  );

  const todayCount = days.find((d) => d.key === "today")?.rows.length ?? 0;
  // If the user hasn't manually switched tabs and live matches just appeared today, surface Today.
  const effectiveDayKey: HomeDaySlice["key"] =
    !userPickedDay && dayKey !== "today" && todayCount > 0 ? "today" : dayKey;

  const activeDay = useMemo(
    () => days.find((d) => d.key === effectiveDayKey) ?? days[1] ?? days[0],
    [days, effectiveDayKey],
  );

  const isShownInHero = useCallback(
    (row: HomeFixtureRow) => row.state === "live" && heroLiveKeys?.has(row.key),
    [heroLiveKeys],
  );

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
  }, [activeDay, circuit, liveOnly, matchesFollowed]);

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
  }, [activeDay, circuit, liveOnly, effectiveNation, effectiveDayKey, isShownInHero, matchesFollowed]);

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
  }, [activeDay, liveOnly, matchesFollowed]);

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

  const groupedFixtures = useMemo(() => groupFixtures(filteredFixtures), [filteredFixtures]);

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

      <FixtureFilters
        circuit={circuit}
        circuitCounts={circuitCounts}
        hasFollowing={followedPlayers.length > 0}
        activeNations={activeNations}
        effectiveNation={effectiveNation}
        liveOnly={liveOnly}
        liveTotal={liveTotal}
        onCircuitChange={value => {
          setCircuit(value);
          setNation("ALL");
          setExpandedGroups({});
        }}
        onNationChange={value => {
          setNation(value);
          setExpandedGroups({});
        }}
        onToggleLive={() => {
          setLiveOnly(!liveOnly);
          if (!liveOnly) onRequestLiveRefresh?.();
        }}
      />

      <div className="overflow-hidden border-y border-border bg-card/60">
        {groupedFixtures.length > 0 ? (
          <div className="divide-y divide-border">
            {groupedFixtures.map(group => (
              <FixtureGroup
                key={group.key}
                group={group}
                isExpanded={Boolean(expandedGroups[group.key])}
                hasMainDrawGroup={hasMainDrawGroup}
                date={activeDay?.iso}
                toggleGroup={toggleGroup}
              />
            ))}
          </div>
        ) : (
          <FixtureEmptyState
            activeDay={activeDay}
            alternateDays={alternateDays}
            circuit={circuit}
            effectiveNation={effectiveNation}
            liveOnly={liveOnly}
            deduplicatedHeroCount={deduplicatedHeroCount}
            selectDay={selectDay}
            resetFilters={() => {
              setCircuit("ALL");
              setNation("ALL");
              setLiveOnly(false);
            }}
          />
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

      {showTeamRoundFallback && <TeamFallback teamFallback={teamFallback} />}
    </section>
  );
}
