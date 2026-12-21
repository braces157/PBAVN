import type { UmbInningTurn, UmbMatchPlayer } from "@/lib/umb/types";
import {
  compareStat,
  playerComparison,
  setProgress,
} from "@/components/domain/umb/umb-match-presentation";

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
  const first = setProgress(innings, 0);
  const second = setProgress(innings, 1);
  const rows = playerComparison(
    { ...p1, innings: p1.innings || first.turns, highRun1: p1.highRun1 || first.highRun },
    { ...p2, innings: p2.innings || second.turns, highRun1: p2.highRun1 || second.highRun },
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
