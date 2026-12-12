import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  calendarForSeason,
  calendarSeasons,
  eventsOnDay,
  nextActiveDay,
  previousActiveDay,
  type CalendarEvent,
} from "@/lib/pba/calendar";
import { trackFailures } from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { getCurrentSeason } from "@/lib/pba/service";
import { LEAGUES, leagueByCode, leagueShort } from "@/lib/normalize";
import { circuitTone } from "@/lib/circuit-tone";
import { fmtRange, grouped, isoDay, kstDay, parseIsoDay, relativeDay, shiftIsoDay } from "@/lib/format";
import { ArrowRight } from "lucide-react";
import { DateRail, DateStrip } from "@/components/domain/date-rail";
import { FilterRow, PageHeader } from "@/components/domain/filter-bar";
import { Panel, EmptyState, LiveChip, cn } from "@/components/ui/primitives";
import { TodayMatches, type TodayMatchesBoard } from "@/components/domain/today-matches";
import { TimeModeToggle } from "@/components/site/kickoff-time";
import { flagClass } from "@/lib/flag";
import { getDayBoard, type DayBoard, type MatchState } from "@/lib/pba/matches-on-day";
import { getUmbTournaments } from "@/lib/umb/service";
import type { UmbTournament } from "@/lib/umb/types";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Schedule",
  description:
    "The full PBA and LPBA 3-cushion tour calendar — every event of every season, by date, with venue and prize money.",
  alternates: { canonical: "/schedule" },
  openGraph: {
    title: "Schedule — PBA Hub",
    description:
      "The full PBA and LPBA 3-cushion tour calendar — every event of every season, by date, with venue and prize money.",
    type: "website",
  },
};

interface PageProps {
  searchParams: Promise<{ season?: string; league?: string; day?: string }>;
}

export default async function SchedulePage({ searchParams }: PageProps) {
  const params = await searchParams;
  const { season, failures } = await trackFailures(async () => {
    const season = await getCurrentSeason();
    return { season, failures: getRequestFailures() };
  });
  const seasons = calendarSeasons();
  const seasonCode = params.season && seasons.some((s) => s.code === params.season) ? params.season : season.SeasonCode;
  const today = kstDay();

  const seasonEvents = calendarForSeason(seasonCode);
  const league = params.league && LEAGUES.some((entry) => entry.code === params.league) ? params.league : "";
  const scoped = league ? seasonEvents.filter((event) => event.league === league) : seasonEvents;

  const requestedDay = params.day && parseIsoDay(params.day) ? params.day : null;
  const focusDay =
    requestedDay ?? nextActiveDay(today, scoped) ?? previousActiveDay(today, scoped) ?? today;

  const onFocus = eventsOnDay(focusDay, scoped);
  const onFocusIds = new Set(onFocus.map((event) => event.id));
  const liveNow = scoped.filter((event) => event.status === "live");
  const liveExtra = liveNow.filter((event) => !onFocusIds.has(event.id));
  const upcoming = scoped.filter((event) => event.status === "upcoming");
  const done = scoped.filter((event) => event.status === "completed").reverse();

  const datedStarts = scoped
    .map((event) => isoDay(event.start))
    .filter((d): d is string => Boolean(d))
    .sort();
  const datedEnds = scoped
    .map((event) => isoDay(event.end ?? event.start))
    .filter((d): d is string => Boolean(d))
    .sort();
  const minSeasonDay = datedStarts[0] ?? null;
  const maxSeasonDay = datedEnds[datedEnds.length - 1] ?? null;

  const defaultFrom = shiftIsoDay(today, -14);
  const defaultTo = shiftIsoDay(today, 60);
  const inCurrentSeasonWindow =
    minSeasonDay !== null &&
    maxSeasonDay !== null &&
    today >= shiftIsoDay(minSeasonDay, -30) &&
    today <= shiftIsoDay(maxSeasonDay, 14);

  let railFrom: string;
  let railTo: string;
  if (inCurrentSeasonWindow) {
    const railAnchor = focusDay >= defaultFrom && focusDay <= defaultTo ? today : focusDay;
    railFrom = shiftIsoDay(railAnchor, -14);
    railTo = shiftIsoDay(railAnchor, 60);
  } else if (minSeasonDay && maxSeasonDay) {
    const unclampedTo = shiftIsoDay(focusDay, 37);
    railTo = unclampedTo > maxSeasonDay ? maxSeasonDay : unclampedTo;
    const unclampedFrom = shiftIsoDay(railTo, -74);
    railFrom = unclampedFrom < minSeasonDay ? minSeasonDay : unclampedFrom;
    if (focusDay < railFrom) railFrom = focusDay;
    if (focusDay > railTo) railTo = focusDay;
  } else {
    railFrom = shiftIsoDay(focusDay, -14);
    railTo = shiftIsoDay(focusDay, 60);
  }

  const railDays = daysBetween(railFrom, railTo);
  const counts = new Map<string, number>();
  for (const day of railDays) {
    const onDay = eventsOnDay(day, scoped).length;
    if (onDay > 0) counts.set(day, onDay);
  }

  const query = (next: { season?: string; league?: string; day?: string }) => {
    const search = new URLSearchParams();
    const finalSeason = next.season ?? seasonCode;
    const finalLeague = next.league ?? league;
    if (finalSeason) search.set("season", finalSeason);
    if (finalLeague) search.set("league", finalLeague);
    if (next.day) search.set("day", next.day);
    const qs = search.toString();
    return qs ? `/schedule?${qs}` : "/schedule";
  };

  const circuitOptions = [
    { value: "", label: "All", count: seasonEvents.length },
    ...LEAGUES.map((entry) => ({
      value: entry.code,
      label: entry.name,
      count: seasonEvents.filter((event) => event.league === entry.code).length,
    })).filter((option) => option.count > 0),
  ];

  return (
    <>
      <PageHeader
        failures={failures}
        eyebrow="Calendar"
        title={`${seasonCode}–${Number(seasonCode) + 1} Tour Schedule`}
        description={`${scoped.length} events${league ? ` on ${leagueByCode(league).name}` : " across all circuits"} · ${liveNow.length > 0 ? `${liveNow.length} live now` : "none live"}`}
      >
        <div className="flex flex-col gap-2">
          <FilterRow
            label="Season"
            basePath="/schedule"
            paramKey="season"
            active={seasonCode}
            params={{ league: league || undefined }}
            options={seasons.map((entry) => ({
              value: entry.code,
              label: `${entry.code}–${Number(entry.code) + 1}`,
            }))}
          />
          <FilterRow
            label="Circuit"
            basePath="/schedule"
            paramKey="league"
            active={league}
            params={{ season: seasonCode }}
            options={circuitOptions}
          />
        </div>
      </PageHeader>

      <div className="wrap pb-10 pt-5">
        {!requestedDay && (
          <Suspense fallback={null}>
            <ActiveUmbBannerSection />
          </Suspense>
        )}

        <div className="mb-3 lg:hidden">
          <DateStrip
            days={railDays}
            counts={counts}
            selected={focusDay}
            today={today}
            hrefFor={(day) => query({ day })}
            label="Dates"
          />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[118px_minmax(0,1fr)_308px]">
          <aside className="hidden lg:block lg:sticky lg:top-20 lg:self-start">
            <DateRail
              days={railDays}
              counts={counts}
              selected={focusDay}
              today={today}
              hrefFor={(day) => query({ day })}
              label="Dates"
              scrollerId="schedule-rail"
            />
          </aside>

          <div className="min-w-0 space-y-5">
            {requestedDay && (
              <Suspense
                key={`${focusDay}-${league}-top`}
                fallback={
                  <Panel title="Matches on this day" meta="loading fixtures…">
                    <div className="space-y-1 py-2" aria-hidden="true">
                      {[0, 1, 2].map((row) => (
                        <div key={row} className="flex animate-pulse items-center gap-3 px-4 py-2.5">
                          <span className="h-3 w-10 rounded bg-secondary" />
                          <span className="h-3 flex-1 rounded bg-secondary" />
                          <span className="h-3 w-6 rounded bg-secondary" />
                        </div>
                      ))}
                    </div>
                  </Panel>
                }
              >
                <DayMatchesPanel day={focusDay} events={scoped} />
              </Suspense>
            )}

            <Panel
              title={relativeDay(focusDay)}
              meta={`${focusDay} · ${onFocus.length} event${onFocus.length === 1 ? "" : "s"}`}
              action={
                focusDay !== today || seasonCode !== season.SeasonCode ? (
                  <Link
                    prefetch={false}
                    href={query({ season: season.SeasonCode, day: today })}
                    className="inline-flex min-h-[38px] items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:no-underline sm:min-h-[32px]"
                  >
                    Today
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : null
              }
            >
              {onFocus.length > 0 ? (
                <ul className="divide-y divide-border/60">
                  {onFocus.map((event) => (
                    <li key={event.id}>
                      <EventRow event={event} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-5 text-sm text-muted-foreground">
                  No event scheduled on this date. Pick another day on the rail, or browse the season list below.
                </p>
              )}
            </Panel>

            {!requestedDay && (
              <Suspense
                key={`${focusDay}-${league}`}
                fallback={
                  <Panel title="Matches on this day" meta="loading fixtures…">
                    <div className="space-y-1 py-2" aria-hidden="true">
                      {[0, 1, 2].map((row) => (
                        <div key={row} className="flex animate-pulse items-center gap-3 px-4 py-2.5">
                          <span className="h-3 w-10 rounded bg-secondary" />
                          <span className="h-3 flex-1 rounded bg-secondary" />
                          <span className="h-3 w-6 rounded bg-secondary" />
                        </div>
                      ))}
                    </div>
                  </Panel>
                }
              >
                <DayMatchesPanel day={focusDay} events={scoped} />
              </Suspense>
            )}

            {requestedDay && (
              <Suspense fallback={null}>
                <ActiveUmbBannerSection />
              </Suspense>
            )}

            {liveExtra.length > 0 && (
              <Panel title="Other live events" meta={String(liveExtra.length)}>
                <ul className="divide-y divide-border/60">
                  {liveExtra.map((event) => (
                    <li key={event.id}>
                      <EventRow event={event} live />
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            <Panel title="Upcoming" meta={String(upcoming.length)}>
              {upcoming.length > 0 ? (
                <SeasonList events={upcoming} />
              ) : (
                <EmptyState className="border-0" title="Nothing upcoming" description="This season has no events left to play." />
              )}
            </Panel>

            <Panel title="Completed" meta={String(done.length)}>
              {done.length > 0 ? (
                <SeasonList events={done} />
              ) : (
                <EmptyState className="border-0" title="No completed events yet" />
              )}
            </Panel>
          </div>

          <aside className="space-y-4">
            <Panel title="Season summary">
              <dl className="grid grid-cols-2 gap-px bg-border/70">
                <div className="bg-card p-3.5">
                  <dt className="text-xs font-medium text-muted-foreground">Events</dt>
                  <dd className="mono mt-0.5 text-lg font-semibold leading-tight tracking-tight text-foreground">
                    {grouped(scoped.length)}
                  </dd>
                </div>
                <div className="bg-card p-3.5">
                  <dt className="text-xs font-medium text-muted-foreground">Live</dt>
                  <dd
                    className={cn(
                      "mono mt-0.5 text-lg font-semibold leading-tight tracking-tight",
                      liveNow.length > 0 ? "text-[var(--win)]" : "text-foreground",
                    )}
                  >
                    {grouped(liveNow.length)}
                  </dd>
                </div>
                <div className="bg-card p-3.5">
                  <dt className="text-xs font-medium text-muted-foreground">Upcoming</dt>
                  <dd className="mono mt-0.5 text-lg font-semibold leading-tight tracking-tight text-foreground">
                    {grouped(upcoming.length)}
                  </dd>
                </div>
                <div className="bg-card p-3.5">
                  <dt className="text-xs font-medium text-muted-foreground">Completed</dt>
                  <dd className="mono mt-0.5 text-lg font-semibold leading-tight tracking-tight text-foreground">
                    {grouped(done.length)}
                  </dd>
                </div>
              </dl>
            </Panel>

            <Panel title="Explore tour">
              <ul className="divide-y divide-border/60">
                {[
                  {
                    href: `/tournaments?season=${encodeURIComponent(seasonCode)}${league ? `&league=${encodeURIComponent(league)}` : ""}`,
                    label: "Tournaments & draws",
                    note: "Champions & brackets",
                  },
                  {
                    href: "/umb/schedule",
                    label: "UMB Player Schedule",
                    note: "World Cup & country schedules",
                  },
                  {
                    href: "/live",
                    label: "Live match centre",
                    note: "Active scoring tables",
                  },
                  {
                    href: `/teams?season=${encodeURIComponent(seasonCode)}`,
                    label: "Team League hub",
                    note: "Standings & fixtures",
                  },
                  {
                    href: `/rankings?season=${encodeURIComponent(seasonCode)}`,
                    label: "Season rankings",
                    note: "Prize & point leaders",
                  },
                ].map((item) => (
                  <li key={item.href}>
                    <Link
                      prefetch={false}
                      href={item.href}
                      className="flex min-h-[40px] items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-accent/50 hover:no-underline sm:min-h-0"
                    >
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium text-foreground">{item.label}</span>
                        <span className="block text-[11px] text-muted-foreground">{item.note}</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          </aside>
        </div>
      </div>
    </>
  );
}

async function ActiveUmbBannerSection() {
  const umbCatalog = await getUmbTournaments().catch(() => ({
    reachable: false,
    tournaments: [] as UmbTournament[],
  }));
  const activeUmbEvents = umbCatalog.tournaments.filter(
    (tournament) => tournament.status.toUpperCase() === "PLAYING",
  );
  if (activeUmbEvents.length === 0) return null;
  return <ActiveUmbBanner tournaments={activeUmbEvents} />;
}

function ActiveUmbBanner({ tournaments }: { tournaments: UmbTournament[] }) {
  const lead = tournaments[0];
  if (!lead) return null;
  const title = lead.titleEn || lead.titleKo || `UMB Event #${lead.gameNo}`;
  const location = [lead.cityEn || lead.cityKo, lead.countryCode].filter(Boolean).join(", ");
  const range = fmtRange(lead.startDate, lead.endDate);
  const scheduleHref = "/umb/schedule";
  const vnHref = "/umb/schedule?country=VN";
  const krHref = "/umb/schedule?country=KR";

  return (
    <section
      aria-label="Active UMB World Tour event"
      className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <LiveChip label="Live UMB" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            UMB World Tour
          </span>
          {tournaments.length > 1 && (
            <span className="mono text-[11px] text-muted-foreground">
              +{tournaments.length - 1} more
            </span>
          )}
        </div>
        <Link
          prefetch={false}
          href={`/umb/tournaments/${lead.gameNo}`}
          className="mt-1 block truncate text-sm font-semibold text-foreground transition-colors hover:text-[var(--pba)] hover:no-underline sm:text-base"
        >
          {title}
        </Link>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {range}
          {location && (
            <>
              <span className="mx-1.5 text-border">·</span>
              {location}
            </>
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Link
          prefetch={false}
          href={vnHref}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px]"
        >
          <i className={flagClass("VN")} aria-hidden="true" />
          <span>VN</span>
        </Link>
        <Link
          prefetch={false}
          href={krHref}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px]"
        >
          <i className={flagClass("KR")} aria-hidden="true" />
          <span>KR</span>
        </Link>
        <Link
          prefetch={false}
          href={scheduleHref}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 hover:no-underline sm:min-h-[32px]"
        >
          <span>UMB Schedule</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function summarizeBoard(board: DayBoard): string {
  if (board.matches.length === 0) return "0 matches";
  const count = (value: MatchState) => board.matches.filter((match) => match.state === value).length;
  const finals = count("final");
  const live = count("live");
  const next = count("next");
  const parts = [
    finals > 0 ? `${finals} final` : "",
    live > 0 ? `${live} live` : "",
    next > 0 ? `${next} scheduled` : "",
  ].filter(Boolean);
  return parts.join(" · ");
}

function toClientBoard(board: DayBoard): TodayMatchesBoard {
  return {
    day: board.day,
    partial: board.partial,
    events: board.events.map((event) => ({
      id: event.id,
      title: event.title,
      league: event.league,
    })),
    matches: board.matches.map((match) => ({
      key: match.key,
      state: match.state,
      home: match.home,
      away: match.away,
      ...(match.homeAliases ? { homeAliases: match.homeAliases } : {}),
      ...(match.awayAliases ? { awayAliases: match.awayAliases } : {}),
      homeMemCode: match.homeMemCode,
      awayMemCode: match.awayMemCode,
      homeNation: match.homeNation ?? null,
      awayNation: match.awayNation ?? null,
      homeSets: match.homeSets,
      awaySets: match.awaySets,
      homeWon: match.homeWon,
      awayWon: match.awayWon,
      homeAverage: match.homeAverage,
      awayAverage: match.awayAverage,
      homeHighRun: match.homeHighRun,
      awayHighRun: match.awayHighRun,
      clock: match.clock,
      round: match.round,
      href: match.href,
      isPointsFormat: match.isPointsFormat,
      event: match.event
        ? { id: match.event.id, title: match.event.title, league: match.event.league }
        : null,
    })),
  };
}

async function DayMatchesPanel({ day, events }: { day: string; events: CalendarEvent[] }) {
  const board = await getDayBoard(day, events);
  return (
    <Panel title="Matches on this day" meta={summarizeBoard(board)} action={<TimeModeToggle compact />}>
      <TodayMatches board={toClientBoard(board)} />
      {board.partial && (
        <p className="border-t border-border bg-amber-500/10 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300">
          Part of this day could not be read; the list may be incomplete.
        </p>
      )}
    </Panel>
  );
}

function EventRow({ event, live = false }: { event: CalendarEvent; live?: boolean }) {
  const start = event.start;
  const running = live || event.status === "live";
  const gutterTop = running
    ? "Live"
    : start
      ? start.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
      : "TBA";

  return (
    <Link
      prefetch={false}
      href={`/schedule/${event.id}`}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/50 hover:no-underline"
    >
      <span className="flex w-12 shrink-0 flex-col items-start gap-0.5">
        <span
          className={cn(
            "font-mono text-[10.5px] font-semibold uppercase tabular-nums",
            running ? "text-red-700 dark:text-red-400" : "text-muted-foreground",
          )}
        >
          {gutterTop}
        </span>
        <span className={cn("font-mono text-[10px] font-semibold uppercase tracking-wide", circuitTone(event.league).text)}>
          {leagueShort(event.league)}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "inline-flex shrink-0 items-center rounded-[4px] border px-1.5 py-[1px] font-mono text-[10px] font-bold uppercase tracking-wide",
              circuitTone(event.league).badge,
            )}
          >
            {leagueShort(event.league)}
          </span>
          <span className="line-clamp-2 min-w-0 break-words text-[13.5px] font-medium leading-snug text-foreground">
            {event.title}
          </span>
        </span>
        <span className="mt-1 block truncate text-xs text-muted-foreground">
          {fmtRange(event.start, event.end)}
          <span className="mx-1.5 text-border">·</span>
          {event.venue}
        </span>
      </span>
      <span className="hidden shrink-0 text-right sm:block">
        <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Prize</span>
        <span className="block font-mono text-xs font-medium tabular-nums text-foreground">{shortPrize(event.prizePool)}</span>
      </span>
      {running ? <LiveChip /> : null}
    </Link>
  );
}

function SeasonList({ events }: { events: CalendarEvent[] }) {
  const months: { key: string; label: string; rows: CalendarEvent[] }[] = [];
  for (const event of events) {
    const start = event.start;
    const key = start
      ? `${start.getFullYear()}-${String(start.getMonth()).padStart(2, "0")}`
      : "tba";
    const label = start
      ? start.toLocaleDateString("en-GB", { month: "long", year: "numeric" })
      : "Dates TBA";
    const bucket = months.find((month) => month.key === key);
    if (bucket) bucket.rows.push(event);
    else months.push({ key, label, rows: [event] });
  }

  return (
    <div>
      {months.map((month) => (
        <div key={month.key}>
          <p className="border-y border-border/60 bg-secondary/50 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground first:border-t-0">
            {month.label}
          </p>
          <ul className="divide-y divide-border/60">
            {month.rows.map((event) => (
              <li key={event.id}>
                <EventRow event={event} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  let cursor = from;
  for (let index = 0; index < 80 && cursor <= to; index += 1) {
    days.push(cursor);
    cursor = shiftIsoDay(cursor, 1);
  }
  return days;
}

function shortPrize(value: string): string {
  const text = value.trim();
  if (!text || text === "—") return "—";
  const prefix = /^final\s+winner\s*:/i.test(text) ? "1st " : "";
  const million = /(\d+(?:\.\d+)?)\s*million/i.exec(text);
  if (million) {
    const n = Number(million[1]);
    if (Number.isFinite(n)) {
      const formatted = n >= 1000 ? `₩${+(n / 1000).toFixed(1)}B` : `₩${n}M`;
      return `${prefix}${formatted}`;
    }
  }
  const billion = /(\d+(?:\.\d+)?)\s*billion/i.exec(text);
  if (billion) {
    const n = Number(billion[1]);
    if (Number.isFinite(n)) return `${prefix}₩${n}B`;
  }
  const eok = /(\d+(?:\.\d+)?)\s*억/.exec(text);
  if (eok) {
    const n = Number(eok[1]);
    if (Number.isFinite(n)) {
      const m = n * 100;
      const formatted = m >= 1000 ? `₩${+(m / 1000).toFixed(1)}B` : `₩${m}M`;
      return `${prefix}${formatted}`;
    }
  }
  return text.length > 20 ? `${text.slice(0, 18)}…` : text;
}
