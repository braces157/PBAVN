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
  /** Published as `YYYY-MM-DD HH:MM` or `YY-MM-DD HH:MM`, in the association's local time. */
  scheduledAt: string | null;
  round: string;
  bracketSize: number;
  /** True when the upstream row published `points/innings` rather than set count. */
  isPointsFormat?: boolean;
  /** True when the match came from the live-tables feed (`live_info.asp`). */
  live?: boolean;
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

/** Map an upstream round heading (`Round 128`, `Quarter-final`, `Q`, `128강`) to its bracket depth and canonical name. */
export function parseRoundBracketSize(raw: string | null | undefined): { bracketSize: number; round: string } | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  const upper = s.toUpperCase();
  if (upper === "Q" || upper === "QUALIFYING") return { bracketSize: 256, round: "Qualifying" };
  if (upper === "PQ" || upper === "PRELIM QUALIFYING") return { bracketSize: 256, round: "Prelim Qualifying" };
  if (upper === "PPQ" || upper === "PRE-QUALIFYING") return { bracketSize: 256, round: "Pre-Qualifying" };
  if (/^(?:결승|final)$/i.test(s)) return { bracketSize: 2, round: "Final" };
  if (/^(?:준결승|4강|semi[- ]?final|sf)$/i.test(s)) return { bracketSize: 4, round: "Semi-final" };
  if (/^(?:8강|quarter[- ]?final|qf)$/i.test(s)) return { bracketSize: 8, round: "Quarter-final" };
  const m = /^(?:round\s*(?:of\s*)?(\d+)|(\d+)\s*강|r\s*(\d+))$/i.exec(s);
  if (m) {
    const n = Number(m[1] ?? m[2] ?? m[3]);
    if (Number.isFinite(n) && n >= 2) {
      return { bracketSize: n, round: bracketRound(n) };
    }
  }
  return null;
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

/**
 * Parse scheduled upcoming tournament matches from
 * `/mob/contest_new/code_behind/contest_schedule.asp`.
 *
 * Unlike `contest_result_sur.asp`, this endpoint publishes drawn matches before
 * they start — complete with full `YYYY-MM-DD | HH:MM` timestamps, full English
 * player names, and official match numbers (`No 1..64`) — without a `PSTCode`.
 * In LPBA draws, `comPlayerInfo` sits inside HTML comments, so `MemCode`s are
 * harvested before comments are stripped.
 */
export function parseScheduledBracketRows(html: string | null): BracketMatch[] {
  if (!html) return [];

  const matches: BracketMatch[] = [];
  let activeRound: { bracketSize: number; round: string } | null = null;

  for (const rawBlock of html.split(/<div class="set_box">/i).slice(1)) {
    // Harvest MemCodes before stripping comments (LPBA wraps comPlayerInfo in <!-- -->).
    const h2hCall = rawBlock.match(
      /comGameResultSet\(\s*'[^']*'\s*,\s*'[^']*'\s*,\s*'[^']*'\s*,\s*'([^']*)'\s*,\s*'([^']*)'/i,
    );
    const playerCalls = [
      ...rawBlock.matchAll(/comPlayerInfo\(\s*'[^']*'\s*,\s*'[^']*'\s*,\s*'([^']*)'\s*,\s*'([^']*)'/gi),
    ].map((m) => m[1]?.trim() || null);

    const block = rawBlock
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<img\b[^>]*>/gi, " ");

    const roundHeading = block.match(/<div class="tit_round"[^>]*>[\s\S]*?<strong[^>]*>([\s\S]*?)<\/strong>/i)?.[1];
    if (roundHeading) {
      const parsed = parseRoundBracketSize(text(roundHeading));
      if (parsed) activeRound = parsed;
    }
    if (!activeRound) continue;

    // Nested `<span class="number0 t18">41</span>` sits inside `<span class="no_order ...">`.
    const noBlock = block.match(/class="no_order[^"]*"[^>]*>([\s\S]*?)<\/span>(?:\s*<\/span>)?/i)?.[1] ?? "";
    const matchNo = text(noBlock).replace(/^No\s*/i, "").trim();

    const dDayRaw = text(block.match(/<div class="d_day"[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? "");
    const dtMatch = /(\d{4}-\d{2}-\d{2})\s*\|\s*(\d{1,2}):(\d{2})/.exec(dDayRaw);
    const dateOnlyMatch = !dtMatch ? /(\d{4}-\d{2}-\d{2})/.exec(dDayRaw) : null;
    const scheduledAt = dtMatch
      ? `${dtMatch[1]} ${dtMatch[2].padStart(2, "0")}:${dtMatch[3]}`
      : dateOnlyMatch
        ? dateOnlyMatch[1]
        : null;

    const listHtml = block.match(/<ul class="win_lost_block01[^"]*"[^>]*>([\s\S]*?)<\/ul>/i)?.[1] ?? block;
    const sides: BracketSide[] = [];
    for (const item of listHtml.split(/<li\b/i).slice(1)) {
      if (!/class="t_name"/i.test(item)) continue;
      const name = span(item, "t_name");
      if (!name || /^player$/i.test(name)) continue;
      // Note: `t_set` in `contest_schedule.asp` is the race format (e.g. 4), not sets won.
      sides.push({
        name,
        memCode: null,
        sets: null,
        average: null,
        highRun: null,
        won: false,
      });
    }

    if (sides.length < 2) continue;

    const memCodes: (string | null)[] = h2hCall
      ? [h2hCall[1]?.trim() || null, h2hCall[2]?.trim() || null]
      : playerCalls;
    for (let idx = 0; idx < 2; idx += 1) {
      if (sides[idx] && memCodes[idx]) sides[idx].memCode = memCodes[idx];
    }

    matches.push({
      pstCode: "",
      matchNo: matchNo || "—",
      table: null,
      scheduledAt,
      round: activeRound.round,
      bracketSize: activeRound.bracketSize,
      sides: sides.slice(0, 2),
    });
  }

  return matches;
}

function bracketPairKey(match: BracketMatch): string {
  const [a, b] = match.sides;
  const keys =
    a?.memCode && b?.memCode
      ? [a.memCode.trim().toUpperCase(), b.memCode.trim().toUpperCase()]
      : [(a?.name ?? "").trim().toLowerCase(), (b?.name ?? "").trim().toLowerCase()];
  return `${match.bracketSize}:${keys.sort().join("::")}`;
}

function bracketMatchNoKey(match: BracketMatch): string | null {
  const digits = match.matchNo.replace(/[^0-9]/g, "");
  return digits ? `${match.bracketSize}:#${Number(digits)}` : null;
}

/**
 * Combine finished (`contest_result_sur.asp`), live (`live_info.asp`), and
 * scheduled (`contest_schedule.asp`) bracket rows with precedence
 * finished > live > scheduled, deduplicated by `(bracketSize, matchNo)` and player pair.
 */
export function mergeEventBracketMatches(
  finished: BracketMatch[],
  live: BracketMatch[],
  scheduled: BracketMatch[],
): BracketMatch[] {
  const out: BracketMatch[] = [];
  const seenPst = new Set<string>();
  const seenNo = new Set<string>();
  const seenPair = new Set<string>();

  const accept = (match: BracketMatch) => {
    if (match.pstCode && seenPst.has(match.pstCode)) return;
    const noKey = bracketMatchNoKey(match);
    if (noKey && seenNo.has(noKey)) return;
    const pairKey = bracketPairKey(match);
    if (seenPair.has(pairKey)) return;

    if (match.pstCode) seenPst.add(match.pstCode);
    if (noKey) seenNo.add(noKey);
    seenPair.add(pairKey);
    out.push(match);
  };

  for (const m of finished) accept(m);
  for (const m of live) accept(m);
  for (const m of scheduled) accept(m);

  return out.sort((a, b) => {
    if (a.bracketSize !== b.bracketSize) return a.bracketSize - b.bracketSize;
    return a.matchNo.localeCompare(b.matchNo, "en", { numeric: true });
  });
}
