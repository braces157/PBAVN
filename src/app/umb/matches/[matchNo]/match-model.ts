import type { UmbInningTurn, UmbMatchPlayer } from "@/lib/umb/types";
import { playerComparison, compareStat } from "@/components/domain/umb/umb-match-presentation";

function summarizeInnings(innings: UmbInningTurn[], playerIdx: number) {
  let turns = 0;
  let scoring = 0;
  let fivePlus = 0;
  let best = 0;
  for (const row of innings) {
    const slot = row.players[playerIdx];
    if (!slot) continue;
    turns += 1;
    if (slot.addScore > 0) scoring += 1;
    if (slot.addScore >= 5) fivePlus += 1;
    if (slot.addScore > best) best = slot.addScore;
  }
  const pct = turns > 0 ? Math.round((scoring / turns) * 100) : 0;
  return { turns, scoring, fivePlus, best, pct };
}

export function mergeMatchPlayer(
  base: UmbMatchPlayer,
  meta?: UmbMatchPlayer | null,
): UmbMatchPlayer {
  if (!meta) return base;
  return {
    ...base,
    nameEn: base.nameEn || meta.nameEn,
    nameKo: base.nameKo || meta.nameKo,
    nick: base.nick || meta.nick,
    nationality: base.nationality || meta.nationality,
    photoUrl: base.photoUrl ?? meta.photoUrl,
    flagUrl: base.flagUrl ?? meta.flagUrl,
    brokeFirst: base.brokeFirst || meta.brokeFirst,
    extScore: base.extScore || meta.extScore,
  };
}

export function officialComparison(p1: UmbMatchPlayer, p2: UmbMatchPlayer, innings: UmbInningTurn[]) {
  const first = summarizeInnings(innings, 0);
  const second = summarizeInnings(innings, 1);
  const rows = playerComparison(
    { ...p1, innings: p1.innings || first.turns, highRun1: p1.highRun1 || first.best },
    { ...p2, innings: p2.innings || second.turns, highRun1: p2.highRun1 || second.best },
  );
  if (innings.length) {
    const scoring = (s: typeof first) => s.pct + "% (" + s.scoring + "/" + s.turns + ")";
    rows.push(
      compareStat("Scoring Innings", first.pct, second.pct, scoring(first), scoring(second)),
      compareStat("5+ Point Runs", first.fivePlus, second.fivePlus),
    );
  }
  return rows;
}
