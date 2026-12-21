import type { UmbLiveStream, UmbLiveTable, UmbMatchPlayer } from "@/lib/umb/types";
import { isLiveTableActive } from "./umb-format.ts";

export function hasFinalResult(players: Pick<UmbMatchPlayer, "result">[]) {
  const [a, b] = players;
  return Boolean(a && b && (a.result === "WIN" || b.result === "WIN" ||
    (a.result === "DRAW" && b.result === "DRAW")));
}

export function nextMatchSync(
  wasLive: boolean,
  table: UmbLiveTable | null,
  target: number | null,
  finalConfirmed: boolean,
) {
  // A still-mounted client means the previous server refresh has not switched to the scorecard.
  if (finalConfirmed) return "refresh";
  if (!table || !isLiveTableActive(table)) return wasLive ? "check" : "wait";
  return target !== null && table.players.some(p => p.score >= target) ? "check" : "wait";
}

export function inferUmbStageTarget(stageName: string): number | null {
  const upper = (stageName ?? "").trim().toUpperCase();
  if (upper === "PPPQ" || upper === "PPQ" || upper === "PQ" || upper === "PRE-QUAL.") return 30;
  if (
    upper === "QUAL." ||
    upper === "QUAL" ||
    upper === "Q" ||
    upper === "L32" ||
    upper === "FINAL-32" ||
    upper === "R32"
  ) {
    return 40;
  }
  if (
    upper === "FINAL-16" ||
    upper === "R16" ||
    upper === "L16" ||
    upper === "FINAL-8" ||
    upper === "QF" ||
    upper === "FINAL-4" ||
    upper === "SF" ||
    upper === "FINAL-2" ||
    upper === "FINAL"
  ) {
    return 50;
  }
  return null;
}

export function overlayPlayer(
  player: UmbMatchPlayer,
  side: UmbLiveTable["players"][number] | undefined,
  innings: number,
): UmbMatchPlayer {
  if (!side) return player;
  return {
    ...player,
    score: side.score,
    innings: innings > 0 ? innings : player.innings,
    average: side.average ?? player.average,
    highRun1: Math.max(side.highRun, player.highRun1),
    highRun2: Math.max(side.highRun2 ?? 0, player.highRun2),
    extScore: Math.max(side.extScore ?? 0, player.extScore),
    brokeFirst: Boolean(side.brokeFirst || player.brokeFirst),
    photoUrl: player.photoUrl ?? side.photoUrl ?? null,
  };
}

export interface LiveMatchProps {
  matchNo: number;
  gameNo: number | null;
  gameTitle: string;
  stageLabel: string;
  groupName: string;
  tableNo: number;
  kickoffIso: string | null;
  datetime: string;
  venueTimeZone: string | null;
  initialPlayers: [UmbMatchPlayer, UmbMatchPlayer];
  pbaCodes: [string | null, string | null];
  initialTable: UmbLiveTable | null;
  initialStream: UmbLiveStream | null;
  fallbackLiveId: string;
  fallbackBroadNo: number;
  isInitiallyLive: boolean;
}
