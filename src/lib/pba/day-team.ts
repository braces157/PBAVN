import { clockLabel, stampDay } from "../format";
import type { CalendarEvent } from "./calendar";
import type { EventMatches } from "./day-cache";
import type { DayMatch, MatchState } from "./matches-on-day";
import type { TeamFixture } from "./team-matches";
import { readEventTeamRound } from "./team-service";

function fixtureState(fixture: TeamFixture, day: string, now: string): MatchState {
  if (fixture.played) return "final";
  const at = fixture.playedAt;
  if (!at) return "next";
  // A fixture whose kickoff has passed but whose score the terminal has not
  // closed is on the table, not "upcoming".
  if (stampDay(at) === day && at <= now) return "live";
  return "next";
}

function fixtureToDayMatch(
  fixture: TeamFixture,
  event: CalendarEvent,
  roundCode: string,
  day: string,
  now: string,
): DayMatch {
  const state = fixtureState(fixture, day, now);
  return {
    key: `fixture-${fixture.gameNo ?? `${event.id}-${fixture.playedAt ?? ""}`}`,
    pstCode: fixture.gameNo ?? "",
    state,
    home: fixture.home.name,
    away: fixture.away.name,
    homeMemCode: null,
    awayMemCode: null,
    homeSets: state === "final" ? fixture.home.sets : null,
    awaySets: state === "final" ? fixture.away.sets : null,
    homeWon: state === "final" && fixture.home.won,
    awayWon: state === "final" && fixture.away.won,
    homeAverage: state === "final" ? fixture.home.average : null,
    awayAverage: state === "final" ? fixture.away.average : null,
    homeHighRun: state === "final" ? fixture.home.highRun : null,
    awayHighRun: state === "final" ? fixture.away.highRun : null,
    at: fixture.playedAt,
    clock: clockLabel(fixture.playedAt),
    round: "Team League",
    matchNo: fixture.gameNo ?? "—",
    href: fixture.gameNo
      ? `/teams/matches/${fixture.gameNo}?season=${encodeURIComponent(event.season)}&round=${encodeURIComponent(roundCode)}`
      : null,
    event,
  };
}

export async function teamLeagueMatches(
  roundCode: string,
  event: CalendarEvent,
  day: string,
  now: string,
  fresh: boolean,
): Promise<EventMatches> {
  const teamEvent = await readEventTeamRound(roundCode, event.season, fresh);
  if (!teamEvent) return { matches: [], failed: true };

  const fixtures = await teamEvent.readFixtures();
  if (fixtures === null) return { matches: [], failed: true };
  const matches = fixtures
    .filter((fixture) => stampDay(fixture.playedAt) === day)
    .map((fixture) => fixtureToDayMatch(fixture, event, roundCode, day, now));
  return { matches, failed: false };
}
