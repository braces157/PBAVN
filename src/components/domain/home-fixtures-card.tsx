"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Clock, Radio, Star } from "lucide-react";
import { flagClass } from "@/lib/flag";
import { useFollowing } from "@/lib/following";
import { formatKickoffDisplay, useLocale, useTimeMode } from "@/lib/prefs";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { HomeCircuit, HomeDaySlice, HomeFixtureRow } from "./home-types";

type CircuitFilter = "ALL" | "PBA" | "LPBA" | "TEAM" | "FOLLOWING";

function circuitColor(circuit: HomeCircuit): string {
  if (circuit === "LPBA") return "text-pink-600 dark:text-pink-400";
  if (circuit === "TEAM") return "text-muted-foreground";
  if (circuit === "DREAM") return "text-amber-600 dark:text-amber-400";
  return "text-blue-600 dark:text-blue-400";
}

function shortRound(round: string): string {
  return round
    .replace(/^Round of /i, "R")
    .replace(/^Quarter-final$/i, "QF")
    .replace(/^Semi-final$/i, "SF");
}

function formatLocalKickoff(clock: string | undefined): string | undefined {
  if (!clock) return undefined;
  const m = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!m) return undefined;
  try {
    const now = new Date();
    const y = now.getUTCFullYear();
    const mo = String(now.getUTCMonth() + 1).padStart(2, "0");
    const d = String(now.getUTCDate()).padStart(2, "0");
    const kstDate = new Date(`${y}-${mo}-${d}T${m[1].padStart(2, "0")}:${m[2]}:00+09:00`);
    if (Number.isNaN(kstDate.getTime())) return undefined;
    const local = new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZoneName: "short",
    }).format(kstDate);
    return `${clock} KST (${local} local)`;
  } catch {
    return `${clock} KST`;
  }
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
  onRequestLiveRefresh,
}: {
  days: HomeDaySlice[];
  teamFallback: HomeFixtureRow[];
  onRequestLiveRefresh?: () => void;
}) {
  const initialDayKey = pickDefaultDayKey(days);
  const [dayKey, setDayKey] = useState<HomeDaySlice["key"]>(initialDayKey);
  const [userPickedDay, setUserPickedDay] = useState(false);
  const [circuit, setCircuit] = useState<CircuitFilter>("ALL");
  const [nation, setNation] = useState<string>("ALL");
  const [liveOnly, setLiveOnly] = useState(false);
  const [expanded, setExpanded] = useState(false);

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

  const activeNations = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of activeDay?.rows ?? []) {
      const seen = new Set<string>();
      for (const n of [row.homeNation, row.awayNation]) {
        const code = (n ?? "").trim().toUpperCase();
        if (!code || code === "—" || seen.has(code)) continue;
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
  }, [activeDay]);

  const filteredFixtures = useMemo(() => {
    const source = activeDay?.rows ?? [];
    return source.filter((row) => {
      if (liveOnly && row.state !== "live") return false;
      if (circuit === "FOLLOWING") {
        if (!matchesFollowed(row)) return false;
      } else if (circuit !== "ALL" && row.circuit !== circuit) {
        return false;
      }
      if (nation !== "ALL") {
        const h = (row.homeNation ?? "").trim().toUpperCase();
        const a = (row.awayNation ?? "").trim().toUpperCase();
        if (h !== nation && a !== nation) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDay, circuit, liveOnly, nation, followedCodes, followedNames]);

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

  const visibleLimit = expanded ? filteredFixtures.length : 14;
  const visibleFixtures = filteredFixtures.slice(0, visibleLimit);

  const selectDay = (next: HomeDaySlice["key"], resetFilters = false) => {
    setDayKey(next);
    setUserPickedDay(true);
    setExpanded(false);
    setNation("ALL");
    if (resetFilters) {
      setCircuit("ALL");
      setLiveOnly(false);
    }
  };

  return (
    <section aria-label="Daily matches and fixtures">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("Matches & Results")}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {autoSwitchedFromToday && (
              <span className="text-foreground/80">No matches today · Showing </span>
            )}
            {activeDay?.label} · {filteredFixtures.length}{" "}
            {filteredFixtures.length === 1 ? "match" : "matches"}
          </p>
        </div>

        <Tabs
          value={effectiveDayKey}
          onValueChange={(v) => selectDay(v as HomeDaySlice["key"])}
        >
          <TabsList>
            {days.map((d) => (
              <TabsTrigger key={d.key} value={d.key} className="gap-1.5">
                <span>{t(d.shortLabel)}</span>
                {d.rows.length > 0 && (
                  <span className="mono text-[11px] opacity-65">{d.rows.length}</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <Tabs
          value={circuit}
          onValueChange={(v) => {
            setCircuit(v as CircuitFilter);
            setExpanded(false);
          }}
        >
          <TabsList>
            <TabsTrigger value="ALL">{t("All")}</TabsTrigger>
            <TabsTrigger value="PBA" className="gap-1">
              <span>PBA</span>
              {circuitCounts.PBA > 0 && (
                <span className="mono text-[10px] opacity-60">{circuitCounts.PBA}</span>
              )}
            </TabsTrigger>
            <TabsTrigger value="LPBA" className="gap-1">
              <span>LPBA</span>
              {circuitCounts.LPBA > 0 && (
                <span className="mono text-[10px] opacity-60">{circuitCounts.LPBA}</span>
              )}
            </TabsTrigger>
            <TabsTrigger value="TEAM" className="gap-1">
              <span>{t("Team")}</span>
              {circuitCounts.TEAM > 0 && (
                <span className="mono text-[10px] opacity-60">{circuitCounts.TEAM}</span>
              )}
            </TabsTrigger>
            {followedPlayers.length > 0 && (
              <TabsTrigger value="FOLLOWING" className="gap-1">
                <Star className="size-3 fill-amber-500 text-amber-500" aria-hidden="true" />
                <span>{t("Following")}</span>
                {circuitCounts.FOLLOWING > 0 && (
                  <span className="mono text-[10px] opacity-60">{circuitCounts.FOLLOWING}</span>
                )}
              </TabsTrigger>
            )}
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleTimeMode}
            title={timeMode === "local" ? t("Local time") : t("KST time")}
            className="h-9 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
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
            className="h-9 gap-1.5 text-xs"
          >
            <Radio className={`size-3.5 ${liveOnly ? "text-white" : "text-red-500"}`} />
            <span>{t("Live")}{liveTotal > 0 ? ` (${liveTotal})` : ""}</span>
          </Button>
        </div>
      </div>

      {activeNations.length > 1 && (
        <div className="no-scrollbar mb-3 flex items-center gap-1.5 overflow-x-auto pb-0.5" aria-label="Filter by nation">
          <button
            type="button"
            onClick={() => {
              setNation("ALL");
              setExpanded(false);
            }}
            aria-pressed={nation === "ALL"}
            className={`inline-flex h-7 shrink-0 cursor-pointer items-center rounded-md border px-2 text-[11px] font-medium transition-colors ${
              nation === "ALL"
                ? "border-foreground/25 bg-card text-foreground shadow-xs"
                : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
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
                setExpanded(false);
              }}
              aria-pressed={nation === code}
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                nation === code
                  ? "border-foreground/25 bg-card text-foreground shadow-xs"
                  : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
              }`}
            >
              <i className={flagClass(code)} aria-hidden="true" />
              <span className="mono">{code}</span>
              <span className="mono text-[10px] opacity-60">{count}</span>
            </button>
          ))}
        </div>
      )}

      <Card className="overflow-hidden">
        {filteredFixtures.length > 0 ? (
          <div className="divide-y divide-border">
            {visibleFixtures.map((row) => {
              const isLive = row.state === "live";
              const isFinal = row.state === "final";
              const isNext = row.state === "next";
              const isShootout =
                isFinal && row.homeScore === 2 && row.awayScore === 2;
              return (
                <Link
                  key={row.key}
                  href={row.href}
                  className="group flex flex-col gap-1.5 px-4 py-3 transition-colors hover:bg-accent/50 sm:grid sm:grid-cols-[88px_minmax(0,1fr)] sm:items-center sm:gap-3 md:grid-cols-[96px_minmax(0,1fr)_116px] md:px-5"
                >
                  <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start sm:gap-0.5">
                    <div className="flex items-center gap-2 sm:flex-col sm:items-start sm:gap-0.5">
                      {isLive ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                          <Radio className="size-3" />
                          Live
                        </span>
                      ) : isFinal ? (
                        <span className="mono inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          FT
                          {isShootout && (
                            <span
                              title="Decided by sudden-death shootout (2–2 tie)"
                              className="rounded bg-amber-500/15 px-1 py-0.5 text-[9.5px] font-semibold uppercase text-amber-700 dark:text-amber-300"
                            >
                              SO
                            </span>
                          )}
                        </span>
                      ) : (
                        (() => {
                          const kickoff = formatKickoffDisplay(row.clock, {
                            isoDay: activeDay?.iso,
                            mode: timeMode,
                            hydrated: timeHydrated,
                          });
                          return (
                            <span
                              className="mono whitespace-nowrap text-xs font-semibold text-foreground"
                              title={kickoff.title}
                              suppressHydrationWarning
                            >
                              {kickoff.primary}
                            </span>
                          );
                        })()
                      )}
                      <span className={`text-[11px] font-medium ${circuitColor(row.circuit)}`}>
                        {row.circuitLabel}
                      </span>
                    </div>
                    <span className="text-[11px] text-muted-foreground sm:hidden">
                      {shortRound(row.round)}
                    </span>
                  </div>

                  <div className="duel-spine min-w-0">
                    <div className="flex min-w-0 items-center justify-end gap-2 text-right">
                      <span
                        className={`truncate text-sm ${
                          isFinal && row.homeWon
                            ? "font-semibold text-foreground"
                            : isFinal && row.awayWon
                              ? "font-normal text-muted-foreground"
                              : "font-medium text-foreground"
                        }`}
                      >
                        {row.home}
                      </span>
                      <i className={flagClass(row.homeNation)} aria-hidden="true" />
                    </div>

                    <div className="mono flex flex-col items-center justify-center gap-0.5">
                      {isNext ? (
                        <span className="text-xs text-muted-foreground">vs</span>
                      ) : (
                        <>
                          <span
                            className={`inline-flex min-w-[60px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold ${
                              isLive
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-foreground"
                            }`}
                          >
                            <span className={isFinal && !row.homeWon && row.awayWon ? "opacity-45" : ""}>
                              {row.homeScore ?? 0}
                            </span>
                            <span className="opacity-40">–</span>
                            <span className={isFinal && !row.awayWon && row.homeWon ? "opacity-45" : ""}>
                              {row.awayScore ?? 0}
                            </span>
                          </span>
                          {isLive &&
                            row.homeLivePoints != null &&
                            row.awayLivePoints != null && (
                              <span className="text-[10px] font-medium text-red-600 dark:text-red-400">
                                {row.liveSetNo ? `S${row.liveSetNo} · ` : ""}
                                {row.homeLivePoints}–{row.awayLivePoints}
                              </span>
                            )}
                        </>
                      )}
                    </div>

                    <div className="flex min-w-0 items-center justify-start gap-2 text-left">
                      <i className={flagClass(row.awayNation)} aria-hidden="true" />
                      <span
                        className={`truncate text-sm ${
                          isFinal && row.awayWon
                            ? "font-semibold text-foreground"
                            : isFinal && row.homeWon
                              ? "font-normal text-muted-foreground"
                              : "font-medium text-foreground"
                        }`}
                      >
                        {row.away}
                      </span>
                    </div>
                  </div>

                  <div className="hidden items-center justify-end gap-1.5 text-right text-xs text-muted-foreground md:flex">
                    <span className="truncate">{row.round}</span>
                    <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-foreground">
              {activeDay?.partial
                ? "Match feed did not answer completely for this date."
                : liveOnly
                  ? `No live tables on ${activeDay?.shortLabel.toLowerCase() ?? "this day"} right now.`
                  : circuit !== "ALL"
                    ? `No ${circuit} matches scheduled for ${activeDay?.shortLabel.toLowerCase() ?? "this day"}.`
                    : `No matches scheduled for ${activeDay?.label ?? "this day"}.`}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {alternateDays.length > 0
                ? "Jump straight to the next active matchday or browse the full tour calendar."
                : "Tour play resumes on the next scheduled stop."}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {(circuit !== "ALL" || nation !== "ALL" || liveOnly) && (activeDay?.rows.length ?? 0) > 0 && (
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
                  <Link href="/schedule">Open full tour schedule →</Link>
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-secondary/50 px-5 py-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground">
              Showing {visibleFixtures.length} of {filteredFixtures.length}
            </span>
            {filteredFixtures.length > 14 && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="cursor-pointer font-medium text-foreground underline-offset-2 hover:underline"
              >
                {expanded ? "Show fewer" : `Show all ${filteredFixtures.length}`}
              </button>
            )}
          </div>
          <Link
            href={`/schedule?day=${activeDay?.iso ?? ""}`}
            className="font-medium text-[var(--pba)] hover:underline"
          >
            Full day schedule →
          </Link>
        </div>
      </Card>

      {showTeamRoundFallback && (
        <Card className="mt-4 overflow-hidden" aria-label="Current Team League round fixtures">
          <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-2.5 text-xs">
            <span className="font-semibold text-foreground">
              Current Team League Round
              <span className="ml-1.5 font-mono font-normal text-muted-foreground">
                ({teamFallback.length} fixtures)
              </span>
            </span>
            <Link href="/teams/matches" className="font-medium text-[var(--pba)] hover:underline">
              All round fixtures →
            </Link>
          </div>
          <div className="divide-y divide-border">
            {teamFallback.slice(0, 6).map((row) => {
              const isFinal = row.state === "final";
              return (
                <Link
                  key={row.key}
                  href={row.href}
                  className="group flex items-center justify-between gap-3 px-4 py-2.5 text-xs transition-colors hover:bg-accent/50"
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
        </Card>
      )}
    </section>
  );
}
