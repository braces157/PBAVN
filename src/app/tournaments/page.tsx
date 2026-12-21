import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Calendar, MapPin, Radio, Trophy } from "lucide-react";
import {
  getTeamLeagueRounds,
  getTeamLeagueSeasons,
  getTeamStandings,
  getTourHistory,
  trackFailures,
} from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import {
  calendarForSeason,
  calendarSeasons,
  type CalendarEvent,
} from "@/lib/pba/calendar";
import {
  getCurrentSeason,
  getPlayerNameIndex,
  resolveKoreanName,
  resolvePlayerCode,
} from "@/lib/pba/service";
import { LEAGUES, leagueByCode, normalizeTeam } from "@/lib/normalize";
import { circuitTone } from "@/lib/circuit-tone";
import { daysUntil, fmtRange, grouped, isoDay, kstDay } from "@/lib/format";
import { FilterRow, PageHeader } from "@/components/domain/filter-bar";
import { EventCrest } from "@/components/ui/media";
import { EmptyState, SectionHeading, cn } from "@/components/ui/primitives";
import type { RawTour } from "@/lib/pba/types";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "Tournaments",
  description:
    "Every PBA, LPBA, Dream Tour, and Team League tournament stop by season — live brackets, results, venues, dates, and champions.",
  alternates: { canonical: "/tournaments" },
  openGraph: {
    title: "Tournaments — PBA Hub",
    description:
      "Every PBA, LPBA, Dream Tour, and Team League tournament stop by season — live brackets, results, venues, dates, and champions.",
    type: "website",
  },
};

interface PageProps {
  searchParams: SearchParams<"season" | "league">;
}

function normalizeTourLeague(raw: string | null | undefined): string {
  const u = (raw ?? "").trim().toUpperCase();
  if (u === "PBA") return "PBA1";
  if (u === "LPBA") return "LPBA1";
  return u;
}

interface ChampionRef {
  name: string;
  href: string | null;
}

function matchChampionForEvent(
  event: CalendarEvent,
  tours: RawTour[],
  nameIndex: Map<string, string>,
): ChampionRef | null {
  const evStart = isoDay(event.start);
  if (event.status !== "completed" || !evStart) return null;
  const evEnd = isoDay(event.end) ?? evStart;
  const candidates = tours.filter((t) => {
    if (!t.우승자) return false;
    if (String(t.시즌코드) !== event.season) return false;
    const tLeague = normalizeTourLeague(t.PBA타입);
    if (tLeague && tLeague !== event.league) return false;
    const tStart = (t.투어시작일자 ?? "").slice(0, 10);
    const tEnd = (t.투어종료일자 ?? tStart).slice(0, 10);
    if (!tStart) return false;
    return tStart <= evEnd && tEnd >= evStart;
  });
  const hit =
    candidates.find((t) => (t.투어시작일자 ?? "").slice(0, 10) === evStart) ??
    candidates[0] ??
    null;
  if (!hit?.우승자) return null;
  const name = resolveKoreanName(hit.우승자, nameIndex);
  if (!name) return null;
  const code = resolvePlayerCode(hit.우승자) ?? resolvePlayerCode(name);
  return { name, href: code ? `/players/${encodeURIComponent(code)}` : null };
}

function countdownTag(start: Date | null): string | null {
  if (!start) return null;
  const d = daysUntil(start);
  if (d === null) return null;
  if (d <= 0) return "Starts today";
  if (d === 1) return "Starts tomorrow";
  if (d <= 14) return `In ${d} days`;
  return null;
}

function compactPrize(value: string): string | null {
  const text = value.trim();
  if (!text || text === "—") return null;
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
  return text.length > 22 ? `${text.slice(0, 20)}…` : text;
}

export default async function TournamentsPage({ searchParams }: PageProps) {
  const params = await readQuery(searchParams);
  const seasons = calendarSeasons();

  const { currentSeason, tours, teamSeasons, failures } = await trackFailures(async () => {
    const [currentSeason, tours, teamSeasons] = await Promise.all([
      getCurrentSeason(),
      getTourHistory(),
      getTeamLeagueSeasons(),
    ]);
    return { currentSeason, tours, teamSeasons, failures: getRequestFailures() };
  });

  const seasonCode =
    params.season && seasons.some((s) => s.code === params.season)
      ? params.season
      : seasons.some((s) => s.code === currentSeason.SeasonCode)
        ? currentSeason.SeasonCode
        : (seasons[0]?.code ?? currentSeason.SeasonCode);

  const league =
    params.league && LEAGUES.some((l) => l.code === params.league) ? params.league : "";

  const seasonEvents = calendarForSeason(seasonCode);
  const scoped = league ? seasonEvents.filter((e) => e.league === league) : seasonEvents;
  const today = kstDay();

  const liveEvents = scoped.filter((e) => e.status === "live");
  const upcomingEvents = scoped.filter(
    (e) => e.status === "upcoming" && (isoDay(e.start) ?? "9999") >= today,
  );
  const completedEvents = scoped.filter((e) => e.status === "completed").reverse();

  const nameIndex = getPlayerNameIndex();
  const championById = new Map<string, ChampionRef>();
  for (const ev of completedEvents) {
    if (ev.league === "TLG") continue;
    const champ = matchChampionForEvent(ev, tours, nameIndex);
    if (champ) championById.set(ev.id, champ);
  }

  // Also resolve completed Team League round winners for the selected season.
  const completedTeamEvents = completedEvents.filter((e) => e.league === "TLG");
  const matchedTeamSeason = teamSeasons.find((s) => String(s.시즌코드) === seasonCode);
  if (completedTeamEvents.length > 0 && matchedTeamSeason) {
    const rounds = await getTeamLeagueRounds(matchedTeamSeason.리그코드).catch(() => []);
    const doneRounds = [...rounds]
      .filter((r) => r.진행상황 === "종료")
      .sort((a, b) => a.라운드 - b.라운드);
    const roundWinners = await Promise.all(
      doneRounds.map(async (r) => {
        const table = await getTeamStandings({
          seasonCode: matchedTeamSeason.시즌코드,
          leagueCode: String(matchedTeamSeason.리그코드),
          roundCode: String(r.라운드코드),
        }).catch(() => []);
        const winner = table[0] ? normalizeTeam(table[0]) : null;
        return { round: r, winner };
      }),
    );
    const chronoTeamEvents = [...completedTeamEvents].reverse();
    chronoTeamEvents.forEach((ev, idx) => {
      const explicitRound = /round\s*(\d+)/i.exec(ev.title);
      const hit = explicitRound
        ? roundWinners.find((rw) => rw.round.라운드 === Number(explicitRound[1]) && rw.round.포스트여부 !== "Y")
        : /postseason|final|playoff/i.test(ev.title)
          ? roundWinners.find((rw) => rw.round.포스트여부 === "Y")
          : roundWinners.find((rw) => rw.round.라운드 === idx + 1 && rw.round.포스트여부 !== "Y") ??
            roundWinners[idx];
      if (hit?.winner) {
        championById.set(ev.id, {
          name: hit.winner.shortName || hit.winner.name,
          href: `/teams/${encodeURIComponent(hit.winner.code)}?season=${encodeURIComponent(matchedTeamSeason.시즌코드)}&round=${encodeURIComponent(String(hit.round.라운드코드))}`,
        });
      }
    });
  }

  const completedMonths: { key: string; label: string; events: CalendarEvent[] }[] = [];
  for (const ev of completedEvents) {
    const dt = ev.start ?? ev.end;
    const key = dt ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}` : "other";
    const label = dt
      ? dt.toLocaleDateString("en-GB", { month: "long", year: "numeric" })
      : "Season Stops";
    let bucket = completedMonths.find((m) => m.key === key);
    if (!bucket) {
      bucket = { key, label, events: [] };
      completedMonths.push(bucket);
    }
    bucket.events.push(ev);
  }

  const spotlight = [...liveEvents, ...upcomingEvents].slice(0, 4);
  const spotlightIds = new Set(spotlight.map((ev) => ev.id));
  const remainingUpcoming = upcomingEvents.filter((ev) => !spotlightIds.has(ev.id));

  const circuitOptions = [
    { value: "", label: "All", count: seasonEvents.length },
    ...LEAGUES.map((l) => ({
      value: l.code,
      label: l.name,
      count: seasonEvents.filter((e) => e.league === l.code).length,
    })).filter((o) => o.count > 0),
  ];

  return (
    <>
      <PageHeader
        failures={failures}
        eyebrow="Tour Stops"
        title={`${seasonCode}–${Number(seasonCode) + 1} Tournaments`}
        description={`${scoped.length} stops · ${liveEvents.length} live · ${upcomingEvents.length} upcoming · ${completedEvents.length} done`}
      >
        <div className="flex flex-col gap-2">
          <FilterRow
            label="Season"
            basePath="/tournaments"
            paramKey="season"
            active={seasonCode}
            params={{ league: league || undefined }}
            options={seasons.map((s) => ({
              value: s.code,
              label: `${s.code}–${Number(s.code) + 1}`,
            }))}
          />
          <FilterRow
            label="Circuit"
            basePath="/tournaments"
            paramKey="league"
            active={league}
            params={{ season: seasonCode }}
            options={circuitOptions}
          />
        </div>
      </PageHeader>

      <div className="wrap space-y-10 py-7">
        {spotlight.length > 0 && (
          <section aria-label="Live and upcoming tournaments">
            <SectionHeading
              eyebrow={liveEvents.length > 0 ? "In Play & Up Next" : "Up Next"}
              title={liveEvents.length > 0 ? "Active & Upcoming Stops" : "Next Scheduled Stops"}
              action={
                <Link
                  href="/schedule"
                  className="inline-flex min-h-[38px] items-center text-xs font-medium text-[var(--pba)] hover:underline sm:min-h-[32px]"
                >
                  Day-by-day calendar →
                </Link>
              }
            />
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {spotlight.map((ev) => {
                const l = leagueByCode(ev.league);
                const isLive = ev.status === "live";
                const isTeam = ev.league === "TLG";
                const soon = !isLive ? countdownTag(ev.start) : null;
                return (
                  <div
                    key={ev.id}
                    className={cn(
                      "flex flex-col justify-between gap-4 rounded-xl border bg-card p-4 transition-colors sm:p-5",
                      isLive ? "border-red-500/40" : "border-border hover:border-foreground/25",
                    )}
                  >
                    <div className="flex items-start gap-3.5">
                      <EventCrest
                        src={ev.logo}
                        name={ev.sponsor !== "—" ? ev.sponsor : ev.title}
                        league={ev.league}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 font-mono font-semibold uppercase tracking-wider text-foreground">
                            <span className={cn("h-2 w-2 rounded-full", circuitTone(ev.league).dot)} aria-hidden="true" />
                            {l.name}
                          </span>
                          <span className="text-border">·</span>
                          {isLive ? (
                            <span className="inline-flex items-center gap-1 font-mono font-semibold uppercase text-red-700 dark:text-red-400">
                              <Radio className="size-3" aria-hidden="true" />
                              Live now
                            </span>
                          ) : (
                            <span className="font-mono font-medium text-muted-foreground">
                              {soon ?? "Upcoming"}
                            </span>
                          )}
                        </div>
                        <Link
                          href={`/schedule/${ev.id}`}
                          className="mt-1.5 block text-base font-semibold leading-snug tracking-tight text-foreground hover:text-[var(--pba)] hover:no-underline"
                        >
                          {ev.title}
                        </Link>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="mono inline-flex items-center gap-1 tabular-nums">
                            <Calendar className="size-3.5" aria-hidden="true" />
                            {fmtRange(ev.start, ev.end)}
                          </span>
                          {ev.venue && ev.venue !== "—" && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{ev.venue}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs">
                      <span className="font-mono tabular-nums text-muted-foreground">
                        {(() => {
                          const prize = compactPrize(ev.prizePool);
                          const parts = [
                            ev.entrants.players
                              ? `${grouped(ev.entrants.players)} players`
                              : ev.entrants.teams
                                ? `${grouped(ev.entrants.teams)} clubs`
                                : null,
                            prize ? `${prize} purse` : null,
                          ].filter(Boolean);
                          if (parts.length > 0) return parts.join(" · ");
                          return ev.sponsor !== "—" ? ev.sponsor : "Official PBA Stop";
                        })()}
                      </span>
                      <div className="flex items-center gap-3">
                        {isLive ? (
                          <>
                            <Link
                              href={`/schedule/${ev.id}?tab=standings`}
                              className="inline-flex min-h-[38px] items-center font-medium text-muted-foreground hover:text-foreground hover:underline sm:min-h-[32px]"
                            >
                              {isTeam ? "Standings" : "Results"}
                            </Link>
                            <Link
                              href={`/schedule/${ev.id}`}
                              className="inline-flex min-h-[38px] items-center gap-1 font-semibold text-[var(--pba)] hover:underline sm:min-h-[32px]"
                            >
                              {isTeam ? "Round fixtures" : "Open bracket"}
                              <ArrowRight className="size-3.5" aria-hidden="true" />
                            </Link>
                          </>
                        ) : (
                          <Link
                            href={`/schedule/${ev.id}`}
                            className="inline-flex min-h-[38px] items-center gap-1 font-semibold text-[var(--pba)] hover:underline sm:min-h-[32px]"
                          >
                            Event preview
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section aria-label="Completed season tournaments">
          <SectionHeading
            eyebrow="Results & Draws"
            title={completedEvents.length > 0 ? "Completed Tournaments" : "Season Tour Stops"}
            description={`${completedEvents.length} completed`}
          />
          {completedEvents.length > 0 ? (
            <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
              <table className="stat-table">
                <thead>
                  <tr>
                    <th className="!text-left">Dates</th>
                    <th className="!text-left">Tournament</th>
                    <th className="hidden !text-left md:table-cell">Venue</th>
                    <th className="!text-left">Champion</th>
                    <th className="!text-right">Draw</th>
                  </tr>
                </thead>
                {completedMonths.map((month) => (
                  <tbody key={month.key}>
                    {completedMonths.length > 1 && (
                      <tr className="stat-group-row">
                        <td colSpan={5}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-foreground">
                              {month.label}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                              {month.events.length} {month.events.length === 1 ? "stop" : "stops"}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                    {month.events.map((ev) => {
                      const l = leagueByCode(ev.league);
                      const champ = championById.get(ev.id);
                      const isTeam = ev.league === "TLG";
                      return (
                        <tr key={ev.id}>
                          <td className="!text-left whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground">
                            {fmtRange(ev.start, ev.end)}
                          </td>
                          <td className="!text-left">
                            <Link
                              href={`/schedule/${ev.id}`}
                              className="group block hover:no-underline"
                            >
                              <div className="flex items-center gap-2">
                                <span className={cn("h-2 w-2 shrink-0 rounded-full", circuitTone(ev.league).dot)} aria-hidden="true" />
                                <span className="font-medium text-foreground group-hover:text-[var(--pba)]">
                                  {ev.title}
                                </span>
                              </div>
                              <span className="ml-4 font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">
                                {l.name}
                              </span>
                            </Link>
                          </td>
                          <td className="hidden !text-left text-xs text-muted-foreground md:table-cell">
                            <span className="block max-w-[200px] truncate">{ev.venue}</span>
                          </td>
                          <td className="!text-left text-[13px]">
                            {champ ? (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                                <Trophy className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                                {champ.href ? (
                                  <Link href={champ.href} className="hover:underline">
                                    {champ.name}
                                  </Link>
                                ) : (
                                  champ.name
                                )}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="!text-right whitespace-nowrap text-xs">
                            <div className="inline-flex items-center gap-2.5">
                              <Link
                                href={`/schedule/${ev.id}?tab=standings`}
                                className="inline-flex min-h-[38px] items-center font-medium text-muted-foreground hover:text-foreground hover:underline sm:min-h-[32px]"
                              >
                                {isTeam ? "Standings" : "Results"}
                              </Link>
                              <Link
                                href={`/schedule/${ev.id}`}
                                className="inline-flex min-h-[38px] items-center font-semibold text-[var(--pba)] hover:underline sm:min-h-[32px]"
                              >
                                {isTeam ? "Fixtures →" : "Bracket →"}
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          ) : (
            <EmptyState
              className="mt-4"
              title="No completed stops yet for this filter"
              description="Check the upcoming stops above or switch season / circuit."
            />
          )}
        </section>

        {remainingUpcoming.length > 0 && (
          <section aria-label="Remaining upcoming tournaments">
            <SectionHeading
              eyebrow="Later This Season"
              title="Remaining Schedule"
              description={`${remainingUpcoming.length} more upcoming`}
            />
            <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
              <table className="stat-table">
                <thead>
                  <tr>
                    <th className="!text-left">Dates</th>
                    <th className="!text-left">Tournament</th>
                    <th className="hidden !text-left sm:table-cell">Venue</th>
                    <th className="!text-right">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {remainingUpcoming.map((ev) => {
                    const l = leagueByCode(ev.league);
                    return (
                      <tr key={`up-${ev.id}`}>
                        <td className="!text-left whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground">
                          {fmtRange(ev.start, ev.end)}
                        </td>
                        <td className="!text-left">
                          <Link href={`/schedule/${ev.id}`} className="group block hover:no-underline">
                            <div className="flex items-center gap-2">
                              <span className={cn("h-2 w-2 shrink-0 rounded-full", circuitTone(ev.league).dot)} aria-hidden="true" />
                              <span className="font-medium text-foreground group-hover:text-[var(--pba)]">
                                {ev.title}
                              </span>
                            </div>
                            <span className="ml-4 font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">
                              {l.name}
                            </span>
                          </Link>
                        </td>
                        <td className="hidden !text-left text-xs text-muted-foreground sm:table-cell">
                          {ev.venue}
                        </td>
                        <td className="!text-right whitespace-nowrap text-xs">
                          <Link
                            href={`/schedule/${ev.id}`}
                            className="inline-flex min-h-[38px] items-center font-medium text-[var(--pba)] hover:underline sm:min-h-[32px]"
                          >
                            Preview →
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
