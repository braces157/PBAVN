"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useFollowing } from "@/lib/following";
import { useLocale } from "@/lib/prefs";
import type { HomeDaySlice, HomeFixtureRow } from "./home-types";
import { filterFixtures, groupFixtures, pickDefaultDayKey, type CircuitFilter } from "./home-fixture-model";
import { FixtureFilters } from "./fixture-filters";
import { FixtureGroup } from "./fixture-group";
import { FixtureEmptyState } from "./fixture-empty-state";
import { TeamFallback } from "./team-fallback";

export function HomeFixturesCard({
  days,
  teamFallback,
  heroLiveKeys,
  onRequestLiveRefresh,
}: {
  days: HomeDaySlice[];
  teamFallback: HomeFixtureRow[];
  heroLiveKeys?: Set<string>;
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

  const todayCount = days.find((d) => d.key === "today")?.rows.length ?? 0;
  // If the user hasn't manually switched tabs and live matches just appeared today, surface Today.
  const effectiveDayKey: HomeDaySlice["key"] =
    !userPickedDay && dayKey !== "today" && todayCount > 0 ? "today" : dayKey;

  const activeDay = useMemo(
    () => days.find((d) => d.key === effectiveDayKey) ?? days[1] ?? days[0],
    [days, effectiveDayKey],
  );

  const { filteredFixtures, deduplicatedHeroCount, activeNations, effectiveNation, circuitCounts } = useMemo(
    () => filterFixtures(activeDay?.rows ?? [], {
      circuit,
      nation,
      liveOnly,
      followedPlayers,
      heroKeys: effectiveDayKey === "today" ? heroLiveKeys : undefined,
    }),
    [activeDay, circuit, nation, liveOnly, followedPlayers, effectiveDayKey, heroLiveKeys],
  );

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
