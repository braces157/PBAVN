/**
 * Pure parser for the scoring terminal's name-search rows.
 *
 *   GET /mob/contest_new/code_behind/contest_result_sur.asp
 *       ?TourCode=&iBLCode=128&iPage=1&txt_Search=<latin name>&LangCode=en
 *
 * The search scans every bracket depth of one tour, so the rows arrive as a
 * flat stream of `set_box` blocks, each introduced by a `tit_round` heading
 * that names the round. A heading can cover several blocks, so the current
 * heading is carried forward to rows that bring none of their own.
 * `./match-search` adds the transport and the fan-out.
 */

import { resultSides, text, withoutImages, type ResultSide } from "./terminal-parse.ts";

export type HistorySide = ResultSide;

export interface SearchedMatch {
  pstCode: string;
  matchNo: string;
  /** Canonical English label resolved from the tit_round heading. */
  round: string;
  /** The terminal publishes the kickoff verbatim; a search row often carries the time only. */
  scheduledAt: string | null;
  isPointsFormat?: boolean;
  sides: HistorySide[];
}

/** A full `YY-MM-DD HH:MM` stamp, or the time-only form the search rows publish. */
const TIMESTAMP = /^(?:\d{2}-\d{2}-\d{2}\s+)?\d{1,2}:\d{2}$/;

export function parseSearchRows(html: string | null): SearchedMatch[] {
  if (!html) return [];

  const source = withoutImages(html);

  const matches: SearchedMatch[] = [];
  let round = "";

  for (const block of source.split(/<div class="set_box">/i).slice(1)) {
    const heading = block.match(/class="tit_round"[^>]*>([\s\S]*?)<\/div>/i)?.[1];
    if (heading) {
      const strong = heading.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i)?.[1];
      round = text(strong ?? heading.replace(/<span[^>]*>([\s\S]*?)<\/span>/gi, "")) || round;
    }

    const pstCode = block.match(/setview\(\s*(\d+)\s*\)/i)?.[1] ?? null;
    if (!pstCode) continue;

    const noLabel = block.match(/class="no_order[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? "";
    const matchNo = text(noLabel).replace(/^No\s*/i, "").trim();

    const stamp = [...block.matchAll(/<span class="t14"[^>]*>([\s\S]*?)<\/span>/gi)]
      .map((item) => text(item[1]))
      .find((value) => TIMESTAMP.test(value));
    const scheduledAt = stamp ?? null;

    const { sides, isPointsFormat } = resultSides(block);
    if (!sides.length) continue;

    matches.push({
      pstCode,
      matchNo: matchNo || "—",
      round,
      scheduledAt,
      ...(isPointsFormat ? { isPointsFormat: true } : {}),
      sides,
    });
  }

  return matches;
}

export { parseSearchRows as parseSearchHtml };
