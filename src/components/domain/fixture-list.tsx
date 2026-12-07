import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TeamLogo } from "@/components/ui/media";
import { EmptyState, cn } from "@/components/ui/primitives";
import { KickoffTime } from "@/components/site/kickoff-time";
import {
  compareFixturesChrono,
  fixtureLeaguePoints,
  groupFixturesByMatchday,
  parseFixtureStamp,
} from "@/lib/team-fixtures";
import type { TeamFixture } from "@/lib/pba/team-matches";

export interface FixtureClub {
  name: string;
  shortName?: string;
  logo: string | null;
}

export function FixtureList({
  fixtures,
  allRoundFixtures,
  clubs,
  season,
  round,
  grouped = true,
  order = "asc",
  focusClubCode,
  emptyTitle = "No fixtures published",
  emptyDescription,
}: {
  fixtures: TeamFixture[];
  /** Full round fixture list so Day 1..9 labels stay accurate on filtered subsets. */
  allRoundFixtures?: TeamFixture[];
  clubs?: Map<string, FixtureClub>;
  season?: string;
  round?: string;
  /** Group cards into Matchday sections when multiple competition days are present. */
  grouped?: boolean;
  order?: "asc" | "desc";
  /** Highlight results from a specific club's perspective (e.g. on `/teams/[code]`). */
  focusClubCode?: string;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  if (fixtures.length === 0) {
    return <EmptyState className="border-0" title={emptyTitle} description={emptyDescription} />;
  }

  const club = (code: string | null, fallback: string): FixtureClub => {
    const known = code ? clubs?.get(code) : undefined;
    return known ?? { name: fallback, shortName: fallback, logo: null };
  };

  const href = (fixture: TeamFixture) => {
    if (!fixture.gameNo) return null;
    const search = new URLSearchParams();
    if (season) search.set("season", season);
    if (round) search.set("round", round);
    const query = search.toString();
    return `/teams/matches/${encodeURIComponent(fixture.gameNo)}${query ? `?${query}` : ""}`;
  };

  const groups = groupFixturesByMatchday(fixtures, {
    allRoundFixtures,
    order,
  });

  // Build quick lookup from matchday key -> { dayNumber, dateLabel } for flat chronological cards.
  const dayMeta = new Map<string, { dayNumber: number | null; dateLabel: string }>();
  for (const g of groups) {
    dayMeta.set(g.key, { dayNumber: g.dayNumber, dateLabel: g.dateLabel });
  }

  const renderCard = (fixture: TeamFixture, index: number, showDayInHeader: boolean) => {
    const home = club(fixture.home.clubCode, fixture.home.name);
    const away = club(fixture.away.clubCode, fixture.away.name);
    const link = href(fixture);
    const key = fixture.gameNo ?? `fixture-${index}`;
    const stamp = parseFixtureStamp(fixture.playedAt);
    const meta = stamp ? dayMeta.get(stamp.matchday) : undefined;
    const pts = fixtureLeaguePoints(fixture);
    const focusWon =
      focusClubCode && fixture.played
        ? (fixture.home.clubCode === focusClubCode && fixture.home.won) ||
          (fixture.away.clubCode === focusClubCode && fixture.away.won)
        : null;

    const headerLeft = showDayInHeader && meta?.dayNumber
      ? `Day ${meta.dayNumber} · ${meta.dateLabel}`
      : fixture.gameNo
        ? `Match #${fixture.gameNo}`
        : "Scheduled";

    const body = (
      <>
        <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
          <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {focusWon !== null && (
              <span
                className={cn(
                  "inline-grid h-4 w-4 shrink-0 place-items-center rounded text-[10px] font-bold",
                  focusWon
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                {focusWon ? "W" : "L"}
              </span>
            )}
            <span className="truncate">{headerLeft}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums text-muted-foreground">
            {stamp ? (
              <>
                <KickoffTime clock={stamp.clock} date={stamp.isoDay} />
                {stamp.afterMidnight ? <span>(+1d)</span> : null}
              </>
            ) : fixture.played ? (
              "Final"
            ) : (
              "Scheduled"
            )}
          </span>
        </div>

        <div className="mt-3 space-y-2.5">
          {([home, away] as const).map((side, position) => {
            const competitor = position === 0 ? fixture.home : fixture.away;
            const isFocused = Boolean(focusClubCode && competitor.clubCode === focusClubCode);
            return (
              <div key={position} className="flex min-w-0 items-center gap-2.5">
                <TeamLogo src={side.logo} name={side.name} size="xs" />
                <span
                  title={side.name}
                  className={cn(
                    "min-w-0 flex-1 truncate text-[13.5px]",
                    competitor.won
                      ? "font-semibold text-foreground"
                      : fixture.played
                        ? "text-muted-foreground"
                        : "font-medium text-foreground",
                    isFocused && "underline decoration-border underline-offset-2",
                  )}
                >
                  {side.shortName || side.name}
                </span>
                {fixture.played ? (
                  <span className="shrink-0 text-right font-mono tabular-nums">
                    <span
                      className={cn(
                        "text-base font-semibold",
                        competitor.won ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground",
                      )}
                    >
                      {competitor.sets ?? "–"}
                    </span>
                    {competitor.average !== null && (
                      <span className="ml-2 hidden text-[11px] text-muted-foreground sm:inline">
                        {competitor.average.toFixed(3)} · HR {competitor.highRun ?? "—"}
                      </span>
                    )}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>

        {link ? (
          <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5 text-xs">
            <span
              className={cn(
                "font-mono text-[11px] tabular-nums",
                pts?.isFullDistance
                  ? "font-medium text-amber-700 dark:text-amber-400"
                  : "text-muted-foreground",
              )}
            >
              {pts
                ? `${pts.homePts}–${pts.awayPts} pts${pts.isFullDistance ? " (7 sets)" : ""}`
                : fixture.played
                  ? "Final"
                  : "Scheduled"}
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-foreground">
              {fixture.played ? "Bouts" : "Details"}
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </span>
          </div>
        ) : (
          <p className="mt-2.5 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
            Bout scorecard not published yet.
          </p>
        )}
      </>
    );

    return (
      <li key={key} className="min-w-0">
        {link ? (
          <Link
            prefetch={false}
            href={link}
            className="flex h-full min-w-0 flex-col rounded-xl border border-border bg-card p-4 transition-colors hover:bg-accent/40 hover:no-underline"
            aria-label={`${home.name} against ${away.name}${fixture.played ? `, ${fixture.home.sets}–${fixture.away.sets}` : ", scheduled"}`}
          >
            {body}
          </Link>
        ) : (
          <div className="flex h-full min-w-0 flex-col rounded-xl border border-border bg-card p-4">
            {body}
          </div>
        )}
      </li>
    );
  };

  // Use grouped matchday headers when requested and multiple matchdays are present.
  if (grouped && groups.length > 1) {
    return (
      <div className="space-y-6">
        {groups.map((group) => (
          <section key={group.key}>
            <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-border/70 pb-1.5">
              <h3 className="flex items-center gap-2 text-xs">
                {group.dayNumber !== null && (
                  <span className="font-mono font-semibold uppercase tracking-wider text-foreground">
                    Day {group.dayNumber}
                  </span>
                )}
                {group.dayNumber !== null && <span className="text-border">·</span>}
                <span className="font-mono text-muted-foreground">{group.dateLabel}</span>
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {group.rows.length} {group.rows.length === 1 ? "match" : "matches"}
              </span>
            </div>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {group.rows.map((fixture, idx) => renderCard(fixture, idx, false))}
            </ul>
          </section>
        ))}
      </div>
    );
  }

  // Flat chronological grid (e.g. club's 9-match schedule or same-day sibling cards).
  const ordered =
    order === "desc"
      ? [...fixtures].sort((a, b) => compareFixturesChrono(b, a))
      : [...fixtures].sort(compareFixturesChrono);

  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {ordered.map((fixture, idx) => renderCard(fixture, idx, Boolean(focusClubCode || groups.length > 1)))}
    </ul>
  );
}
