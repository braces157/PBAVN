import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { calendarEvent } from "@/lib/pba/calendar";
import { getPlayerCards, type PlayerCard } from "@/lib/pba/player-cards";
import { resolvePlayerCode } from "@/lib/pba/service";
import { EmptyState, Panel } from "@/components/ui/primitives";
import { DataStatus } from "@/components/site/data-status";
import { BracketTree } from "@/components/domain/bracket-tree";
import { CompletedEventSummary, NowNextStrip, LiveIdle } from "@/components/domain/now-next";
import { isValidSeqId } from "@/lib/security";
import { loadDetail, loadEvent } from "./load-event";
import { detailCalendarEntry, eventModel } from "./event-model";
import { EventHeader } from "./event-header";
import { EventStandingsPanel, TeamStandingsPanel } from "./event-standings";
import { TeamFixturesPanel } from "./event-team-fixtures";
import { DaysPanel, SiblingsPanel } from "./event-ancillary";
import { EventQuickFacts, OverviewPanel } from "./event-facts";
import { LiveBlock } from "./event-live-block";

export const revalidate = 300;

interface PageProps {
  params: Promise<{ seq: string }>;
  searchParams: SearchParams<"all" | "tab">;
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

  const data = await loadEvent(seq, search);
  if (!data) notFound();
  const { entry, showAll, isTeamLeague, tab, matchCode, teamEvent, matches, feed, eventRankings, failures } = data;
  const {
    liveMatch, sisterEvent, fixtures, livePstCodes, days, keys, today, next, facts,
    completedChampion, completedDrawLabel, standingsHref, bracketPlayerAliases,
  } = eventModel(data);

  const bracketPlayers: Record<string, PlayerCard> = {};
  if (!isTeamLeague && tab === "bracket") {
    const sides = matches.flatMap((match) => match.sides).filter((side) => side.name);
    const codeOf = (side: (typeof sides)[number]) => side.memCode || resolvePlayerCode(side.name);
    const cards = await getPlayerCards(sides.map(codeOf));
    for (const side of sides) {
      const card = cards[codeOf(side) ?? ""];
      if (card) bracketPlayers[side.memCode || side.name.trim().toLowerCase()] = card;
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
              players={bracketPlayers}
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
