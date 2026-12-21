import { unstable_cache } from "next/cache";
import { bracketPageLimit, bracketSizesForLeague } from "./bracket";
import { parseBracketRows, type BracketMatch } from "./bracket-parse";
import { parseDatedBracketRows, type DatedMatch } from "./bracket-dated-parse";
import type { CalendarEvent } from "./calendar";
import { datedToDayMatch, liveCardToDayMatch, upcomingCardToDayMatch } from "./day-adapters";
import { readParsedCache, writeParsedCache, type EventMatches } from "./day-cache";
import { parseLiveTourCards, parseUpcomingTourCards } from "./day-cards-parse";
import { mergeDayMatches } from "./day-merge";
import { fetchDatedHtmlFragment, fetchHtmlFragment } from "./http";
import type { DayMatch } from "./matches-on-day";

/** The Latin names for a bracket across `1..pages`, keyed by match code. */
async function englishNames(tourCode: string, depth: number, revalidate: number, pages: number) {
  const memKey = `en:${tourCode}:${depth}:${revalidate}:p${pages}`;
  const hot = readParsedCache<[string, string[]][]>(memKey);
  if (hot) return { names: new Map<string, string[]>(hot), reachable: true };

  const load = async (code: string, bracketDepth: number, ttl: number, maxPage: number) => {
    const htmls = await Promise.all(
      Array.from({ length: maxPage }, (_, index) =>
        fetchHtmlFragment(
          `/mob/contest_new/code_behind/contest_result_sur.asp?TourCode=${encodeURIComponent(code)}&iBLCode=${bracketDepth}&iPage=${index + 1}&txt_Search=&LangCode=en`,
          { revalidate: ttl, timeoutMs: 12_000, allowEmpty: true },
        ),
      ),
    );
    const pairs: [string, string[]][] = [];
    for (let index = 0; index < htmls.length; index++) {
      const html = htmls[index];
      if (html === null) throw new Error("UNREACHABLE");
      const rows: BracketMatch[] = parseBracketRows(html, bracketDepth);
      if (rows.length === 0) break;
      for (const row of rows) {
        pairs.push([row.pstCode, row.sides.map((side) => side.name)]);
      }
    }
    writeParsedCache(memKey, pairs, ttl);
    return pairs;
  };
  const read = revalidate === 0 ? load : unstable_cache(
    load,
    ["pba-day-english-names", `ttl-${revalidate}`],
    { revalidate },
  );

  try {
    const pairs = await read(tourCode, depth, revalidate, pages);
    return { names: new Map<string, string[]>(pairs), reachable: true };
  } catch {
    return { names: new Map<string, string[]>(), reachable: false };
  }
}

/** The dated rows for one bracket depth, walking back through the pages until
 * the day is covered. A page holds the 20 newest rows, so a deep draw's first
 * round needs several pages before its oldest row predates `day`. */
async function datedRows(tourCode: string, depth: number, revalidate: number, day: string) {
  const memKey = `dr:${tourCode}:${depth}:${revalidate}:${day}`;
  const hot = readParsedCache<{ rows: DatedMatch[]; pagesRead: number }>(memKey);
  if (hot) return { ...hot, reachable: true };

  const load = async (code: string, bracketDepth: number, ttl: number, targetDay: string) => {
    const rows: DatedMatch[] = [];
    let pagesRead = 0;
    for (let page = 1; page <= bracketPageLimit(bracketDepth); page++) {
      const html = await fetchDatedHtmlFragment(
        `/mob/contest_new/code_behind/contest_result_sur.asp?TourCode=${encodeURIComponent(code)}&iBLCode=${bracketDepth}&iPage=${page}&txt_Search=`,
        { revalidate: ttl, timeoutMs: 12_000, allowEmpty: true },
      );
      if (html === null) throw new Error("UNREACHABLE");
      pagesRead = page;
      const pageRows = parseDatedBracketRows(html, bracketDepth);
      if (pageRows.length === 0) break;
      rows.push(...pageRows);
      // Rows arrive newest first: once the oldest row on this page predates the
      // day, later pages cannot contain it.
      const oldest = pageRows
        .map((row) => row.at)
        .filter((value): value is string => Boolean(value))
        .sort()[0];
      if (oldest && oldest.slice(0, 10) < targetDay) break;
    }
    const result = { rows, pagesRead: Math.max(1, pagesRead) };
    writeParsedCache(memKey, result, ttl);
    return result;
  };
  const read = revalidate === 0 ? load : unstable_cache(
    load,
    ["pba-day-dated-rows", `ttl-${revalidate}`],
    { revalidate },
  );

  try {
    const result = await read(tourCode, depth, revalidate, day);
    return { ...result, reachable: true };
  } catch {
    return { rows: [] as DatedMatch[], pagesRead: 1, reachable: false };
  }
}

async function liveTourMatches(
  tourCode: string,
  event: CalendarEvent,
  now: string,
): Promise<EventMatches> {
  const html = await fetchHtmlFragment(
    `/mob/contest_new/code_behind/live_info.asp?TourCode=${encodeURIComponent(tourCode)}&LangCode=en`,
    { revalidate: 15, timeoutMs: 8_000, allowEmpty: true },
  );
  if (html === null) return { matches: [], failed: true };
  const cards = parseLiveTourCards(html).filter((card) => !card.tourCode || card.tourCode === tourCode);
  return {
    matches: cards.map((card) => liveCardToDayMatch(card, event, now)),
    failed: false,
  };
}

async function upcomingTourMatches(
  tourCode: string,
  event: CalendarEvent,
  day: string,
  revalidate: number,
): Promise<EventMatches> {
  const html = await fetchHtmlFragment(
    `/mob/contest_new/code_behind/next_game_new2.asp?txt_Search=&TourCode=${encodeURIComponent(tourCode)}&LangCode=en`,
    { revalidate, timeoutMs: 12_000, allowEmpty: true },
  );
  if (html === null) return { matches: [], failed: true };
  const targetMonthDay = day.slice(5, 10);
  const cards = parseUpcomingTourCards(html).filter(
    (card) => card.monthDay === targetMonthDay && (!card.tourCode || card.tourCode === tourCode),
  );
  return {
    matches: cards.map((card) => upcomingCardToDayMatch(card, tourCode, event, day)),
    failed: false,
  };
}

export async function tourMatches(
  tourCode: string,
  event: CalendarEvent,
  day: string,
  now: string,
  revalidate: number,
): Promise<EventMatches> {
  const today = now.slice(0, 10);
  // Read all three terminal surfaces in parallel:
  //   1. ended bracket rows (`contest_result_sur.asp`) for recorded results
  //   2. live tables (`live_info.asp`) when looking at today
  //   3. scheduled fixtures (`next_game_new2.asp`) for today and upcoming days
  const depths = [...bracketSizesForLeague(event.league)].reverse();
  const [perDepth, liveResult, upcomingResult] = await Promise.all([
    Promise.all(
      depths.map(async (depth) => {
        const dated = await datedRows(tourCode, depth, revalidate, day);
        if (!dated.reachable) return { matches: [] as DayMatch[], failed: true };
        if (dated.rows.length === 0) return { matches: [] as DayMatch[], failed: false };

        const onDay = dated.rows.filter((row) => row.day === day);
        if (onDay.length === 0) return { matches: [] as DayMatch[], failed: false };

        const english = await englishNames(tourCode, depth, revalidate, dated.pagesRead);
        return {
          matches: onDay.map((row) =>
            datedToDayMatch(row, english.names.get(row.pstCode), event, now),
          ),
          failed: !english.reachable,
        };
      }),
    ),
    day === today
      ? liveTourMatches(tourCode, event, now)
      : Promise.resolve<EventMatches>({ matches: [], failed: false }),
    day >= today
      ? upcomingTourMatches(tourCode, event, day, revalidate)
      : Promise.resolve<EventMatches>({ matches: [], failed: false }),
  ]);

  return mergeDayMatches(perDepth, liveResult, upcomingResult);
}
