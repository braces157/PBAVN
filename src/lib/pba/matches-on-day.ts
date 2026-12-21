/**
 * Every match of a calendar day — played, in play, and still to play.
 *
 * This is the question a scoreboard index exists to answer: "what is on today".
 * An event that runs eight days says nothing about which of its 45 fixtures fall
 * on the day being looked at; the terminal knows exactly. Three states matter and
 * all three belong on the page:
 *
 *   up next   a fixture with a kickoff later today
 *   live      kicked off, no final result recorded yet
 *   final     a recorded result
 *
 * ## Where the dates come from
 *
 * Two different feeds, chosen by circuit:
 *
 *   Team League   fixture rows on the team terminal carry `YYYY-MM-DD HH:MM`,
 *                 already in English ("Huons", "CROWN HAITAI LAON").
 *   Tour events   the scoring terminal's bracket rows. Only the Korean variant
 *                 publishes the match **date** (the English one cuts the stamp to
 *                 a bare clock and drops the win/loss mark), so the bracket is
 *                 read twice — Korean for the day and the result, English for the
 *                 names — and the two join on the match code, never on a name.
 *
 * Bracket pages arrive newest first. Stop once a page predates the target
 * day or the draw has no more slots.
 *
 * ## The stamp is local time
 *
 * The association publishes `YY-MM-DD HH:MM` in its own timezone, and it is
 * compared as written: a 23:19 result belongs to the evening it was played, not
 * to the next day in a viewer's timezone.
 */

import { getTournamentDetail } from "./api";
import { calendarEvents, eventsOnDay, type CalendarEvent } from "./calendar";
import { tourMatches } from "./day-bracket";
import { cachedDayEvent, type EventMatches } from "./day-cache";
import { teamLeagueMatches } from "./day-team";
import { resolvePlayerAliases } from "./player-identity";

/** A day that is over does not change; today is re-read within the minute. */
const PAST_TTL = 600;
const TODAY_TTL = 60;

export type MatchState = "final" | "live" | "next";

export interface DayMatch {
  /** The match code (tour) or fixture number (team league). Stable per match. */
  key: string;
  pstCode: string;
  state: MatchState;
  /** Display names, Latin script. */
  home: string;
  away: string;
  homeAliases?: string[];
  awayAliases?: string[];
  homeMemCode: string | null;
  awayMemCode: string | null;
  homeNation?: string | null;
  awayNation?: string | null;
  homeSets: number | null;
  awaySets: number | null;
  homeWon: boolean;
  awayWon: boolean;
  homeAverage: number | null;
  awayAverage: number | null;
  homeHighRun: number | null;
  awayHighRun: number | null;
  /** `YYYY-MM-DD HH:MM`; null when the feed published none. */
  at: string | null;
  /** `HH:MM` for the gutter. */
  clock: string | null;
  round: string;
  matchNo: string;
  /** Where the row opens: its scorecard, or its fixture card. */
  href: string | null;
  /** True when `homeSets`/`awaySets` carry single-game points rather than sets won. */
  isPointsFormat?: boolean;
  /** The event this match belongs to, when the calendar can place it. */
  event: CalendarEvent | null;
}

export interface DayBoard {
  day: string;
  matches: DayMatch[];
  /** Events running that day, including ones with no fixture published yet. */
  events: CalendarEvent[];
  /** True when at least one read failed, so the list may be incomplete. */
  partial: boolean;
}

function ttlFor(day: string, today: string): number {
  return day >= today ? TODAY_TTL : PAST_TTL;
}

/**
 * The tour code behind an event sequence number.
 *
 * The schedule feed publishes it as `MATCH_CODE` on the event's own row; the
 * committed calendar leaves it out because it is assigned when a draw is made.
 */
async function eventTourCode(
  seq: string,
  revalidate = 300,
): Promise<{ code: string | null; failed: boolean }> {
  const detail = await getTournamentDetail(seq, { revalidate });
  // A read that never answered is a failure worth warning about; an answer
  // without a match code just means the draw is not made yet.
  if (detail === null) return { code: null, failed: true };
  const code = String(detail.MATCH_CODE ?? "").trim();
  return { code: /^\d+$/.test(code) ? code : null, failed: false };
}

const STATE_ORDER: Record<MatchState, number> = { live: 0, next: 1, final: 2 };

async function matchesForEvent(event: CalendarEvent, day: string, now: string): Promise<EventMatches> {
  const today = now.slice(0, 10);
  async function load(fresh: boolean): Promise<EventMatches> {
    const revalidate = fresh ? 0 : ttlFor(day, today);
    const tour = await eventTourCode(event.id, revalidate);
    if (!tour.code) return { matches: [], failed: tour.failed };
    return event.league === "TLG"
      ? teamLeagueMatches(tour.code, event, day, now, fresh)
      : tourMatches(tour.code, event, day, now, revalidate);
  }
  return day < today ? cachedDayEvent(event, day, load) : load(false);
}

export async function getDayBoard(
  day: string,
  universe: CalendarEvent[] = calendarEvents(),
): Promise<DayBoard> {
  const now = normaliseNow(new Date());

  const events = eventsOnDay(day, universe);

  const results = await Promise.all(events.map(event => matchesForEvent(event, day, now)));

  const matches = results.flatMap((result) => result.matches).map((match) => {
    const homeAliases = resolvePlayerAliases(match.homeMemCode, match.home);
    const awayAliases = resolvePlayerAliases(match.awayMemCode, match.away);
    return {
      ...match,
      ...(homeAliases.length > 0 ? { homeAliases } : {}),
      ...(awayAliases.length > 0 ? { awayAliases } : {}),
    };
  });
  matches.sort((a, b) => {
    const byState = STATE_ORDER[a.state] - STATE_ORDER[b.state];
    if (byState !== 0) return byState;
    // Played history reads newest first; what is still to come reads soonest first.
    return a.state === "final"
      ? (b.at ?? "").localeCompare(a.at ?? "")
      : (a.at ?? "").localeCompare(b.at ?? "");
  });

  return {
    day,
    matches,
    events,
    partial: results.some((result) => result.failed),
  };
}

/** `YYYY-MM-DD HH:MM` on the Korea clock, the same clock the terminal stamps
 * with; a server-local read would class every KST evening match as up next. */
function normaliseNow(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .formatToParts(date)
    .reduce<Record<string, string>>((acc, part) => ((acc[part.type] = part.value), acc), {});
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}
