/**
 * The schedule feed returns one season per request. `npm run build-calendar`
 * combines seasons into a static index. Read changing details such as match
 * codes, winners and broadcasts from the live feed.
 */

import raw from "./data/calendar.json";
import { eventArtUrl } from "../event-art";
import { eventStatus, type Event, type EventStatus } from "../normalize";
import { cleanDisplayText, hasHangul, isPlaceholder, kstDay, parseIsoDay, isoDay, shiftIsoDay } from "../format";
import { englishSponsor, getPlayerNameIndex, resolveKoreanName, translateKoreanTourTitle } from "./service";

interface CalendarRow {
  id: string;
  title: string;
  league: string;
  season: string;
  start: string | null;
  end: string | null;
  venue: string | null;
  sponsor: string | null;
  prizePool: string | null;
  championPrize: string | null;
  defendingChampion: string | null;
  players: number | null;
  teams: number | null;
  /** Upstream asset path under `/resources/upload`, with a leading slash. */
  logoPath: string | null;
  guideUrl: string | null;
  top: boolean;
}

/**
 * A calendar event. Structurally an `Event`, so everything that already renders
 * an event keeps working — `raw` is the one field a calendar entry cannot fill,
 * because the feed has fields (`MATCH_CODE`, `BROADCAST`) that move daily.
 */
export interface CalendarEvent extends Omit<Event, "raw"> {
  /** True when the association pinned this event to the top of its schedule. */
  top: boolean;
}

const ROWS = raw as CalendarRow[];

/**
 * The crest for an event, sized for a 56 px header or a 44 px row.
 *
 * Sponsor artwork is a 20–80 KB plate; the proxy re-encodes it to a 128 px
 * WebP, which is why this is a URL and not the original path.
 */
function crest(logoPath: string | null): string | null {
  if (!logoPath) return null;
  return eventArtUrl(`https://pbatour.org/resources/upload${logoPath}`, 128);
}

function toEvent(row: CalendarRow, now = new Date()): CalendarEvent {
  const start = parseIsoDay(row.start);
  const end = parseIsoDay(row.end ?? row.start);
  const status: EventStatus = eventStatus(start, end, now);
  const rawChamp = cleanDisplayText(row.defendingChampion);
  const resolvedChamp =
    rawChamp && !isPlaceholder(rawChamp)
      ? row.league === "TLG"
        ? hasHangul(rawChamp)
          ? englishSponsor(rawChamp)
          : rawChamp
        : hasHangul(rawChamp)
          ? resolveKoreanName(rawChamp, getPlayerNameIndex())
          : rawChamp
      : "";
  const champion = resolvedChamp || "—";
  return {
    id: row.id,
    title: translateKoreanTourTitle(row.title),
    league: row.league,
    season: row.season,
    start,
    end,
    venue: cleanDisplayText(row.venue) || "Venue to be announced",
    sponsor: cleanDisplayText(row.sponsor) || "—",
    prizePool: cleanDisplayText(row.prizePool) || "—",
    championPrize: cleanDisplayText(row.championPrize) || "—",
    broadcast: "—",
    defendingChampion: champion,
    table: "—",
    ball: "—",
    cloth: "—",
    entrants: { players: row.players, teams: row.teams },
    logo: crest(row.logoPath),
    hasDetail: row.top,
    guideUrl: row.guideUrl,
    status,
    top: row.top,
  };
}

let cachedEventsDay = "";
let cachedEventsList: CalendarEvent[] = [];

/** Every event, chronological, memoized per KST calendar day. */
export function calendarEvents(): CalendarEvent[] {
  const todayKey = kstDay();
  if (cachedEventsDay !== todayKey) {
    const now = new Date();
    cachedEventsList = ROWS.map((row) => toEvent(row, now));
    cachedEventsDay = todayKey;
  }
  return cachedEventsList;
}

/** The seasons the calendar covers, newest first, with their event counts. */
export function calendarSeasons(): { code: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const row of ROWS) counts.set(row.season, (counts.get(row.season) ?? 0) + 1);
  return [...counts.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.code.localeCompare(a.code));
}

/** One season's events, chronological. */
export function calendarForSeason(season: string): CalendarEvent[] {
  return calendarEvents().filter((event) => event.season === season);
}

/** One event by its schedule sequence number. */
export function calendarEvent(id: string): CalendarEvent | null {
  return calendarEvents().find((entry) => entry.id === id) ?? null;
}

/** Season labels read "2026-2027"; the calendar stores the opening year. */
export function seasonTitle(code: string): string {
  const seasons = calendarSeasons();
  const index = seasons.findIndex((season) => season.code === code);
  if (index === -1) return code;
  return `${code}-${Number(code) + 1}`;
}

/** Events overlapping one calendar day (`YYYY-MM-DD`). */
export function eventsOnDay(day: string, events = calendarEvents()): CalendarEvent[] {
  return events.filter((event) => {
    const start = isoDay(event.start);
    const end = isoDay(event.end) ?? start;
    if (!start) return false;
    return day >= start && day <= (end ?? start);
  });
}

/** The next day on or after `day` that has an event — O(N) interval scan. */
export function nextActiveDay(day: string, events = calendarEvents()): string | null {
  let best: string | null = null;
  for (const event of events) {
    const start = isoDay(event.start);
    const end = isoDay(event.end) ?? start;
    if (!start || !end || end < start || end < day) continue;
    const candidate = start <= day ? day : start;
    if (candidate === day) return day;
    if (best === null || candidate < best) best = candidate;
  }
  return best;
}

/** The most recent day before `day` that had an event — O(N) interval scan. */
export function previousActiveDay(day: string, events = calendarEvents()): string | null {
  const yesterday = shiftIsoDay(day, -1);
  let best: string | null = null;
  for (const event of events) {
    const start = isoDay(event.start);
    const end = isoDay(event.end) ?? start;
    if (!start || !end || end < start || start >= day) continue;
    const candidate = end >= day ? yesterday : end;
    if (candidate === yesterday) return yesterday;
    if (best === null || candidate > best) best = candidate;
  }
  return best;
}
