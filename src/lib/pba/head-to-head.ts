import type { RawHeadToHead } from "./types";

export function aggregateH2H(rows: RawHeadToHead[]): RawHeadToHead | null {
  const active = rows.filter((r) => (Number(r.player1_wins) || 0) + (Number(r.player2_wins) || 0) > 0 || (Number(r.total_matches) || 0) > 0);
  if (active.length === 0) return null;
  const sum = (pickField: (r: RawHeadToHead) => number) =>
    active.reduce((acc, r) => acc + (Number(pickField(r)) || 0), 0);
  const max = (pickField: (r: RawHeadToHead) => number) =>
    active.reduce((acc, r) => Math.max(acc, Number(pickField(r)) || 0), 0);
  const weighted = (valField: (r: RawHeadToHead) => number, weightField: (r: RawHeadToHead) => number) => {
    let wSum = 0;
    let total = 0;
    for (const r of active) {
      const w = Number(weightField(r)) || 0;
      total += (Number(valField(r)) || 0) * w;
      wSum += w;
    }
    return wSum > 0 ? total / wSum : 0;
  };
  const inn1 = sum((r) => r.player1_inn);
  const inn2 = sum((r) => r.player2_inn);
  const score1 = sum((r) => r.player1_total_score);
  const score2 = sum((r) => r.player2_total_score);
  const p1Wins = sum((r) => r.player1_wins);
  const p2Wins = sum((r) => r.player2_wins);
  const p1SetWins = sum((r) => r.player1_set_wins);
  const p2SetWins = sum((r) => r.player2_set_wins);
  const two1 = sum((r) => r.player1_2point);
  const two2 = sum((r) => r.player2_2point);
  const base = active[0];
  return {
    ...base,
    total_matches: p1Wins + p2Wins > 0 ? p1Wins + p2Wins : sum((r) => r.total_matches),
    player1_wins: p1Wins,
    player2_wins: p2Wins,
    player1_set_wins: p1SetWins,
    player2_set_wins: p2SetWins,
    player1_inn: inn1,
    player2_inn: inn2,
    player1_total_score: score1,
    player2_total_score: score2,
    player1_average: inn1 > 0 ? score1 / inn1 : weighted((r) => r.player1_average, (r) => r.player1_inn || 1),
    player2_average: inn2 > 0 ? score2 / inn2 : weighted((r) => r.player2_average, (r) => r.player2_inn || 1),
    player1_hr: max((r) => r.player1_hr),
    player2_hr: max((r) => r.player2_hr),
    player1_1point: sum((r) => r.player1_1point),
    player2_1point: sum((r) => r.player2_1point),
    player1_2point: two1,
    player2_2point: two2,
    player1_2point_rate: score1 > 0 ? ((two1 * 2) / score1) * 100 : weighted((r) => r.player1_2point_rate, (r) => r.player1_inn || 1),
    player2_2point_rate: score2 > 0 ? ((two2 * 2) / score2) * 100 : weighted((r) => r.player2_2point_rate, (r) => r.player2_inn || 1),
    player1_long_cnt: sum((r) => r.player1_long_cnt),
    player2_long_cnt: sum((r) => r.player2_long_cnt),
    player1_long_rate: weighted((r) => r.player1_long_rate, (r) => r.player1_inn || 1),
    player2_long_rate: weighted((r) => r.player2_long_rate, (r) => r.player2_inn || 1),
    player1_closing_rate: weighted((r) => r.player1_closing_rate, (r) => r.player1_inn || 1),
    player2_closing_rate: weighted((r) => r.player2_closing_rate, (r) => r.player2_inn || 1),
    player1_success_rate: weighted((r) => r.player1_success_rate, (r) => r.player1_inn || 1),
    player2_success_rate: weighted((r) => r.player2_success_rate, (r) => r.player2_inn || 1),
    player1_first_shot_rate: weighted((r) => r.player1_first_shot_rate, (r) => r.player1_inn || 1),
    player2_first_shot_rate: weighted((r) => r.player2_first_shot_rate, (r) => r.player2_inn || 1),
  };
}
