import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getRanking, getTournamentDetail, trackFailures } from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { getEventMatches, type BracketMatch } from "@/lib/pba/bracket";
import { getEventTeamFixtures, getPlayerNameIndex, resolveKoreanName, resolvePlayerAliases, resolvePlayerCode } from "@/lib/pba/service";
import type { TeamFixture } from "@/lib/pba/team-matches";
import { calendarEvent, calendarEvents, type CalendarEvent } from "@/lib/pba/calendar";
import { getLiveFeed, type LiveMatch } from "@/lib/pba/live";
import { leagueByCode, normalizeEvent, type EventStatus } from "@/lib/normalize";
import { circuitTone } from "@/lib/circuit-tone";
import type { RawRankingRow, RawTournamentDetail } from "@/lib/pba/types";
import {
  cleanDisplayText,
  cleanPlayerName,
  clockLabel,
  dayCount,
  dayKeys,
  dayOfEvent,
  fmtRange,
  grouped,
  hasHangul,
  isPlaceholder,
  kstDay,
  romanizeKoreanName,
  stampDay,
  wonCompact,
} from "@/lib/format";
import { ArrowRight, ExternalLink, Radio, Trophy } from "lucide-react";
import { EventCrest, NationPlate, TeamLogo } from "@/components/ui/media";
import { EmptyState, LiveChip, Panel, RankBadge, TabStrip, TextLink, cn } from "@/components/ui/primitives";
import { ShareButton } from "@/components/ui/share-button";
import { DataStatus } from "@/components/site/data-status";
import { BracketTree } from "@/components/domain/bracket-tree";
import { FixtureBoard, type FixtureClub } from "@/components/domain/fixture-board";
import { StandingsTable } from "@/components/domain/standings-table";
import {
  CompletedEventSummary,
  NowNextStrip,
  LiveIdle,
  type CompletedChampion,
  type NextFixture,
} from "@/components/domain/now-next";
import { groupFixturesByMatchday } from "@/lib/team-fixtures";
import { isValidSeqId } from "@/lib/security";

export const revalidate = 300;

interface PageProps {
  params: Promise<{ seq: string }>;
  searchParams: SearchParams<"all" | "tab">;
}

const TABS = ["fixtures", "bracket", "standings", "overview"] as const;
type Tab = (typeof TABS)[number];

const loadDetail = cache((seq: string) => getTournamentDetail(seq));

function detailCalendarEntry(detail: RawTournamentDetail, seq: string): CalendarEvent {
  const { raw: _raw, ...event } = normalizeEvent(detail);
  return { ...event, id: seq, top: detail.TOP_YN === 1 };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { seq } = await params;
  if (!isValidSeqId(seq)) return { title: "Event not found" };
  const entry = calendarEvent(seq);
  if (!entry) {
    const detail = await loadDetail(seq);
    if (!detail) return { title: "Event not found" };
    const normalized = detailCalendarEntry(detail, seq);
    const title = normalized.title || seq;
    const description = `${title}${normalized.venue !== "—" ? ` — ${normalized.venue}` : ""}. Dates, results, bracket and match cards for the event.`;
    return {
      title,
      description,
      alternates: { canonical: `/schedule/${encodeURIComponent(seq)}` },
      openGraph: { title, description, type: "website" },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  const description = `${entry.title} — ${entry.venue}. Dates, results, bracket and match cards for the event.`;
  return {
    title: entry.title,
    description,
    alternates: { canonical: `/schedule/${encodeURIComponent(seq)}` },
    openGraph: { title: entry.title, description, type: "website" },
    twitter: { card: "summary_large_image", title: entry.title, description },
  };
}

export default async function EventPage({ params, searchParams }: PageProps) {
  const [{ seq }, search] = await Promise.all([params, readQuery(searchParams)]);
  if (!isValidSeqId(seq)) notFound();

  const calendarMatch = calendarEvent(seq);
  const { detail, liveFeedMaybe, initFailures } = await trackFailures(async () => {
    const [detail, liveFeedMaybe] = await Promise.all([
      loadDetail(seq),
      calendarMatch?.status === "live" ? getLiveFeed() : Promise.resolve(null),
    ]);
    return { detail, liveFeedMaybe, initFailures: getRequestFailures() };
  });
  const entry = calendarMatch ?? (detail ? detailCalendarEntry(detail, seq) : null);
  if (!entry) notFound();

  const showAll = search.all === "1";
  const isTeamLeague = entry.league === "TLG";
  const defaultTab: Tab = isTeamLeague ? "fixtures" : "bracket";
  const tab: Tab =
    search.tab === "overview"
      ? "overview"
      : search.tab === "standings"
        ? "standings"
        : isTeamLeague && (search.tab === "fixtures" || search.tab === "results")
          ? "fixtures"
          : defaultTab;

  const matchCode = detail && /^\d+$/.test(detail.MATCH_CODE ?? "") ? detail.MATCH_CODE : "";

  const { teamEvent, matches, feed, eventRankings, dataFailures } = await trackFailures(async () => {
    const [teamEvent, matches, feed, eventRankings] = await Promise.all([
      isTeamLeague && matchCode
        ? getEventTeamFixtures({ matchCode, seasonCode: entry.season })
        : Promise.resolve(null),
      !isTeamLeague && matchCode
        ? getEventMatches(matchCode, { settled: entry.status === "completed", league: entry.league })
        : Promise.resolve([] as BracketMatch[]),
      liveFeedMaybe
        ? Promise.resolve(liveFeedMaybe)
        : entry.status === "live"
          ? getLiveFeed()
          : Promise.resolve(null),
      !isTeamLeague && matchCode && tab === "standings"
        ? getRanking({
            kind: "prize",
            leagueCode: entry.league,
            season: entry.season,
            tourCode: matchCode,
          })
            .then((rows) =>
              rows.length > 0
                ? rows
                : getRanking({
                    kind: "point",
                    leagueCode: entry.league,
                    season: entry.season,
                    tourCode: matchCode,
                  }),
            )
            .catch(() => [] as RawRankingRow[])
        : Promise.resolve([] as RawRankingRow[]),
    ]);
    return { teamEvent, matches, feed, eventRankings, dataFailures: getRequestFailures() };
  });
  const failures = Array.from(new Set([...initFailures, ...dataFailures]));

  const liveMatch =
    feed?.matches.find((match) =>
      isTeamLeague
        ? Boolean(match.competition)
        : !match.competition && (!match.circuit || match.circuit === entry.league),
    ) ?? null;

  const sisterLeague = entry.league === "PBA1" ? "LPBA1" : entry.league === "LPBA1" ? "PBA1" : null;
  const sisterEvent =
    sisterLeague && entry.start && entry.end
      ? calendarEvents().find(
          (candidate) =>
            candidate.league === sisterLeague &&
            candidate.season === entry.season &&
            candidate.start &&
            candidate.end &&
            candidate.start <= entry.end! &&
            candidate.end >= entry.start!,
        ) ?? null
      : null;

  const fixtures = teamEvent?.fixtures ?? [];
  const livePstCodes = Array.from(
    new Set([
      ...(feed?.matches ?? []).map((m) => m.pstCode).filter(Boolean),
      ...matches.filter((m) => m.live && m.pstCode).map((m) => m.pstCode),
    ]),
  );
  const days = dayCount(entry.start, entry.end);
  const keys = dayKeys(entry.start, entry.end);
  const today = kstDay();

  const next = nextUp({
    fixtures,
    matches,
    eventSeq: seq,
    seasonCode: teamEvent?.seasonCode,
    round: teamEvent ? String(teamEvent.round.라운드코드) : undefined,
  });
  const facts = buildFacts(detail);

  let completedChampion: CompletedChampion | null = null;
  if (entry.status === "completed") {
    if (isTeamLeague) {
      const leader = teamEvent?.standings[0];
      if (leader && teamEvent) {
        completedChampion = {
          name: leader.name,
          href: `/teams/${encodeURIComponent(leader.code)}?season=${encodeURIComponent(teamEvent.seasonCode)}&round=${encodeURIComponent(String(teamEvent.round.라운드코드))}`,
          meta: `${leader.wins}W–${leader.losses}L · ${leader.points} pts`,
          logo: leader.logo,
          eyebrow: `Round ${teamEvent.round.라운드} winner`,
        };
      }
    } else {
      const finalMatch = matches.find((m) => m.bracketSize === 2);
      const winner = finalMatch?.sides.find((s) => s.won) ?? null;
      if (winner) {
        const cleanWinner = cleanPlayerName(winner.name);
        const code = winner.memCode || resolvePlayerCode(winner.name) || resolvePlayerCode(cleanWinner);
        const runnerUp = finalMatch?.sides.find((s) => !s.won) ?? null;
        const scorePart =
          winner.sets !== null && runnerUp?.sets !== null && runnerUp?.sets !== undefined
            ? `${winner.sets}–${runnerUp.sets} in sets`
            : null;
        const avgPart = winner.average !== null ? `Final AVG ${winner.average.toFixed(3)}` : null;
        completedChampion = {
          name: cleanWinner,
          href: code ? `/players/${encodeURIComponent(code)}` : null,
          meta: [scorePart, avgPart].filter(Boolean).join(" · ") || null,
          eyebrow: "Tournament champion",
        };
      }
    }
  }

  const maxBracket = matches.reduce((max, match) => Math.max(max, match.bracketSize), 0);
  const completedDrawLabel = isTeamLeague
    ? teamEvent
      ? `${teamEvent.standings.length} clubs · Round ${teamEvent.round.라운드}`
      : entry.entrants.teams
        ? `${entry.entrants.teams} clubs`
        : "Team League round"
    : [
        maxBracket ? `${maxBracket}-player knockout` : null,
        entry.entrants.players ? `${grouped(entry.entrants.players)} entrants` : null,
      ]
        .filter(Boolean)
        .join(" · ") || "Official tour stop";

  const standingsHref =
    isTeamLeague && (teamEvent?.standings.length ?? 0) > 0
      ? `/schedule/${seq}?tab=standings`
      : !isTeamLeague && matchCode
        ? `/schedule/${seq}?tab=standings`
        : null;

  const bracketPlayerAliases: Record<string, string[]> = {};
  if (!isTeamLeague && matches.length > 0) {
    for (const match of matches) {
      for (const side of match.sides) {
        if (!side.name) continue;
        const key = side.memCode || side.name.trim().toLowerCase();
        if (bracketPlayerAliases[key]) continue;
        const aliases = resolvePlayerAliases(side.memCode, side.name);
        if (aliases.length > 0) bracketPlayerAliases[key] = aliases;
      }
    }
  }

  return (
    <>
      <EventHeader
        entry={entry}
        seq={seq}
        tab={tab}
        matchCount={matches.length || fixtures.length}
        bracketCount={matches.length}
        standingsCount={teamEvent?.standings.length ?? 0}
        hasMatchCode={Boolean(matchCode)}
        today={today}
        keys={keys}
        sisterEvent={sisterEvent}
      />

      <div className="wrap py-5">
        <DataStatus failures={failures} className="mb-4 mt-0" />

        {entry.status === "completed" ? (
          <CompletedEventSummary
            event={entry}
            champion={completedChampion}
            matchCount={matches.length || fixtures.length}
            drawLabel={completedDrawLabel}
            standingsHref={tab === "standings" ? null : standingsHref}
          />
        ) : (
          <NowNextStrip
            event={entry}
            live={
              liveMatch ? (
                <LiveBlock match={liveMatch} />
              ) : (
                <LiveIdle
                  status={entry.status}
                  unavailable={entry.status === "live" && (!feed || !feed.reachable)}
                />
              )
            }
            next={next}
          />
        )}

        {!isTeamLeague && tab === "bracket" && matches.length > 0 ? (
          <div className="mt-5 space-y-6">
            <BracketTree
              matches={matches}
              tourCode={matchCode}
              eventSeq={seq}
              league={entry.league}
              entrants={entry.entrants.players}
              livePstCodes={livePstCodes}
              initialShowAll={showAll}
              playerAliases={bracketPlayerAliases}
            />
            <div className="grid gap-5 lg:grid-cols-2">
              <EventQuickFacts event={entry} days={days} />
              <SiblingsPanel entry={entry} />
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_308px]">
            <div className="min-w-0">
              {tab === "overview" ? (
                <OverviewPanel event={entry} facts={facts} days={days} />
              ) : tab === "standings" ? (
                isTeamLeague ? (
                  <TeamStandingsPanel teamEvent={teamEvent} event={entry} />
                ) : (
                  <EventStandingsPanel rows={eventRankings} event={entry} />
                )
              ) : isTeamLeague ? (
                <TeamFixturesPanel
                  teamEvent={teamEvent}
                  matchCode={matchCode}
                  today={today}
                />
              ) : (
                <Panel title="Bracket">
                  <EmptyState
                    className="border-0"
                    title={entry.status === "upcoming" ? "Draw not published yet" : "No bracket published"}
                    description={
                      entry.status === "upcoming"
                        ? "Match brackets appear here as soon as the draw opens and scoring begins."
                        : "No bracket records were found under this event code."
                    }
                  />
                </Panel>
              )}
            </div>

            <aside className="space-y-4">
              <EventQuickFacts event={entry} days={days} />
              <DaysPanel entry={entry} keys={keys} today={today} fixtures={fixtures} matches={matches} />
              <SiblingsPanel entry={entry} />
            </aside>
          </div>
        )}
      </div>
    </>
  );
}

function EventHeader({
  entry,
  seq,
  tab,
  matchCount,
  bracketCount,
  standingsCount,
  hasMatchCode,
  today,
  keys,
  sisterEvent,
}: {
  entry: CalendarEvent;
  seq: string;
  tab: Tab;
  matchCount: number;
  bracketCount: number;
  standingsCount: number;
  hasMatchCode: boolean;
  today: string;
  keys: string[];
  sisterEvent: CalendarEvent | null;
}) {
  const league = leagueByCode(entry.league);
  const days = dayCount(entry.start, entry.end);
  const dayNumber = keys.includes(today) ? keys.indexOf(today) + 1 : null;
  const leagueDot = circuitTone(entry.league).dot;

  return (
    <header className="border-b border-border bg-card">
      <div className="wrap">
        <nav className="flex flex-wrap items-center gap-x-1.5 gap-y-1 py-3 text-xs text-muted-foreground" aria-label="Breadcrumb">
          <Link href="/tournaments" className="inline-flex min-h-[38px] items-center transition-colors hover:text-foreground sm:min-h-0">
            Tournaments
          </Link>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Separator />
            <Link
              href={`/tournaments?league=${entry.league}`}
              className="inline-flex min-h-[38px] items-center transition-colors hover:text-foreground sm:min-h-0"
            >
              {league.name}
            </Link>
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Separator />
            <Link
              href={`/tournaments?season=${entry.season}&league=${entry.league}`}
              className="inline-flex min-h-[38px] items-center transition-colors hover:text-foreground sm:min-h-0"
            >
              {entry.season}–{Number(entry.season) + 1}
            </Link>
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap">
            <Separator />
            <span className="max-w-[240px] truncate text-foreground sm:max-w-[300px]">{entry.title}</span>
          </span>
        </nav>

        <div className="flex flex-wrap items-start gap-x-4 gap-y-3 pb-4 pt-1">
          <EventCrest
            src={entry.logo}
            name={entry.sponsor !== "—" ? entry.sponsor : entry.title}
            league={entry.league}
            size="lg"
          />
          <div className="min-w-0 flex-1 basis-full sm:basis-[320px]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold uppercase tracking-[0.08em] text-foreground">
                <span className={cn("h-2 w-2 rounded-full", leagueDot)} aria-hidden="true" />
                {league.name}
              </span>
              <span aria-hidden="true" className="text-border">·</span>
              <StatusKicker status={entry.status} dayNumber={dayNumber} />
              {days && (
                <>
                  <span aria-hidden="true" className="text-border">·</span>
                  <span className="text-muted-foreground">{days}-day event</span>
                </>
              )}
            </div>
            <h1 className="mt-1.5 max-w-3xl text-balance text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {entry.title}
            </h1>
            <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
              {fmtRange(entry.start, entry.end)}
              <span className="mx-1.5 text-border">·</span>
              <span className="font-sans">{entry.venue}</span>
              {entry.sponsor !== "—" && (
                <>
                  <span className="mx-1.5 text-border">·</span>
                  <span className="font-sans">Presented by {entry.sponsor}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
            {sisterEvent && (
              <Link
                href={`/schedule/${sisterEvent.id}`}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-secondary px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px]"
              >
                {sisterEvent.league === "LPBA1" ? "LPBA sister event" : "PBA sister event"}
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </Link>
            )}
            {entry.guideUrl && (
              <a
                href={entry.guideUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 hover:no-underline sm:min-h-[32px]"
              >
                Event guide
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            <ShareButton title={`${entry.title} — PBA Hub`} text={`${entry.title} (${fmtRange(entry.start, entry.end)})`} />
            <a
              href="https://www.pbatour.org/en/tournament/schedule/index"
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px]"
            >
              pbatour.org
              <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </a>
          </div>
        </div>

        <TabStrip
          items={[
            entry.league === "TLG"
              ? {
                  href: `/schedule/${seq}`,
                  label: "Fixtures",
                  active: tab === "fixtures",
                  count: matchCount || undefined,
                }
              : {
                  href: `/schedule/${seq}`,
                  label: "Bracket",
                  active: tab === "bracket",
                  count: bracketCount || undefined,
                },
            ...(entry.league === "TLG" && standingsCount > 0
              ? [
                  {
                    href: `/schedule/${seq}?tab=standings`,
                    label: "Standings",
                    active: tab === "standings",
                    count: standingsCount,
                  },
                ]
              : entry.league !== "TLG" && hasMatchCode
                ? [
                    {
                      href: `/schedule/${seq}?tab=standings`,
                      label: "Results",
                      active: tab === "standings",
                    },
                  ]
                : []),
            { href: `/schedule/${seq}?tab=overview`, label: "Overview", active: tab === "overview" },
          ]}
        />
      </div>
    </header>
  );
}

function Separator() {
  return (
    <span aria-hidden="true" className="text-border">
      /
    </span>
  );
}

function EventStandingsPanel({
  rows,
  event,
}: {
  rows: RawRankingRow[];
  event: CalendarEvent;
}) {
  if (rows.length === 0) {
    return (
      <Panel title="Tournament Results">
        <EmptyState
          className="border-0"
          title={event.status === "upcoming" ? "No results yet" : "Results table not published"}
          description={
            event.status === "upcoming"
              ? "Prize and ranking-point standings appear here once the tournament finishes."
              : "The association did not publish a standalone prize table for this stop."
          }
        />
      </Panel>
    );
  }
  const hasPrize = rows.some((r) => Number(r.Prize) > 0);
  const hasPoints = rows.some((r) => Number(r.RankingPoint) > 0);
  const truncated = rows.length > 64;

  return (
    <Panel
      title="Tournament Results"
      meta={truncated ? `Top 64 of ${rows.length} ranked finishers` : `${rows.length} ranked finishers`}
    >
      <div className="overflow-x-auto">
        <table className="stat-table">
          <thead>
            <tr>
              <th className="w-12 !text-left">#</th>
              <th className="!text-left">Player</th>
              <th className="hidden !text-left sm:table-cell">Nation</th>
              {hasPrize && <th>Prize</th>}
              {hasPoints && <th>Points</th>}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 64).map((row, idx) => {
              const name = cleanPlayerName(row.PlayerNameEN || row.PlayerNameKO);
              return (
                <tr key={`${row.MemCode}-${idx}`}>
                  <td className="!text-left">
                    <RankBadge rank={row.Rank || idx + 1} />
                  </td>
                  <td className="!text-left text-[13px] font-semibold text-foreground">
                    {row.MemCode ? (
                      <Link
                        prefetch={false}
                        href={`/players/${encodeURIComponent(row.MemCode)}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {name}
                      </Link>
                    ) : (
                      name
                    )}
                  </td>
                  <td className="hidden !text-left sm:table-cell">
                    <NationPlate code={row.NationCode} />
                  </td>
                  {hasPrize && (
                    <td className="mono font-semibold text-foreground">
                      {Number(row.Prize) > 0 ? wonCompact(row.Prize) : "—"}
                    </td>
                  )}
                  {hasPoints && (
                    <td className="mono text-muted-foreground">
                      {Number(row.RankingPoint) > 0 ? grouped(row.RankingPoint) : "—"}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {truncated && (
        <p className="border-t border-border/60 px-4 py-2.5 text-xs text-muted-foreground">
          Showing the top 64 finishers of {grouped(rows.length)} ranked entrants.
        </p>
      )}
    </Panel>
  );
}

function TeamStandingsPanel({
  teamEvent,
  event,
}: {
  teamEvent: Awaited<ReturnType<typeof getEventTeamFixtures>>;
  event: CalendarEvent;
}) {
  if (!teamEvent || teamEvent.standings.length === 0) {
    return (
      <Panel title="Round Standings">
        <EmptyState
          className="border-0"
          title={event.status === "upcoming" ? "Standings not open yet" : "No standings published"}
          description="Club standings appear here once fixtures begin in this round."
        />
      </Panel>
    );
  }

  const { standings, seasonCode, round } = teamEvent;
  const roundCode = String(round.라운드코드);
  const leader = standings[0];

  return (
    <Panel
      title={`Round ${round.라운드} Standings`}
      meta={`${standings.length} clubs`}
      action={
        <Link
          href={`/teams?season=${encodeURIComponent(seasonCode)}&round=${encodeURIComponent(roundCode)}`}
          className="inline-flex min-h-[38px] items-center text-xs font-semibold text-[var(--pba)] transition-colors hover:underline sm:min-h-[32px]"
        >
          Full Team League hub →
        </Link>
      }
    >
      {leader && event.status === "completed" && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-secondary/25 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Trophy className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            <TeamLogo src={leader.logo} name={leader.name} size="xs" />
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Round {round.라운드} Winner · Postseason Clinched
              </p>
              <Link
                href={`/teams/${encodeURIComponent(leader.code)}?season=${encodeURIComponent(seasonCode)}&round=${encodeURIComponent(roundCode)}`}
                className="truncate text-sm font-semibold text-foreground hover:underline"
              >
                {leader.name}
              </Link>
            </div>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
            {leader.wins}W–{leader.losses}L · {leader.points} pts
          </span>
        </div>
      )}
      <StandingsTable rows={standings} season={seasonCode} round={roundCode} />
    </Panel>
  );
}

function StatusKicker({ status, dayNumber }: { status: EventStatus; dayNumber: number | null }) {
  if (status === "live") {
    return <LiveChip label={dayNumber ? `Live · day ${dayNumber}` : "In progress"} />;
  }
  if (status === "upcoming") {
    return (
      <span className="font-mono font-semibold uppercase tracking-[0.08em] text-[var(--pba)]">
        Upcoming
      </span>
    );
  }
  return (
    <span className="font-mono font-medium uppercase tracking-[0.08em] text-muted-foreground">
      Completed
    </span>
  );
}

function TeamFixturesPanel({
  teamEvent,
  matchCode,
  today,
}: {
  teamEvent: Awaited<ReturnType<typeof getEventTeamFixtures>>;
  matchCode: string;
  today: string;
}) {
  if (!teamEvent || teamEvent.fixtures.length === 0) {
    return (
      <Panel title="Fixtures" meta="0">
        <EmptyState
          className="border-0"
          title="Fixtures not published yet"
          description={
            matchCode
              ? "The team-league terminal has no fixture list for this round."
              : "This round's fixtures appear here once published."
          }
        />
      </Panel>
    );
  }

  const { fixtures, clubs, seasonCode, round } = teamEvent;
  const played = fixtures.filter((fixture) => fixture.played).length;
  const clubRecord: Record<string, FixtureClub> = Object.fromEntries(clubs);

  return (
    <Panel
      className="overflow-clip"
      title={`Round ${round.라운드} Fixtures`}
      meta={`${fixtures.length} matches · ${played} final${fixtures.length - played > 0 ? ` · ${fixtures.length - played} upcoming` : ""}`}
      action={
        <Link
          href={`/teams/matches?season=${encodeURIComponent(seasonCode)}&round=${round.라운드코드}`}
          className="inline-flex min-h-[38px] items-center text-xs font-semibold text-[var(--pba)] transition-colors hover:underline sm:min-h-[32px]"
        >
          Team League view →
        </Link>
      }
    >
      <FixtureBoard
        fixtures={fixtures}
        clubs={clubRecord}
        season={seasonCode}
        round={String(round.라운드코드)}
        today={today}
      />
    </Panel>
  );
}

function EventQuickFacts({ event, days }: { event: CalendarEvent; days: number | null }) {
  const rows = [
    { label: "Prize pool", value: event.prizePool },
    { label: "Defending champ", value: event.defendingChampion },
    { label: "Duration", value: days ? `${days} days` : "—" },
    { label: "Season", value: `${event.season}–${Number(event.season) + 1}` },
  ].filter((row) => row.value && row.value !== "—");

  if (rows.length === 0) return null;

  return (
    <Panel title="Event info">
      <dl className="divide-y divide-border/60">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
            <dt className="shrink-0 text-xs text-muted-foreground">{row.label}</dt>
            <dd className="text-right font-mono text-xs font-medium tabular-nums text-foreground">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function DaysPanel({
  entry,
  keys,
  today,
  fixtures = [],
  matches = [],
}: {
  entry: CalendarEvent;
  keys: string[];
  today: string;
  fixtures?: TeamFixture[];
  matches?: BracketMatch[];
}) {
  if (keys.length === 0) return null;
  const countByDay = new Map<string, number>();
  if (fixtures.length > 0) {
    for (const g of groupFixturesByMatchday(fixtures, { order: "asc" })) {
      if (g.key !== "tbd") countByDay.set(g.key, g.rows.length);
    }
  } else if (matches.length > 0) {
    for (const match of matches) {
      const day = stampDay(match.scheduledAt);
      if (day) countByDay.set(day, (countByDay.get(day) ?? 0) + 1);
    }
  }
  return (
    <Panel title="Competition days" meta={String(keys.length)}>
      <ul className="divide-y divide-border/60">
        {keys.map((key) => {
          const index = dayOfEvent(key, entry.start, entry.end) ?? 0;
          const isToday = key === today;
          const matchCount = countByDay.get(key);
          return (
            <li key={key}>
              <Link
                href={`/schedule?season=${encodeURIComponent(entry.season)}&league=${encodeURIComponent(entry.league)}&day=${encodeURIComponent(key)}`}
                className={cn(
                  "flex min-h-[38px] items-center justify-between gap-2 px-4 py-2 text-xs transition-colors hover:bg-accent/50 hover:no-underline sm:min-h-0",
                  isToday && "bg-secondary/70",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span className="w-4 text-right font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                    {index}
                  </span>
                  <span className={cn("font-mono tabular-nums", isToday ? "font-semibold text-foreground" : "text-muted-foreground")}>
                    {keyLabel(key)}
                  </span>
                </span>
                {isToday ? (
                  <LiveChip label="Today" />
                ) : matchCount ? (
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {matchCount}m
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function SiblingsPanel({ entry }: { entry: CalendarEvent }) {
  const league = leagueByCode(entry.league);
  const target = entry.start?.getTime() ?? 0;
  const nearby = calendarEvents()
    .filter((event) => event.season === entry.season && event.league === entry.league && event.id !== entry.id)
    .sort((a, b) => {
      const at = a.start?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bt = b.start?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return Math.abs(at - target) - Math.abs(bt - target);
    })
    .slice(0, 5);

  return (
    <Panel title="Around this event">
      {nearby.length === 0 ? (
        <p className="px-4 py-3 text-xs text-muted-foreground">No other published events on this circuit.</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {nearby.map((sibling) => (
            <li key={sibling.id}>
              <Link
                href={`/schedule/${sibling.id}`}
                className="block px-4 py-2.5 transition-colors hover:bg-accent/50 hover:no-underline"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0 text-[13px] font-medium leading-snug text-foreground">
                    {sibling.title}
                  </span>
                  {sibling.status === "live" ? (
                    <Radio className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700 dark:text-red-400" aria-label="Live" />
                  ) : null}
                </span>
                <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-muted-foreground">
                  {fmtRange(sibling.start, sibling.end)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="border-t border-border px-4 py-2.5">
        <TextLink href={`/schedule?season=${entry.season}&league=${entry.league}`}>
          All {league.name} events
        </TextLink>
      </div>
    </Panel>
  );
}

function OverviewPanel({
  event,
  facts,
  days,
}: {
  event: CalendarEvent;
  facts: { label: string; value: string }[];
  days: number | null;
}) {
  const rows = [
    { label: "Circuit", value: leagueByCode(event.league).name },
    { label: "Season", value: `${event.season}–${Number(event.season) + 1}` },
    { label: "Venue", value: event.venue },
    { label: "Dates", value: fmtRange(event.start, event.end) },
    { label: "Duration", value: days ? `${days} days` : "—" },
    { label: "Presenter", value: event.sponsor },
    { label: "Prize pool", value: event.prizePool },
    ...facts,
  ].filter((row) => row.value && row.value !== "—");

  return (
    <Panel title="Event specifications">
      <dl className="divide-y divide-border/60">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-6 px-4 py-3">
            <dt className="shrink-0 text-xs text-muted-foreground">{row.label}</dt>
            <dd className="text-right text-sm font-medium leading-snug text-foreground">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function LiveBlock({ match }: { match: LiveMatch }) {
  return (
    <div className="bg-card px-4 py-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-red-700 dark:text-red-400">
        <Radio className="h-3.5 w-3.5" aria-hidden="true" />
        On table now
      </p>
      <ol className="mt-2 space-y-1">
        {match.sides.map((side, index) => (
          <li key={`${side.name}-${index}`} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-sm font-medium text-foreground">{side.name}</span>
            <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-red-700 dark:text-red-400">{side.points}</span>
          </li>
        ))}
      </ol>
      <p className="mt-1.5 font-mono text-xs tabular-nums text-muted-foreground">
        Set {match.latestSet.setNo}
        {match.latestSet.target !== null ? ` · race to ${match.latestSet.target}` : ""} ·{" "}
        {match.sides[0]?.setsWon ?? 0}–{match.sides[1]?.setsWon ?? 0} in sets
      </p>
      {match.competition || !match.pstCode ? null : (
        <Link
          href={`/matches/${match.pstCode}?live=1`}
          className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-foreground transition-colors hover:text-muted-foreground hover:no-underline"
        >
          Open live card
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function buildFacts(detail: Awaited<ReturnType<typeof getTournamentDetail>>) {
  if (!detail) return [];
  const nameIndex = getPlayerNameIndex();
  const rawWinner = cleanDisplayText(detail.PREV_WINNER_NAME_EN || detail.PREV_WINNER_NAME);
  const winner =
    rawWinner && !isPlaceholder(rawWinner)
      ? hasHangul(rawWinner)
        ? resolveKoreanName(rawWinner, nameIndex) || romanizeKoreanName(rawWinner)
        : rawWinner
      : "";
  return [
    { label: "Table", value: cleanDisplayText(detail.TABLE_MODEL) },
    { label: "Ball", value: cleanDisplayText(detail.BALL_MODEL) },
    { label: "Cloth", value: cleanDisplayText(detail.CLOTH_MODEL) },
    { label: "Broadcast", value: cleanDisplayText(detail.BROADCAST_EN || detail.BROADCAST) },
    { label: "Champion prize", value: cleanDisplayText(detail.WINNING_PRIZE_EN || detail.WINNING_PRIZE) },
    { label: "Defending champion", value: winner },
  ].filter((row) => row.value && !isPlaceholder(row.value));
}

function nextUp({
  fixtures,
  matches,
  eventSeq,
  seasonCode,
  round,
}: {
  fixtures: TeamFixture[];
  matches: BracketMatch[];
  eventSeq: string;
  seasonCode?: string;
  round?: string;
}): NextFixture | null {
  const pending = fixtures
    .filter((fixture) => !fixture.played)
    .sort((a, b) => (a.playedAt ?? "9999").localeCompare(b.playedAt ?? "9999"));
  const fixture = pending[0];
  if (fixture) {
    const query = new URLSearchParams({
      ...(seasonCode ? { season: seasonCode } : {}),
      ...(round ? { round } : {}),
    }).toString();
    return {
      home: fixture.home.name,
      away: fixture.away.name,
      at: fixture.playedAt,
      label: distanceLabel(fixture.playedAt),
      href: fixture.gameNo
        ? `/teams/matches/${fixture.gameNo}${query ? `?${query}` : ""}`
        : null,
    };
  }

  const pendingDrawn = matches
    .filter(
      (match) =>
        !match.live &&
        !match.pstCode &&
        match.sides.every((side) => side.sets === null || side.sets === undefined),
    )
    .sort((a, b) => (a.scheduledAt ?? "9999").localeCompare(b.scheduledAt ?? "9999"));
  if (pendingDrawn.length === 0) return null;
  const nowKst = kstNowStamp();
  const drawn =
    pendingDrawn.find((match) => match.scheduledAt && match.scheduledAt >= nowKst) ?? pendingDrawn[0];
  const homeCode = drawn.sides[0]?.memCode;
  const awayCode = drawn.sides[1]?.memCode;
  const homeName = drawn.sides[0]?.name ?? "TBD";
  const awayName = drawn.sides[1]?.name ?? "TBD";
  const fixtureParams = new URLSearchParams({
    seq: eventSeq,
    round: drawn.round,
    home: homeName,
    away: awayName,
    ...(drawn.matchNo ? { match: drawn.matchNo } : {}),
    ...(drawn.scheduledAt ? { at: drawn.scheduledAt } : {}),
    ...(drawn.table ? { table: drawn.table } : {}),
    ...(homeCode ? { a: homeCode } : {}),
    ...(awayCode ? { b: awayCode } : {}),
  });
  return {
    home: homeName,
    away: awayName,
    at: drawn.scheduledAt,
    label: distanceLabel(drawn.scheduledAt),
    href: `/fixtures?${fixtureParams.toString()}`,
    compareHref:
      homeCode && awayCode
        ? `/compare?a=${encodeURIComponent(homeCode)}&b=${encodeURIComponent(awayCode)}`
        : null,
  };
}

function kstNowStamp(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .formatToParts(new Date())
    .reduce<Record<string, string>>((acc, part) => ((acc[part.type] = part.value), acc), {});
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

function distanceLabel(stamp: string | null): string {
  const clock = clockLabel(stamp);
  const day = stampDay(stamp);
  if (!day) return "Time to be confirmed";
  const today = kstDay();
  if (!today) return clock ?? "Scheduled";
  if (day === today) return clock ? `Today ${clock}` : "Today";
  const diff = Math.round(
    (new Date(`${day}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86_400_000,
  );
  if (diff === 1) return clock ? `Tomorrow ${clock}` : "Tomorrow";
  if (diff < 0) return clock ? `Played ${clock}` : "Played";
  const date = new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
  return clock ? `${date} ${clock}` : date;
}

function keyLabel(key: string): string {
  return new Date(`${key}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}
