import type { Ball } from "@/lib/ball";

export const WIDTH = 600;
export const HEIGHT = 160;
export const PAD = { left: 8, right: 12, top: 14, bottom: 10 };

export interface ProgressionSeries {
  name: string;
  values: number[];
  /** Optional points scored per inning (used for `+run` tooltip & high-run markers). */
  runs?: number[];
  /** Optional 1-point shots per inning (derived from `runs - 2 * twoPoints` when omitted). */
  onePoints?: number[];
  /** Optional 2-point bank shots per inning (used for `2P` badge & bank markers). */
  twoPoints?: number[];
  ball: Ball;
}

export interface InningShotDetail {
  prev: number;
  val: number;
  run: number;
  ones: number;
  banks: number;
  shots: Array<1 | 2>;
}

export function getInningShotDetail(line: ProgressionSeries, idx: number): InningShotDetail {
  const val = line.values[idx] ?? line.values.at(-1) ?? 0;
  const prev = idx > 0 ? (line.values[idx - 1] ?? val) : 0;
  const run = line.runs ? (line.runs[idx] ?? 0) : Math.max(0, val - prev);
  const banks = Math.max(0, line.twoPoints?.[idx] ?? 0);
  const ones =
    line.onePoints !== undefined
      ? Math.max(0, line.onePoints[idx] ?? 0)
      : Math.max(0, run - banks * 2);
  const shots: Array<1 | 2> = [
    ...Array.from<1>({ length: ones }).fill(1),
    ...Array.from<2>({ length: banks }).fill(2),
  ];
  return { prev, val, run, ones, banks, shots };
}

export function clampInning(inning: number | null, total: number) {
  return inning === null || total < 1 ? null : Math.max(1, Math.min(inning, total));
}

export function progressionModel(series: ProgressionSeries[], target: number | null, innings: number) {
  const values = series.flatMap((line) => line.values);
  if (!values.length) return null;
  const totalInnings = Math.max(innings, ...series.map((s) => s.values.length));

  const ceiling = Math.max(target ?? 0, ...values, 1);
  const innerWidth = WIDTH - PAD.left - PAD.right;
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;

  const x = (inning: number) => PAD.left + (inning / totalInnings) * innerWidth;
  const y = (score: number) =>
    PAD.top + innerHeight - (Math.min(Math.max(score, 0), ceiling) / ceiling) * innerHeight;

  // Step chart: stay flat until inning `i`, then step vertically to the cumulative score in inning `i`.
  function stepPath(line: number[]) {
    if (line.length === 0) return "";
    let d = `M ${x(0).toFixed(1)} ${y(0).toFixed(1)}`;
    let prevY = y(0);
    for (let index = 0; index < line.length; index += 1) {
      const xi = x(index + 1);
      const yi = y(line[index]);
      d += ` L ${xi.toFixed(1)} ${prevY.toFixed(1)} L ${xi.toFixed(1)} ${yi.toFixed(1)}`;
      prevY = yi;
    }
    return d;
  }

  const ticks = [
    ...new Set(
      totalInnings <= 4
        ? Array.from({ length: totalInnings }, (_, i) => i + 1)
        : [1, Math.round(totalInnings / 3), Math.round((totalInnings * 2) / 3), totalInnings],
    ),
  ]
    .filter((tick) => tick >= 1 && tick <= totalInnings)
    .sort((a, b) => a - b);

  const summary = series.map((line) => `${line.name} ${line.values.at(-1) ?? 0}`).join(", ");
  const hasBankShots = series.some((s) => s.twoPoints?.some((n) => n > 0));
  const midTick = Math.round(ceiling / 2);
  const showDistinctTarget = target !== null && target > 0 && target !== ceiling;
  const targetTopPct = target !== null ? (y(target) / HEIGHT) * 100 : 0;
  const highlightBandWidth = Math.max(14, Math.min(36, innerWidth / Math.max(totalInnings, 1)));
  return {
    series, target, totalInnings, ceiling, innerWidth, innerHeight, x, y, stepPath, ticks,
    summary, hasBankShots, midTick, showDistinctTarget, targetTopPct, highlightBandWidth,
  };
}

export type ProgressionModel = NonNullable<ReturnType<typeof progressionModel>>;
