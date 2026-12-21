"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { UmbMatch } from "@/lib/umb/types";
import { Card } from "@/components/ui/card";
import { SectionHeading, cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import { UmbKickoffTime, UmbTzSwitcher, useUmbTzMode } from "./umb-time";
import {
  compareUmbMatchesSchedule,
  describeUmbStage,
  federationLabel,
  formatInstantInTimeZone,
  formatUmbPlayerName,
  formatZonedDayHeader,
  isMatchFinished,
  isMatchLive,
  isPlayerTbd,
  parseUmbKickoffDate,
  shiftCalendarDay,
  umbFlagCode,
} from "./umb-format";

const PINNED_COUNTRIES = ["VN", "KR"] as const;

export function UmbHubSchedulePreview({
  matches,
  totalMatchesCount,
  venueTimeZone,
  gameNo,
}: {
  matches: UmbMatch[];
  totalMatchesCount?: number;
  venueTimeZone: string | null;
  gameNo: number | null;
}) {
  const { mode, setMode, hydrated, targetTimeZone } = useUmbTzMode(venueTimeZone);
  const [country, setCountry] = useState<string>("ALL");
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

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

  const matchDayByNo = useMemo(() => {
    const map = new Map<number, string>();
    for (const m of matches) {
      const dt = parseUmbKickoffDate(m.kickoffIso, m.datetime);
      map.set(m.matchNo, dt ? formatInstantInTimeZone(dt, targetTimeZone).isoDay : "tba");
    }
    return map;
  }, [matches, targetTimeZone]);

  const countryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of matches) {
      const seen = new Set<string>();
      for (const p of m.players) {
        if (isPlayerTbd(p)) continue;
        const iso2 = umbFlagCode(p.nationality);
        if (!iso2 || seen.has(iso2)) continue;
        seen.add(iso2);
        counts.set(iso2, (counts.get(iso2) ?? 0) + 1);
      }
    }
    return counts;
  }, [matches]);

  const topOtherCountries = useMemo(
    () =>
      [...countryCounts.entries()]
        .filter(([code]) => !PINNED_COUNTRIES.includes(code as (typeof PINNED_COUNTRIES)[number]))
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 5),
    [countryCounts],
  );

  // When "ALL" is selected, focus on today (or nearest upcoming day) so the preview is concise.
  // When a specific country is chosen, show its next upcoming/live matches across the whole tournament!
  const { displayMatches, focusHeader } = useMemo(() => {
    const byCountry =
      country === "ALL"
        ? matches
        : matches.filter((m) =>
            m.players.some((p) => !isPlayerTbd(p) && umbFlagCode(p.nationality) === country),
          );

    if (country !== "ALL") {
      const sorted = [...byCountry].sort(compareUmbMatchesSchedule);
      return {
        displayMatches: sorted.slice(0, 8),
        focusHeader: `${federationLabel(country)} Schedule`,
      };
    }

    const todayMatches = byCountry.filter((m) => matchDayByNo.get(m.matchNo) === zonedToday.today);
    if (todayMatches.length > 0) {
      const sorted = [...todayMatches].sort(compareUmbMatchesSchedule);
      return {
        displayMatches: sorted.slice(0, 8),
        focusHeader: formatZonedDayHeader(
          zonedToday.today,
          zonedToday.today,
          zonedToday.tomorrow,
          zonedToday.yesterday,
        ).title,
      };
    }

    const upcomingDays = [...new Set(byCountry.map((m) => matchDayByNo.get(m.matchNo) ?? ""))]
      .filter((d) => d && d !== "tba" && d >= zonedToday.today)
      .sort();
    const nextDay = upcomingDays[0];
    if (nextDay) {
      const nextDayMatches = byCountry
        .filter((m) => matchDayByNo.get(m.matchNo) === nextDay)
        .sort(compareUmbMatchesSchedule);
      return {
        displayMatches: nextDayMatches.slice(0, 8),
        focusHeader: formatZonedDayHeader(
          nextDay,
          zonedToday.today,
          zonedToday.tomorrow,
          zonedToday.yesterday,
        ).title,
      };
    }

    const fallback = [...byCountry].sort(compareUmbMatchesSchedule);
    return {
      displayMatches: fallback.slice(0, 8),
      focusHeader: "Scheduled Matches",
    };
  }, [matches, country, matchDayByNo, zonedToday]);

  if (matches.length === 0) return null;

  const scheduleHref = `/umb/schedule${
    country !== "ALL" || gameNo
      ? `?${new URLSearchParams({
          ...(gameNo ? { gameNo: String(gameNo) } : {}),
          ...(country !== "ALL" ? { country } : {}),
        }).toString()}`
      : ""
  }`;

  return (
    <section aria-label="UMB match schedule preview">
      <SectionHeading
        eyebrow="Match Schedule"
        title={focusHeader}
        action={
          <Link
            href={scheduleHref}
            prefetch={false}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--pba)] hover:underline"
          >
            <span>
              {country !== "ALL"
                ? `All ${country} matches`
                : `Full schedule (${totalMatchesCount ?? matches.length})`}
            </span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <Card className="mt-3 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/30 px-4 py-2.5">
          <div
            className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
            role="group"
            aria-label="Quick country filter"
          >
            <button
              type="button"
              onClick={() => setCountry("ALL")}
              aria-pressed={country === "ALL"}
              className={cn(
                "inline-flex min-h-[30px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[26px]",
                country === "ALL"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              All
            </button>
            {PINNED_COUNTRIES.map((code) => {
              const count = countryCounts.get(code) ?? 0;
              const active = country === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCountry(active ? "ALL" : code)}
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
                  <span className="font-mono text-[10px]">{count}</span>
                </button>
              );
            })}
            {topOtherCountries.map(([code, count]) => {
              const active = country === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCountry(active ? "ALL" : code)}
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
                  <span className="font-mono text-[10px]">{count}</span>
                </button>
              );
            })}
          </div>

          <UmbTzSwitcher
            mode={mode}
            onChange={setMode}
            venueTimeZone={venueTimeZone}
            hydrated={hydrated}
          />
        </div>

        {displayMatches.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-muted-foreground">
            No {country !== "ALL" ? `${federationLabel(country)} ` : ""}matches scheduled in this tournament.
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {displayMatches.map((m) => {
              const p1 = m.players[0];
              const p2 = m.players[1];
              const live = isMatchLive(m);
              const finished = isMatchFinished(m);
              const stage = describeUmbStage(m.stageType, m.stageName);

              const matchHref = m.hasRecord
                ? `/umb/matches/${m.matchNo}${m.gameNo > 0 ? `?game=${m.gameNo}` : ""}`
                : m.gameNo > 0
                  ? `/umb/tournaments/${m.gameNo}`
                  : null;

              return (
                <li
                  key={m.matchNo}
                  className="flex flex-col gap-2 px-3.5 py-3 transition-colors hover:bg-accent/45 sm:flex-row sm:items-center sm:gap-3 sm:px-4"
                >
                  <div className="flex items-center justify-between gap-2 sm:block sm:w-[116px] sm:shrink-0">
                    <p
                      className={cn(
                        "font-mono text-xs font-medium tabular-nums",
                        live
                          ? "font-semibold text-red-700 dark:text-red-400"
                          : finished
                            ? "text-muted-foreground"
                            : "text-foreground",
                      )}
                    >
                      {live ? (
                        "Live"
                      ) : finished ? (
                        "FT"
                      ) : (
                        <UmbKickoffTime
                          kickoffIso={m.kickoffIso}
                          datetime={m.datetime}
                          venueTimeZone={venueTimeZone}
                          mode={mode}
                          showDate={country !== "ALL"}
                        />
                      )}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {stage.label}
                      {m.tableNo > 0 ? ` · T${m.tableNo}` : ""}
                    </p>
                  </div>

                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {[p1, p2].map((pl, idx) => {
                        const tbd = isPlayerTbd(pl);
                        const won = finished && pl?.result === "WIN";
                        const highlighted =
                          !tbd && country !== "ALL" && umbFlagCode(pl?.nationality) === country;
                        const playerName = formatUmbPlayerName(pl);
                        return (
                          <div
                            key={`${m.matchNo}-${idx}`}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              {tbd ? (
                                <span className="italic text-muted-foreground">TBD (Qualifier)</span>
                              ) : (
                                <>
                                  <UmbPlayerAvatar
                                    photoUrl={pl!.photoUrl}
                                    name={playerName}
                                    size="xs"
                                  />
                                  <UmbCountryFlag code={pl!.nationality} />
                                  {pl!.playerNo > 0 ? (
                                    <Link
                                      href={`/umb/players/${pl!.playerNo}`}
                                      prefetch={false}
                                      className={cn(
                                        "break-words leading-snug hover:text-[var(--pba)] hover:underline",
                                        won || highlighted
                                          ? "font-semibold text-foreground"
                                          : "text-muted-foreground",
                                      )}
                                    >
                                      {playerName}
                                    </Link>
                                  ) : (
                                    <span
                                      className={cn(
                                        "break-words leading-snug",
                                        won || highlighted
                                          ? "font-semibold text-foreground"
                                          : "text-muted-foreground",
                                      )}
                                    >
                                      {playerName}
                                    </span>
                                  )}
                                </>
                              )}
                            </span>
                            <span
                              className={cn(
                                "shrink-0 font-mono tabular-nums",
                                won ? "font-bold text-foreground" : "text-muted-foreground",
                              )}
                            >
                              {!tbd && (finished || live) ? pl!.score : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {matchHref && (
                      <Link
                        href={matchHref}
                        prefetch={false}
                        className="inline-flex min-h-[28px] min-w-[28px] shrink-0 items-center justify-center rounded text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-[var(--pba)]"
                        aria-label={m.hasRecord ? "Open match scorecard" : "Open tournament draw"}
                        title={m.hasRecord ? "Scorecard" : "Tournament draw"}
                      >
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="border-t border-border bg-secondary/20 px-4 py-2.5 text-center">
          <Link
            href={scheduleHref}
            prefetch={false}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--pba)] hover:underline"
          >
            <span>
              Open full {country !== "ALL" ? `${federationLabel(country)} ` : ""}player schedule (Chronological &amp; By Player)
            </span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </Card>
    </section>
  );
}
