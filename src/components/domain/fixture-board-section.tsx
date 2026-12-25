import Link from "@/components/ui/link";
import { ArrowRight } from "lucide-react";
import { SafeImage } from "@/components/ui/safe-image";
import { cn } from "@/components/ui/primitives";
import { KickoffTime } from "@/components/site/kickoff-time";
import { eventArtSrcSet, eventArtUrl } from "@/lib/event-art";
import { initials } from "@/lib/format";
import { formatKickoffDisplay } from "@/lib/prefs";
import {
  fixtureLeaguePoints,
  parseFixtureStamp,
  type MatchdayGroup,
} from "@/lib/team-fixtures";

export interface FixtureClub {
  name: string;
  shortName?: string;
  logo: string | null;
}

export function MatchdaySection({
  group,
  today,
  season,
  round,
  timeMode,
  hydrated,
  focusClubCode,
  clubInfo,
}: {
  group: MatchdayGroup;
  today?: string;
  season?: string;
  round?: string;
  timeMode: "local" | "kst";
  hydrated: boolean;
  focusClubCode: string;
  clubInfo: (code: string | null, fallback: string) => FixtureClub;
}) {
  const isToday = group.key === today;
  const statusLabel =
    group.upcomingCount > 0 && group.playedCount > 0
      ? `${group.playedCount} final · ${group.upcomingCount} upcoming`
      : group.upcomingCount > 0
        ? `${group.upcomingCount} scheduled`
        : `${group.rows.length} ${group.rows.length === 1 ? "match" : "matches"}`;

  return (
    <section>
      <header className="sticky top-16 z-10 flex items-center justify-between gap-3 border-y border-border/70 bg-secondary/95 px-3.5 py-2 backdrop-blur-md first:border-t-0 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          {group.dayNumber !== null && (
            <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-foreground">
              Day {group.dayNumber}
            </span>
          )}
          {group.dayNumber !== null && (
            <span aria-hidden="true" className="text-border">·</span>
          )}
          <span className="truncate font-mono text-[12px] font-medium tabular-nums text-muted-foreground">
            {group.dateLabel}
          </span>
          {isToday && (
            <span className="inline-flex items-center gap-1 font-mono text-[12px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden="true" />
              Today
            </span>
          )}
        </div>
        <span className="shrink-0 font-mono text-[12px] tabular-nums text-muted-foreground">
          {statusLabel}
        </span>
      </header>

      <ul className="divide-y divide-border/60">
        {group.rows.map((fixture, index) => {
          const home = clubInfo(fixture.home.clubCode, fixture.home.name);
          const away = clubInfo(fixture.away.clubCode, fixture.away.name);
          const query = new URLSearchParams({
            ...(season ? { season } : {}),
            ...(round ? { round } : {}),
          }).toString();
          const link = fixture.gameNo
            ? `/teams/matches/${encodeURIComponent(fixture.gameNo)}${query ? `?${query}` : ""}`
            : null;
          const stamp = parseFixtureStamp(fixture.playedAt);
          const clock = stamp
            ? formatKickoffDisplay(stamp.clock, {
                isoDay: stamp.isoDay,
                mode: timeMode,
                hydrated,
              })
            : null;
          const displayClock = clock ? clock.primary.replace(/\s*KST$/, "") : "TBA";
          const displayHour = /^\d{2}:/.test(displayClock) ? Number(displayClock.slice(0, 2)) : null;
          const showNextDay = Boolean(stamp?.afterMidnight && (displayHour === null || displayHour < 5));
          const pts = fixtureLeaguePoints(fixture);
          const drawn = fixture.played && fixture.home.sets === fixture.away.sets;
          const homeDim = fixture.played && !fixture.home.won && !drawn;
          const awayDim = fixture.played && !fixture.away.won && !drawn;
          const focusWon =
            focusClubCode && fixture.played
              ? (fixture.home.clubCode === focusClubCode && fixture.home.won) ||
                (fixture.away.clubCode === focusClubCode && fixture.away.won)
              : null;

          return (
            <li key={fixture.gameNo ?? `fixture-${group.key}-${index}`}>
              <div className="group relative px-3.5 py-2.5 transition-colors hover:bg-accent/45 sm:px-4 sm:py-3">
                {/* Desktop duel layout */}
                <div className="hidden grid-cols-[84px_minmax(0,1fr)_90px_minmax(0,1fr)_48px] items-center gap-2.5 sm:grid">
                  <div className="min-w-0">
                    {stamp ? (
                      <p className="font-mono text-[12px] font-medium leading-tight tabular-nums text-foreground">
                        <KickoffTime clock={stamp.clock} date={stamp.isoDay} showZone />
                      </p>
                    ) : (
                      <p className="font-mono text-xs font-medium leading-tight tabular-nums text-foreground">
                        TBA
                      </p>
                    )}
                    {showNextDay && (
                      <p
                        className="font-mono text-[12px] leading-tight text-muted-foreground"
                        title={`Finished after midnight (${clock?.title ?? fixture.playedAt})`}
                      >
                        +1d
                      </p>
                    )}
                  </div>

                  {/* Home club (right aligned) */}
                  <div className="flex min-w-0 items-center justify-end gap-2.5">
                    <div className="min-w-0 text-right">
                      <p
                        title={home.name}
                        className={cn(
                          "truncate text-[14px] leading-snug",
                          fixture.played && fixture.home.won
                            ? "font-semibold text-foreground"
                            : homeDim
                              ? "text-muted-foreground"
                              : "font-medium text-foreground",
                          focusClubCode && fixture.home.clubCode === focusClubCode && "underline decoration-border underline-offset-2",
                        )}
                      >
                        {home.shortName || home.name}
                      </p>
                      {fixture.played && fixture.home.average !== null && (
                        <p className="font-mono text-[12px] leading-tight tabular-nums text-muted-foreground">
                          AVG {fixture.home.average.toFixed(3)}
                          {fixture.home.highRun !== null ? ` · HR ${fixture.home.highRun}` : ""}
                        </p>
                      )}
                    </div>
                    <ClubLogo src={home.logo} name={home.name} className="h-6 w-6" />
                  </div>

                  {/* Center score & league points */}
                  <div className="text-center">
                    {fixture.played ? (
                      <>
                        <div className="inline-flex items-center justify-center gap-1 rounded-md border border-border/80 bg-secondary/50 px-2.5 py-0.5 font-mono text-sm font-semibold leading-tight tabular-nums">
                          <span
                            className={
                              fixture.home.won
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-muted-foreground"
                            }
                          >
                            {fixture.home.sets ?? "–"}
                          </span>
                          <span className="text-xs font-normal text-muted-foreground">–</span>
                          <span
                            className={
                              fixture.away.won
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-muted-foreground"
                            }
                          >
                            {fixture.away.sets ?? "–"}
                          </span>
                        </div>
                        {pts && (
                          <p
                            className={cn(
                              "mt-0.5 font-mono text-[12px] leading-none tabular-nums",
                              pts.isFullDistance
                                ? "font-medium text-amber-700 dark:text-amber-400"
                                : "text-muted-foreground",
                            )}
                            title={
                              pts.isFullDistance
                                ? "Full 7-set match: 2 pts winner, 1 pt loser"
                                : "Regulation win: 3 pts winner, 0 pts loser"
                            }
                          >
                            {pts.homePts}–{pts.awayPts} pts
                          </p>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="inline-block rounded-md border border-border/70 bg-secondary/35 px-2.5 py-0.5 font-mono text-[12px] font-medium text-muted-foreground">
                          vs
                        </span>
                        <p className="mt-0.5 text-[12px] leading-none text-muted-foreground">
                          Scheduled
                        </p>
                      </>
                    )}
                  </div>

                  {/* Away club (left aligned) */}
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ClubLogo src={away.logo} name={away.name} className="h-6 w-6" />
                    <div className="min-w-0">
                      <p
                        title={away.name}
                        className={cn(
                          "truncate text-[14px] leading-snug",
                          fixture.played && fixture.away.won
                            ? "font-semibold text-foreground"
                            : awayDim
                              ? "text-muted-foreground"
                              : "font-medium text-foreground",
                          focusClubCode && fixture.away.clubCode === focusClubCode && "underline decoration-border underline-offset-2",
                        )}
                      >
                        {away.shortName || away.name}
                      </p>
                      {fixture.played && fixture.away.average !== null && (
                        <p className="font-mono text-[12px] leading-tight tabular-nums text-muted-foreground">
                          AVG {fixture.away.average.toFixed(3)}
                          {fixture.away.highRun !== null ? ` · HR ${fixture.away.highRun}` : ""}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right match # / W-L indicator / hover arrow */}
                  <div className="flex items-center justify-end gap-1.5 text-right">
                    {focusWon !== null ? (
                      <span
                        className={cn(
                          "inline-grid h-5 w-5 place-items-center rounded font-mono text-[12px] font-bold",
                          focusWon
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            : "bg-secondary text-muted-foreground",
                        )}
                      >
                        {focusWon ? "W" : "L"}
                      </span>
                    ) : (
                      <span className="font-mono text-[12px] tabular-nums text-muted-foreground">
                        #{fixture.gameNo ?? "—"}
                      </span>
                    )}
                    {link && (
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </div>

                {/* Mobile compact layout (zero overflow at 390px) */}
                <div className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-2 sm:hidden">
                  <div className="min-w-0">
                    {stamp ? (
                      <p className="font-mono text-[12px] font-medium leading-tight tabular-nums text-foreground">
                        <KickoffTime clock={stamp.clock} date={stamp.isoDay} showZone />
                      </p>
                    ) : (
                      <p className="font-mono text-[12px] font-medium leading-tight tabular-nums text-foreground">
                        TBA
                      </p>
                    )}
                    <p className="font-mono text-[12px] leading-tight tabular-nums text-muted-foreground">
                      {showNextDay ? "+1d" : `#${fixture.gameNo ?? "—"}`}
                    </p>
                  </div>

                  <div className="grid min-w-0 gap-1">
                    <MobileSideLine
                      name={home.shortName || home.name}
                      logo={home.logo}
                      won={fixture.played && fixture.home.won}
                      dim={homeDim}
                    />
                    <MobileSideLine
                      name={away.shortName || away.name}
                      logo={away.logo}
                      won={fixture.played && fixture.away.won}
                      dim={awayDim}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    {pts?.isFullDistance && (
                      <span className="font-mono text-[12px] font-semibold text-amber-700 dark:text-amber-400">
                        7s
                      </span>
                    )}
                    <div className="flex flex-col items-end">
                      <MobileScore value={fixture.played ? fixture.home.sets : null} won={fixture.played && fixture.home.won} />
                      <MobileScore value={fixture.played ? fixture.away.sets : null} won={fixture.played && fixture.away.won} />
                    </div>
                  </div>
                </div>

                {link && (
                  <Link
                    href={link}
                    aria-label={`${home.name} vs ${away.name}${fixture.played ? `, ${fixture.home.sets}–${fixture.away.sets}` : ", scheduled"}`}
                    className="absolute inset-0 z-[1] rounded-sm focus-visible:z-[3]"
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function MobileSideLine({
  name,
  logo,
  won,
  dim,
}: {
  name: string;
  logo: string | null;
  won: boolean;
  dim: boolean;
}) {
  return (
    <span className="flex h-[21px] min-w-0 items-center gap-2">
      <ClubLogo src={logo} name={name} className="h-[18px] w-[18px]" />
      <span
        className={cn(
          "min-w-0 truncate text-[14px] leading-none",
          won ? "font-semibold text-foreground" : dim ? "text-muted-foreground" : "text-foreground",
        )}
      >
        {name}
      </span>
    </span>
  );
}

export function ClubLogo({
  src,
  name,
  className,
}: {
  src: string | null;
  name: string;
  className?: string;
}) {
  // Shown at 18-24px.
  const resolved = src ? (eventArtUrl(src, 24) ?? src) : null;
  const resolvedSrcSet = src ? eventArtSrcSet(src, [48, 72]) : undefined;
  if (!resolved) {
    return (
      <span
        className={cn(
          "inline-grid shrink-0 place-items-center rounded border border-border bg-secondary font-mono text-[9px] font-semibold text-muted-foreground",
          className,
        )}
        aria-hidden="true"
      >
        {initials(name)}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden rounded border border-border bg-white p-0.5",
        className,
      )}
    >
      <SafeImage
        src={resolved}
        srcSet={resolvedSrcSet}
        alt=""
        revealOnLoad
        className="h-full w-full bg-white object-contain"
        fallback={
          <span className="font-mono text-[8.5px] font-semibold text-zinc-600" aria-hidden="true">
            {initials(name)}
          </span>
        }
      />
    </span>
  );
}

function MobileScore({ value, won }: { value: number | null | undefined; won: boolean }) {
  return (
    <span
      className={cn(
        "flex h-[21px] w-4 items-center justify-end font-mono text-sm font-semibold tabular-nums",
        value === null || value === undefined
          ? "text-muted-foreground"
          : won
            ? "text-emerald-700 dark:text-emerald-400"
            : "text-muted-foreground",
      )}
    >
      {value ?? "–"}
    </span>
  );
}
