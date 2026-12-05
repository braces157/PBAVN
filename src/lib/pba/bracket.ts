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
import { mergeDatedBracketRows, parseBracketRows, type BracketMatch } from "./bracket-parse";
import { parseDatedBracketRows } from "./bracket-dated-parse";

export type { BracketMatch, BracketSide } from "./bracket-parse";
export { mergeDatedBracketRows, parseBracketRows, bracketRound } from "./bracket-parse";

/** Deepest bracket the association has run (Dream Tour runs 512, LPBA qualifying uses 256). */
export const BRACKET_SIZES = [512, 256, 128, 64, 32, 16, 8, 4, 2] as const;

function bracketSizesForLeague(league?: string): readonly number[] {
  const upper = (league ?? "").toUpperCase();
  if (upper === "PBA1") return [128, 64, 32, 16, 8, 4, 2];
  if (upper === "LPBA1") return [256, 128, 64, 32, 16, 8, 4, 2];
  return BRACKET_SIZES;
}

/** A bracket page holds twenty rows. */
const PAGE_SIZE = 20;
/** How far to page within one bracket before giving up on a partial event. */
const MAX_PAGES = 8;

/** Finished events change rarely; a live one is re-read within minutes. */
const REVALIDATE = 600;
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
  for (let page = 2; page <= MAX_PAGES; page += 1) {
    const next = await fetchBracketPage(tourCode, bracketSize, page, revalidate);
    matches.push(...next);
    if (next.length < PAGE_SIZE) break;
  }
  return matches;
}

/**
 * Every match of an event, final first.
 *
 * The final is the match people came for, so the deepest bracket is listed
 * last rather than first. A bracket that never ran answers with no rows, so
 * nothing has to be guessed about which depths an event used. One upstream
 * request per bracket page, all sizes fanned out together. The window follows
 * the event's state — ten minutes while it can still be played, a day once it
 * is settled (the transport keys its store on the window, so the two do not
 * evict each other).
 */
export async function getEventMatches(
  tourCode: string,
  { settled = false, league }: { settled?: boolean; league?: string } = {},
): Promise<BracketMatch[]> {
  if (!/^\d+$/.test(tourCode)) return [];

  const revalidate = settled ? REVALIDATE_FINAL : REVALIDATE;
  const sizes = bracketSizesForLeague(league);
  const bySize = await Promise.all(sizes.map((size) => fetchBracket(tourCode, size, revalidate)));

  return bySize
    .flat()
    .sort((a, b) => {
      if (a.bracketSize !== b.bracketSize) return a.bracketSize - b.bracketSize;
      return a.matchNo.localeCompare(b.matchNo, "en", { numeric: true });
    });
}
