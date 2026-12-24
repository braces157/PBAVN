/**
 * Match model: what the scoring terminal published, turned into the numbers a
 * billiards follower actually reads.
 *
 * The upstream record is one row per inning with both players' 1-point and
 * 2-point conversions and their running score. Everything on a match page that
 * is not published directly (per-inning average, scoring streaks, how a set was
 * closed out) is derived here, once, in pure functions, so the components only
 * render.
 */

import type { Ball } from "./ball.ts";
import type { InningRow, MatchSet, MatchTotalRow, SetInnings } from "./pba/scoreboard-parse";

export interface Turn {
  inning: number;
  /** Points scored on this turn, from conversions. */
  scored: number;
  onePoint: number;
  twoPoint: number;
  /** Running score after the turn, as published. */
  total: number;
  empty: boolean;
}

export interface SetSide {
  index: number;
  name: string;
  points: number;
  innings: number;
  /** Published average for the set, three decimals. */
  average: number | null;
  highRun: number | null;
  won: boolean;
  broke: boolean;
  ball?: Ball;
  turns: Turn[];
  ones: number;
  twos: number;
  emptyTurns: number;
  scoringTurns: number;
  /** Most consecutive turns with at least one point. */
  bestStreak: number;
  /** Points still needed to reach the race target. */
  shortBy: number | null;
}

export interface AnalysedSet {
  setNo: number;
  gameType: string | null;
  /** Race target parsed from the game type, e.g. GP15 → 15. */
  target: number | null;
  playedOn: string | null;
  /** Innings actually published for the set. */
  innings: number;
  sides: SetSide[];
  winner: number | null;
  /** False when the innings fragment was unavailable, so the table is omitted. */
  hasTurns: boolean;
}

export interface MatchSummary {
  playedOn: string | null;
  /** Regulation sets won by each side, in side order. */
  setsWon: number[];
  /** Side index published for the GP99 decider, independent of regulation. */
  shootoutWinner: number | null;
  totalInnings: number[];
  totalPoints: number[];
  average: Array<number | null>;
  /** How many sets have a published turn record. */
  coveredSets: number;
}

/**
 * Race target from the published format code.
 *
 * Only formats in the range the sport actually uses are treated as a target.
 * A deciding set is sometimes published as `GP99`, which is a format flag, not
 * a race to ninety-nine, so anything outside the range reports no target rather
 * than inventing one.
 */
function target(gameType: string | null): number | null {
  if (!gameType) return null;
  const match = gameType.match(/^GP(\d+)$/i);
  if (!match) return null;
  const parsed = Number(match[1]);
  return parsed >= 5 && parsed <= 40 ? parsed : null;
}

/**
 * True when the scorecard is a single-game points-format match (점수제 경기),
 * e.g. LPBA Q/R128/R64 (`GP25`: 25 pts / 50 min) or Dream Tour early rounds (`GP30`/`GP35`),
 * rather than a multi-set match (`GP15`, `GP11`, `GP9`).
 */
export function isSingleGamePointsMatch(analysed: AnalysedSet[]): boolean {
  if (analysed.length !== 1) return false;
  const race = analysed[0]?.target;
  return race !== null && race >= 20;
}

function bestScoringStreak(turns: Turn[]): number {
  let best = 0;
  let current = 0;
  for (const turn of turns) {
    if (turn.empty) {
      current = 0;
      continue;
    }
    current += 1;
    if (current > best) best = current;
  }
  return best;
}

function toTurns(sideIndex: number, rows: InningRow[]): Turn[] {
  return rows.map((row) => {
    const cell = row.sides[sideIndex];
    const onePoint = cell?.onePoint ?? 0;
    const twoPoint = cell?.twoPoint ?? 0;
    const scored = onePoint + twoPoint * 2;
    return {
      inning: row.inning,
      onePoint,
      twoPoint,
      scored,
      total: cell?.total ?? 0,
      empty: scored === 0,
    };
  });
}

export function analyseSet(set: MatchSet, innings: SetInnings | null): AnalysedSet {
  const raceTo = target(set.gameType);
  const rows = innings?.rows ?? [];
  const hasTurns = rows.length > 0;

  const sides: SetSide[] = set.players.map((player, index) => {
    const turns = hasTurns ? toTurns(index, rows) : [];
    // Names come from two fragments; prefer the match page, fall back to the
    // innings header when the set page omits a name.
    const name = player.name || innings?.players[index] || "";
    const won = player.won || (raceTo !== null && player.points >= raceTo);
    return {
      index,
      name,
      points: player.points,
      innings: player.innings || turns.length,
      average: player.average,
      highRun: player.highRun,
      won,
      broke: player.broke || innings?.breaker === index,
      ...(player.ball ? { ball: player.ball } : {}),
      turns,
      ones: turns.reduce((sum, turn) => sum + turn.onePoint, 0),
      twos: turns.reduce((sum, turn) => sum + turn.twoPoint, 0),
      emptyTurns: turns.filter((turn) => turn.empty).length,
      scoringTurns: turns.filter((turn) => !turn.empty).length,
      bestStreak: bestScoringStreak(turns),
      shortBy: raceTo === null ? null : Math.max(0, raceTo - player.points),
    };
  });

  const winners = sides.filter((side) => side.won);
  return {
    setNo: set.setNo,
    gameType: set.gameType,
    target: raceTo,
    playedOn: set.playedOn,
    innings: rows.length,
    sides,
    winner: winners.length === 1 ? winners[0].index : null,
    hasTurns,
  };
}

export function isShootout(set: AnalysedSet): boolean {
  return set.gameType?.toUpperCase() === "GP99";
}

/** Raw wins in the terminal list, including any GP99 decider. */
export function setsWon(sets: MatchSet[]): number[] {
  const sideCount = sets.reduce((widest, set) => Math.max(widest, set.players.length), 0);
  if (sideCount === 0) return [];
  const totals = Array.from({ length: sideCount }, () => 0);
  for (const set of sets) {
    set.players.forEach((player, index) => {
      if (player.won) totals[index] += 1;
    });
  }
  return totals;
}

/**
 * Match totals, aggregated from the analysed sets.
 *
 * `sides` is the column count, which the match page fixes at two for singles;
 * doubles matches publish four and are aggregated the same way.
 */
export function summariseMatch(analysed: AnalysedSet[]): MatchSummary {
  const sideCount = analysed.reduce((widest, set) => Math.max(widest, set.sides.length), 0);
  const range = Array.from({ length: sideCount }, (_, index) => index);
  const playedOn = analysed.find((set) => set.playedOn)?.playedOn ?? null;

  const regulation = analysed.filter(set => !isShootout(set));
  const totalPoints = range.map((index) =>
    regulation.reduce((sum, set) => sum + (set.sides[index]?.points ?? 0), 0),
  );
  const totalInnings = range.map((index) =>
    regulation.reduce((sum, set) => sum + (set.sides[index]?.innings ?? 0), 0),
  );

  const average = range.map((index) => {
    const innings = totalInnings[index];
    return innings > 0 ? totalPoints[index] / innings : null;
  });

  return {
    playedOn,
    shootoutWinner: analysed.findLast(isShootout)?.winner ?? null,
    setsWon: range.map((index) =>
      regulation.reduce((sum, set) => sum + (set.sides[index]?.won ? 1 : 0), 0),
    ),
    totalInnings,
    totalPoints,
    average,
    coveredSets: analysed.filter((set) => set.hasTurns).length,
  };
}

export function matchWinnerSide(summary: MatchSummary): number | null {
  if (summary.shootoutWinner !== null) return summary.shootoutWinner;
  if (summary.setsWon.length < 2) return null;
  const maxWon = Math.max(...summary.setsWon);
  if (maxWon <= 0) return null;
  const leaders = summary.setsWon
    .map((won, index) => (won === maxWon ? index : -1))
    .filter((index) => index >= 0);
  return leaders.length === 1 ? leaders[0] : null;
}

export function matchScoreLabel(
  analysed: AnalysedSet[],
  summary: MatchSummary = summariseMatch(analysed),
): string {
  if (isSingleGamePointsMatch(analysed)) {
    return `${summary.totalPoints.join("–")} pts`;
  }
  const base = summary.setsWon.join("–");
  if (summary.shootoutWinner === null) return base;
  const winnerName = analysed[0]?.sides[summary.shootoutWinner]?.name?.trim();
  return winnerName ? `${base} SO, ${winnerName}` : `${base} SO`;
}

/**
 * Cumulative score after each inning, for a progression chart. Sides are padded
 * to the longer one with their final score so both lines span the full width.
 */
export function progression(analysed: AnalysedSet): { innings: number; series: number[][] } {
  const innings = analysed.innings;
  if (innings === 0) return { innings: 0, series: [] };
  const series = analysed.sides.map((side) => {
    const line = side.turns.map((turn) => turn.total);
    const last = line.at(-1) ?? 0;
    while (line.length < innings) line.push(last);
    return line;
  });
  return { innings, series };
}

/**
 * Infer who broke first (`0` or `1`) in the latest set of a PBA match.
 *
 * Uses the explicit `broke` (`선공`) flag when present; otherwise uses any set
 * in the match where one player has more innings (which can only happen for the
 * breaker) and projects PBA's alternating-break rule to the latest set.
 */
export function inferLatestSetBreaker(sets: AnalysedSet[]): 0 | 1 | null {
  if (sets.length === 0) return null;
  const latest = sets[sets.length - 1];
  if (latest.sides.length !== 2) return null;

  for (let i = sets.length - 1; i >= 0; i -= 1) {
    const s = sets[i];
    if (s.sides.length !== 2) continue;
    const [a, b] = s.sides;
    let setBreaker: 0 | 1 | null = null;
    if (a.broke && !b.broke) setBreaker = 0;
    else if (b.broke && !a.broke) setBreaker = 1;
    else if (a.innings > b.innings) setBreaker = 0;
    else if (b.innings > a.innings) setBreaker = 1;

    if (setBreaker !== null) {
      const parity = Math.abs(latest.setNo - s.setNo) % 2;
      return parity === 0 ? setBreaker : ((1 - setBreaker) as 0 | 1);
    }
  }
  return null;
}

/**
 * Determine which player (`0` or `1`) is currently in their inning at the table
 * from per-side inning counts and who broke first (`선공`).
 *
 * In 3-cushion billiards the scoring terminal increments a player's inning count
 * as soon as they step to the table:
 *   - If one player has more innings (`i0 > i1`), that player is currently shooting.
 *   - If innings are equal (`i0 === i1 > 0`), the non-breaker is currently shooting.
 *   - If both are at `0` innings, the breaker is about to break.
 * Returns `null` when the set is already won or turn order cannot be determined.
 */
export function inferActiveLiveSide(
  sides: Array<{ innings?: number | null; broke?: boolean; won?: boolean }>,
  breakerOverride?: number | null,
): 0 | 1 | null {
  if (sides.length !== 2) return null;
  const [s0, s1] = sides;
  if (s0.won || s1.won) return null;
  const i0 = s0.innings;
  const i1 = s1.innings;
  if (i0 == null || i1 == null) return null;

  const breaker: 0 | 1 | null =
    breakerOverride === 0 || breakerOverride === 1
      ? breakerOverride
      : s0.broke && !s1.broke
        ? 0
        : s1.broke && !s0.broke
          ? 1
          : null;

  if (i0 > i1) return 0;
  if (i1 > i0) return 1;
  if (i0 === 0) return breaker;
  if (breaker === 0) return 1;
  if (breaker === 1) return 0;
  return null;
}

/** A missing win marker alone does not establish a loss. */
export function playerResult(
  match: { live?: boolean; sides: { memCode: string | null; won: boolean }[] },
  memCode: string,
): "win" | "loss" | null {
  if (match.live) return null;
  const player = match.sides.find(side => side.memCode === memCode);
  const winners = match.sides.filter(side => side.won);
  if (!player || winners.length !== 1) return null;
  return player.won ? "win" : "loss";
}

export function isShootoutMatch(
  match: {
    isPointsFormat?: boolean;
    live?: boolean;
    sides: { memCode: string | null; sets: number | null; won: boolean }[];
  },
  memCode: string,
): boolean {
  if (match.isPointsFormat || playerResult(match, memCode) === null || match.sides.length !== 2) {
    return false;
  }
  return match.sides.every((side) => side.sets === 2);
}

const TOTAL_LABELS: Record<string, string> = {
  승패: "Result",
  SET: "Sets",
  AVG: "Average",
  HR: "High run",
  이닝: "Innings",
  득점: "Points",
  "1P": "1-point",
  "2P": "2-point",
  공격성공율: "Attack success",
  "TS(%)": "Attack success",
  장타율: "Long-run rate",
  "MP(%)": "Long-run rate",
  뱅크샷율: "Bank-shot rate",
  "BSP(%)": "Bank-shot rate",
};

/** The totals table reads as Korean labels; the page shows English ones. */
export function totalLabel(label: string): string {
  return TOTAL_LABELS[label] ?? label;
}

/** Only the rows a reader can act on, in a stable reading order. */
const TOTAL_ORDER = [
  "Sets",
  "Result",
  "Average",
  "High run",
  "Innings",
  "Points",
  "1-point",
  "2-point",
  "Attack success",
  "Long-run rate",
  "Bank-shot rate",
];

export interface ComparisonRow {
  label: string;
  left: string;
  right: string;
  /** Higher is better for every published row except innings. */
  better: "left" | "right" | "none";
}

function numeric(value: string): number | null {
  const cleaned = value.replace(/[^0-9.\-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Turn the published totals into a comparison table with a winner per row. */
export function compareTotals(totals: MatchTotalRow[]): ComparisonRow[] {
  const seen = new Set<string>();
  const rows: ComparisonRow[] = [];

  for (const total of totals) {
    const label = totalLabel(total.label);
    if (seen.has(label)) continue;
    seen.add(label);

    if (label === "Result") {
      const result = (value: string) => value === "승" ? "Win" : value === "패" ? "Loss" : value;
      const left = result(total.left);
      const right = result(total.right);
      rows.push({ label, left, right, better: left === "Win" ? "left" : right === "Win" ? "right" : "none" });
      continue;
    }

    const left = numeric(total.left);
    const right = numeric(total.right);
    let better: ComparisonRow["better"] = "none";
    // Innings is the one row where fewer is better, because it took less time
    // to reach the same target.
    if (left !== null && right !== null && left !== right) {
      if (label === "Innings") better = left < right ? "left" : "right";
      else better = left > right ? "left" : "right";
    }
    rows.push({ label, left: total.left, right: total.right, better });
  }

  return rows.sort((a, b) => {
    const ai = TOTAL_ORDER.indexOf(a.label);
    const bi = TOTAL_ORDER.indexOf(b.label);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
}
