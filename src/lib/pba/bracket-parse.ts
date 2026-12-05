/**
 * Pure parser for the scoring terminal's bracket rows.
 *
 * No imports, so the markup contract is testable on its own. `./bracket` adds
 * the transport.
 */

export interface BracketSide {
  name: string;
  /** Member code, when the row carries one. */
  memCode: string | null;
  /** Sets won in the match. */
  sets: number | null;
  average: number | null;
  highRun: number | null;
  won: boolean;
}

export interface BracketMatch {
  pstCode: string;
  matchNo: string;
  /** Table the match was assigned to. */
  table: string | null;
  /** Published as `YY-MM-DD HH:MM`, in the association's local time. */
  scheduledAt: string | null;
  round: string;
  bracketSize: number;
  /** True when the upstream row published `points/innings` rather than set count. */
  isPointsFormat?: boolean;
  sides: BracketSide[];
}

const ROUNDS: Record<number, string> = {
  2: "Final",
  4: "Semi-final",
  8: "Quarter-final",
  16: "Round of 16",
  32: "Round of 32",
  64: "Round of 64",
  128: "Round of 128",
  256: "Round of 256",
  512: "Round of 512",
};

/** The round a bracket depth represents. */
export function bracketRound(bracketSize: number): string {
  return ROUNDS[bracketSize] ?? `Bracket of ${bracketSize}`;
}

function qualifyingHeading(block: string): string | null {
  const raw = block.match(/<div class="tit_round"[^>]*>[\s\S]*?<strong[^>]*>([\s\S]*?)<\/strong>/i)?.[1];
  if (!raw) return null;
  const label = text(raw).toUpperCase();
  if (label === "Q") return "Qualifying";
  if (label === "PQ") return "Prelim Qualifying";
  if (label === "PPQ") return "Pre-Qualifying";
  return null;
}

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};

function text(fragment: string): string {
  return fragment
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? " ")
    .replace(/\s+/g, " ")
    .trim();
}

function number(value: string | null): number | null {
  if (!value) return null;
  // `Number("")` is 0, so a heading like "Set" would otherwise read as a zero.
  const digits = value.replace(/[^0-9.\-]/g, "");
  if (digits === "" || digits === "-" || digits === ".") return null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : null;
}

function span(item: string, className: string): string | null {
  const match = item.match(new RegExp(`class="${className}"[^>]*>([\\s\\S]*?)</span>`, "i"));
  return match ? text(match[1]) : null;
}

/**
 * Rows from one bracket page.
 *
 * `bracketSize` is passed in rather than read from the markup: the round is a
 * property of the request, and the on-page label is a Korean abbreviation
 * ("결승", "32R") that would need translating.
 */
export function parseBracketRows(html: string | null, bracketSize: number): BracketMatch[] {
  if (!html) return [];

  const clean = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<img\b[^>]*>/gi, " ");

  const matches: BracketMatch[] = [];
  let activeQualifying: string | null = null;

  for (const block of clean.split(/<div class="set_box">/i).slice(1)) {
    const heading = qualifyingHeading(block);
    if (heading) activeQualifying = heading;
    const pstCode = block.match(/setview\(\s*(\d+)\s*\)/i)?.[1] ?? null;
    if (!pstCode) continue;

    const noLabel = block.match(/class="no_order[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? "";
    const matchNo = text(noLabel).replace(/^No\s*/i, "").trim();

    // The table and the kickoff are both plain `t14` spans; the kickoff is the
    // one that looks like a timestamp.
    const spans = [...block.matchAll(/<span class="t14"[^>]*>([\s\S]*?)<\/span>/gi)].map((match) =>
      text(match[1]),
    );
    const scheduledAt =
      spans.find((value) => /^\d{2,4}-\d{2}-\d{2}\s+\d{2}:\d{2}$/.test(value)) ??
      spans.find((value) => /^\d{1,2}:\d{2}$/.test(value)) ??
      null;
    const table = spans.find((value) => /^[A-Z]{0,2}\d{1,3}$/i.test(value)) ?? null;

    const members = [...block.matchAll(/matchlayer\(\s*'([^']*)'\s*,\s*'([^']*)'\s*\)/gi)][0];

    const sides: BracketSide[] = [];
    let isPointsFormat = false;
    for (const item of block.split(/<li\b/i).slice(1)) {
      if (!/class="t_name"/i.test(item)) continue;
      const name = span(item, "t_name");
      if (!name || /^player$/i.test(name)) continue;
      // The column heading row is a list item too. A real player row carries
      // either a set count (`t_set`) or, in LPBA points-format rounds, `points/innings`.
      const setVal = number(span(item, "t_set"));
      const pointInn = item.match(/<span[^>]*>\s*(\d+)\s*\/\s*\d+\s*<\/span>/i);
      if (setVal === null && pointInn) isPointsFormat = true;
      const sets = setVal ?? (pointInn ? number(pointInn[1]) : null);
      if (sets === null) continue;
      sides.push({
        name,
        memCode: null,
        sets,
        average: number(span(item, "t_avg")),
        highRun: number(span(item, "t_high")),
        won: /class="icon_win"/i.test(item),
      });
    }

    if (sides.length === 0) continue;

    if (members) {
      // matchlayer names the two players in row order.
      [members[1], members[2]].forEach((code, index) => {
        if (sides[index]) sides[index].memCode = code || null;
      });
    }

    matches.push({
      pstCode,
      matchNo: matchNo || "—",
      table,
      scheduledAt,
      round: activeQualifying ?? bracketRound(bracketSize),
      bracketSize,
      ...(isPointsFormat ? { isPointsFormat: true } : {}),
      sides,
    });
  }

  return matches;
}

export interface DatedBracketInfo {
  pstCode: string;
  at: string | null;
  table: string | null;
  sides: { memCode: string | null; won: boolean }[];
}

/**
 * Enrich English bracket rows (which drop the date, table code, and sometimes
 * the win flag) with timestamps, table labels, and winners from the dated feed,
 * joined strictly by `pstCode`.
 */
export function mergeDatedBracketRows(
  english: BracketMatch[],
  dated: DatedBracketInfo[],
): BracketMatch[] {
  if (english.length === 0 || dated.length === 0) return english;
  const byPst = new Map(dated.map((row) => [row.pstCode, row]));

  return english.map((row) => {
    const match = byPst.get(row.pstCode);
    if (!match) return row;

    const scheduledAt = match.at ?? row.scheduledAt;
    const table = row.table ?? match.table;
    const missingWon =
      row.sides.every((side) => !side.won) &&
      match.sides.some((side) => side.won) &&
      match.sides.length === row.sides.length;

    const sides = missingWon
      ? row.sides.map((side, idx) => {
          const datedSide =
            (side.memCode ? match.sides.find((candidate) => candidate.memCode === side.memCode) : undefined) ??
            match.sides[idx];
          return datedSide ? { ...side, won: datedSide.won } : side;
        })
      : row.sides;

    return { ...row, scheduledAt, table, sides };
  });
}
