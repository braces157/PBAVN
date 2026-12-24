import { formatAvg } from "./umb-format.ts";
import type { UmbInningTurn, UmbMatchPlayer } from "@/lib/umb/types";

export function setProgress(innings: UmbInningTurn[], side: number) {
  const values: number[] = [];
  const runs: number[] = [];
  const cells: Array<{ addScore: number; sumScore: number } | null> = [];
  let score = 0;
  let turns = 0;
  let scoring = 0;
  let fivePlus = 0;
  let highRun = 0;
  for (const inning of innings) {
    const slot = inning.players[side];
    // SOOP can omit the last reply or encode an empty slot as two zeros.
    const valid = Boolean(slot && !(score > 0 && slot.sumScore === 0 && slot.addScore === 0));
    if (valid && slot) {
      turns++;
      if (slot.addScore > 0) scoring++;
      if (slot.addScore >= 5) fivePlus++;
      score = slot.sumScore;
      highRun = Math.max(highRun, slot.addScore);
      cells.push({ addScore: slot.addScore, sumScore: slot.sumScore });
    } else {
      cells.push(null);
    }
    values.push(score);
    runs.push(valid && slot ? slot.addScore : 0);
  }
  const pct = turns > 0 ? Math.round((scoring / turns) * 100) : 0;
  return {
    values,
    runs,
    cells,
    turns,
    scoring,
    fivePlus,
    pct,
    score,
    highRun,
    average: turns ? score / turns : null,
  };
}

export const BALL_DOTS = [
  "bg-white border border-zinc-600/80 shadow-xs dark:border-white/40",
  "bg-yellow-400 border border-yellow-600/70 shadow-xs dark:border-yellow-200/40",
];

export const PLAYER_TONES = [
  "text-zinc-900 dark:text-zinc-100",
  "text-yellow-700 dark:text-yellow-400",
];

export interface StatCompareRow {
  label: string;
  left: string;
  right: string;
  leftVal: number;
  rightVal: number;
  better: "left" | "right" | "none";
}

export function compareStat(
  label: string, leftVal: number, rightVal: number,
  left = String(leftVal), right = String(rightVal), rank = true,
): StatCompareRow {
  const better = !rank || leftVal === rightVal ? "none" : leftVal > rightVal ? "left" : "right";
  return { label, left, right, leftVal, rightVal, better };
}

export function playerComparison(p1: UmbMatchPlayer, p2: UmbMatchPlayer, liveInning?: number) {
  const live = liveInning !== undefined;
  const innings1 = liveInning ?? p1.innings;
  const innings2 = liveInning ?? p2.innings;
  const rows = [
    compareStat(live ? "Points" : "Total Points", p1.score, p2.score),
    compareStat("Innings", innings1, innings2,
      live && !innings1 ? "—" : String(innings1),
      live && !innings2 ? "—" : String(innings2), false),
    compareStat("Average", p1.average ?? 0, p2.average ?? 0, formatAvg(p1.average), formatAvg(p2.average)),
    compareStat("High Run 1", p1.highRun1, p2.highRun1),
  ];
  if (p1.highRun2 > 0 || p2.highRun2 > 0) {
    rows.push(compareStat("High Run 2", p1.highRun2, p2.highRun2,
      p1.highRun2 > 0 ? String(p1.highRun2) : "—",
      p2.highRun2 > 0 ? String(p2.highRun2) : "—"));
  }
  return rows;
}
