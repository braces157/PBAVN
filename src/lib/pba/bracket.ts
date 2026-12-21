/**
 * Event brackets: every match in a tournament, with a way into its card.
 *
 * The scoring terminal renders one row per drawn match, grouped by bracket
 * depth, and each row carries the match code that opens the turn-by-turn card:
 *
 *   GET /mob/contest_new/code_behind/contest_result_sur.asp
 *       ?TourCode=&iBLCode=<bracket size>&iPage=1&txt_Search=
 *
 * `iBLCode` is the bracket size (2 final, 4 semi-final, 8 quarter-final, and so
 * on), twenty rows to a page, and `txt_Search` must be present or the service
 * refuses the request. Rows are the only place the tour API and the scoring
 * terminal meet: the tour code comes from the schedule feed, the match code
 * only exists here.
 */

import { fetchDatedHtmlFragment, fetchHtmlFragment } from "./http";
import {
  mergeDatedBracketRows,
  mergeEventBracketMatches,
  parseBracketRows,
  parseRoundBracketSize,
  parseScheduledBracketRows,
  type BracketMatch,
} from "./bracket-parse";
import { parseDatedBracketRows } from "./bracket-dated-parse";
import { parseLiveTourCards } from "./day-cards-parse";

export type { BracketMatch, BracketSide } from "./bracket-parse";
export {
  mergeDatedBracketRows,
  mergeEventBracketMatches,
  parseBracketRows,
  parseRoundBracketSize,
  parseScheduledBracketRows,
  bracketRound,
} from "./bracket-parse";

/** Deepest bracket the association has run (Dream Tour runs 512, LPBA qualifying uses 256). */
export const BRACKET_SIZES = [512, 256, 128, 64, 32, 16, 8, 4, 2] as const;

export function bracketSizesForLeague(league?: string): readonly number[] {
  const upper = (league ?? "").toUpperCase();
  if (upper === "PBA1") return [128, 64, 32, 16, 8, 4, 2];
  if (upper === "LPBA1") return [256, 128, 64, 32, 16, 8, 4, 2];
  return BRACKET_SIZES;
}

/** A bracket page holds twenty rows. */
const PAGE_SIZE = 20;

/** Each match uses two slots in the draw. A 512-player round needs 13 pages. */
export function bracketPageLimit(size: number): number {
  return Math.ceil(size / (2 * PAGE_SIZE));
}

/** Finished events change rarely; active/upcoming draws refresh within minutes. */
const REVALIDATE = 300;
/** Scheduled draw (`contest_schedule.asp`) refreshes promptly as rounds open. */
const REVALIDATE_SCHEDULE = 180;
/** Live tables (`live_info.asp`) are short-lived and never serve stale past TTL. */
const REVALIDATE_LIVE = 15;
/** A settled tournament's draws never change again. */
const REVALIDATE_FINAL = 86_400;

async function fetchBracketPage(
  tourCode: string,
  bracketSize: number,
  page: number,
  revalidate: number,
): Promise<BracketMatch[]> {
  const basePath = `/mob/contest_new/code_behind/contest_result_sur.asp?TourCode=${encodeURIComponent(tourCode)}&iBLCode=${bracketSize}&iPage=${page}&txt_Search=`;
  const [enHtml, koHtml] = await Promise.all([
    fetchHtmlFragment(`${basePath}&LangCode=en`, { revalidate, timeoutMs: 12_000, allowEmpty: true }),
    fetchDatedHtmlFragment(basePath, { revalidate, timeoutMs: 12_000, allowEmpty: true }),
  ]);
  const english = parseBracketRows(enHtml, bracketSize);
  const dated = parseDatedBracketRows(koHtml, bracketSize);
  return mergeDatedBracketRows(english, dated);
}

/** One bracket, paged until a short page or the page cap. */
async function fetchBracket(
  tourCode: string,
  bracketSize: number,
  revalidate: number,
): Promise<BracketMatch[]> {
  const first = await fetchBracketPage(tourCode, bracketSize, 1, revalidate);
  if (first.length < PAGE_SIZE) return first;

  const matches = [...first];
  for (let page = 2; page <= bracketPageLimit(bracketSize); page += 1) {
    const next = await fetchBracketPage(tourCode, bracketSize, page, revalidate);
    matches.push(...next);
    if (next.length < PAGE_SIZE) break;
  }
  return matches;
}

async function fetchScheduledMatches(tourCode: string): Promise<BracketMatch[]> {
  const html = await fetchHtmlFragment(
    `/mob/contest_new/code_behind/contest_schedule.asp?TourCode=${encodeURIComponent(tourCode)}&sel_GameType=&iPage=1&txt_Search=&LangCode=en`,
    { revalidate: REVALIDATE_SCHEDULE, timeoutMs: 12_000, allowEmpty: true },
  );
  return parseScheduledBracketRows(html);
}

async function fetchLiveBracketMatches(tourCode: string, league?: string): Promise<BracketMatch[]> {
  const html = await fetchHtmlFragment(
    `/mob/contest_new/code_behind/live_info.asp?TourCode=${encodeURIComponent(tourCode)}&LangCode=en`,
    { revalidate: REVALIDATE_LIVE, timeoutMs: 8_000, allowEmpty: true },
  );
  if (!html) return [];
  const cards = parseLiveTourCards(html).filter((card) => !card.tourCode || card.tourCode === tourCode);
  const out: BracketMatch[] = [];
  for (const card of cards) {
    const parsedRound = parseRoundBracketSize(card.round);
    if (!parsedRound) continue;
    const isPointsFormat = league === "LPBA1" && parsedRound.bracketSize >= 64;
    out.push({
      pstCode: card.pstCode,
      matchNo: card.matchNo,
      table: card.table,
      scheduledAt: null,
      round: parsedRound.round,
      bracketSize: parsedRound.bracketSize,
      ...(isPointsFormat ? { isPointsFormat: true } : {}),
      live: true,
      sides: card.sides.map((side) => ({
        name: side.name,
        memCode: side.memCode,
        sets: side.sets,
        average: side.average,
        highRun: side.highRun,
        won: false,
      })),
    });
  }
  return out;
}

/**
 * Every match of an event, final first.
 *
 * The final is the match people came for, so the deepest bracket is listed
 * last rather than first. A bracket that never ran answers with no rows, so
 * nothing has to be guessed about which depths an event used. For active and
 * upcoming events (`settled = false`), the scoring terminal partitions matches
 * across three disjoint surfaces — finished (`contest_result_sur.asp`), in play
 * (`live_info.asp`), and scheduled (`contest_schedule.asp`) — so all three are
 * read in parallel and merged with finished > live > scheduled precedence.
 */
export async function getEventMatches(
  tourCode: string,
  { settled = false, league }: { settled?: boolean; league?: string } = {},
): Promise<BracketMatch[]> {
  if (!/^\d+$/.test(tourCode)) return [];

  const revalidate = settled ? REVALIDATE_FINAL : REVALIDATE;
  const sizes = bracketSizesForLeague(league);
  const [bySize, live, scheduled] = await Promise.all([
    Promise.all(sizes.map((size) => fetchBracket(tourCode, size, revalidate))),
    settled ? Promise.resolve([] as BracketMatch[]) : fetchLiveBracketMatches(tourCode, league),
    settled ? Promise.resolve([] as BracketMatch[]) : fetchScheduledMatches(tourCode),
  ]);

  return mergeEventBracketMatches(bySize.flat(), live, scheduled);
}
