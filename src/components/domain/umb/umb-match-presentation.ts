import type { UmbInningTurn } from "@/lib/umb/types";

export function setProgress(innings: UmbInningTurn[], side: number) {
  const values: number[] = [];
  const runs: number[] = [];
  let score = 0;
  let turns = 0;
  let highRun = 0;
  for (const inning of innings) {
    const slot = inning.players[side];
    // SOOP can omit the last reply or encode an empty slot as two zeros.
    if (slot && !(score > 0 && slot.sumScore === 0 && slot.addScore === 0)) {
      turns++;
      score = slot.sumScore;
      highRun = Math.max(highRun, slot.addScore);
    }
    values.push(score);
    runs.push(slot?.addScore ?? 0);
  }
  return { values, runs, score, highRun, average: turns ? score / turns : null };
}
