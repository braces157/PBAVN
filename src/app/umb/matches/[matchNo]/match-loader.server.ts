import { alignPlayers, findMatchStream, findMatchTable } from "@/components/domain/umb/umb-match-identity";
import { hasFinalResult, overlayPlayer } from "@/components/domain/umb/umb-live-match-model";
import { cache } from "react";
import {
  getUmbLiveFeed,
  getUmbMatchRecord,
  getUmbTournamentMatches,
  getUmbTournaments,
} from "@/lib/umb/service";
import { matchPbaPlayerCode } from "@/lib/umb/player-bridge";
import type { UmbLiveStream, UmbLiveTable, UmbMatch, UmbMatchPlayer } from "@/lib/umb/types";
import {
  describeUmbStage,
  formatUmbPlayerName,
  isLiveTableActive,
  isMatchFinished,
  isMatchLive,
  isTournamentLive,
  soopStreamUrl,
  soopVodUrl,
} from "@/components/domain/umb/umb-format";
import { mergeMatchPlayer } from "./match-model";

export const loadMatchRecord = cache(async (matchNo: number) =>
  getUmbMatchRecord(matchNo, { shortCache: true }),
);

async function resolveMatchMeta(
  matchNo: number,
  gameTitle: string,
  hintGameNo: number | null,
): Promise<{
  gameNo: number | null;
  tournamentTitle: string;
  tournamentLive: boolean;
  venueTimeZone: string | null;
  matchMeta: UmbMatch | null;
}> {
  try {
    let targetGameNo = hintGameNo;
    let venueTimeZone: string | null = null;
    if (targetGameNo === null) {
      const { tournaments } = await getUmbTournaments();
      if (gameTitle) {
        const needle = gameTitle.trim().toLowerCase();
        const hit = tournaments.find(
          (t) =>
            t.titleEn.trim().toLowerCase() === needle ||
            t.titleKo.trim().toLowerCase() === needle,
        );
        if (hit) {
          targetGameNo = hit.gameNo;
          venueTimeZone = hit.venueTimeZone ?? null;
        }
      }
      if (targetGameNo === null) {
        const active = tournaments.find(isTournamentLive);
        if (active) {
          targetGameNo = active.gameNo;
          venueTimeZone = active.venueTimeZone ?? null;
        }
      }
    }
    if (targetGameNo === null) {
      return {
        gameNo: null,
        tournamentTitle: gameTitle,
        tournamentLive: false,
        venueTimeZone: null,
        matchMeta: null,
      };
    }
    const { tournament, matches } = await getUmbTournamentMatches(targetGameNo);
    const matchMeta = matches.find((m) => m.matchNo === matchNo) ?? null;
    return {
      gameNo: targetGameNo,
      tournamentTitle: tournament?.titleEn || gameTitle,
      tournamentLive: tournament ? isTournamentLive(tournament) : false,
      venueTimeZone: tournament?.venueTimeZone ?? venueTimeZone,
      matchMeta,
    };
  } catch {
    return {
      gameNo: hintGameNo,
      tournamentTitle: gameTitle,
      tournamentLive: false,
      venueTimeZone: null,
      matchMeta: null,
    };
  }
}

export async function loadMatchDetail(num: number, hintGameNo: number | null) {
  // An unhinted match URL can also be live. Use the short record cache for both.
  const [recordRes, initialMeta] = await Promise.all([
    loadMatchRecord(num),
    hintGameNo !== null ? resolveMatchMeta(num, "", hintGameNo) : Promise.resolve(null),
  ]);
  const { reachable, record } = recordRes;

  const resolvedMeta =
    initialMeta && (initialMeta.matchMeta || !record?.gameTitle)
      ? initialMeta
      : await resolveMatchMeta(num, record?.gameTitle ?? "", hintGameNo);

  const { gameNo, tournamentTitle, tournamentLive, venueTimeZone, matchMeta } = resolvedMeta;

  const basePlayers: UmbMatchPlayer[] =
    record && record.players.length >= 2
      ? record.players
      : matchMeta && matchMeta.players.length >= 2
        ? matchMeta.players
        : [];

  if (basePlayers.length < 2) return { reachable, detail: null };

  const metadata = alignPlayers(basePlayers, matchMeta?.players ?? []);
  let p1 = mergeMatchPlayer(basePlayers[0], metadata[0]);
  let p2 = mergeMatchPlayer(basePlayers[1], metadata[1]);

  const recordSets = record?.sets ?? [];
  const allInnings = recordSets.flatMap((s) => s.innings);
  const finalResult = hasFinalResult([p1, p2]);

  const matchMetaIsFinished = matchMeta ? isMatchFinished(matchMeta) : false;
  const matchMetaIsLive = matchMeta ? isMatchLive(matchMeta) : false;
  const shouldCheckLive = !finalResult && !matchMetaIsFinished && (matchMetaIsLive || tournamentLive);

  let liveTable: UmbLiveTable | null = null;
  let liveStream: UmbLiveStream | null = null;

  if (shouldCheckLive) {
    const liveFeed = await getUmbLiveFeed({ includeSchedule: false });
    liveTable = findMatchTable(liveFeed.tables, num, matchMeta?.tableNo ?? 0, [p1, p2]);

    liveStream = findMatchStream(
      liveFeed.streams,
      num,
      liveTable?.tableNo ?? matchMeta?.tableNo ?? 0,
      liveTable?.liveId || matchMeta?.liveId || "",
      liveTable?.broadNo || matchMeta?.broadNo || 0,
    );

    // Overlay real-time Cuesco score, innings, average, and high run onto p1 & p2 for SSR.
    if (liveTable && isLiveTableActive(liveTable) && liveTable.players.length >= 2) {
      const [first, second] = alignPlayers([p1, p2], liveTable.players);
      p1 = overlayPlayer(p1, first, liveTable.innings);
      p2 = overlayPlayer(p2, second, liveTable.innings);
    }
  }

  const isFinished = finalResult || matchMetaIsFinished;
  const isLive = !isFinished && (matchMetaIsLive || Boolean(liveTable && isLiveTableActive(liveTable)) ||
    (tournamentLive && allInnings.length > 0));
  const isUpcoming = !isLive && !isFinished;

  const stageBadge = matchMeta ? describeUmbStage(matchMeta.stageType, matchMeta.stageName) : null;
  const vodHref = matchMeta ? soopVodUrl(matchMeta.replayNo) : null;
  const highlightHref = matchMeta ? soopVodUrl(matchMeta.highlightNo) : null;
  const effectiveLiveId = liveStream?.liveId || liveTable?.liveId || matchMeta?.liveId || "";
  const effectiveBroadNo = liveStream?.broadNo || liveTable?.broadNo || matchMeta?.broadNo || 0;
  const watchStreamHref = !isFinished ? soopStreamUrl(effectiveLiveId, effectiveBroadNo) : null;
  const isActiveBroadcast = Boolean(watchStreamHref && effectiveBroadNo > 0);
  const streamViewers = liveStream?.viewers ?? liveTable?.viewers ?? matchMeta?.viewers ?? 0;

  const displayGameTitle = record?.gameTitle || tournamentTitle || "";
  const name1 = formatUmbPlayerName(p1);
  const name2 = formatUmbPlayerName(p2);
  const pbaCode1 = matchPbaPlayerCode({ nameKo: p1.nameKo, nameEn: p1.nameEn });
  const pbaCode2 = matchPbaPlayerCode({ nameKo: p2.nameKo, nameEn: p2.nameEn });

  const p1Won = isFinished && p1.result === "WIN";
  const p2Won = isFinished && p2.result === "WIN";
  const isDraw = isFinished && p1.result === "DRAW" && p2.result === "DRAW";
  const hasShootout = p1.extScore > 0 || p2.extScore > 0;

  const totalInningsLabel = Math.max(p1.innings, p2.innings, allInnings.length);

  return {
    reachable,
    detail: {
      num, gameNo, tournamentLive, venueTimeZone, matchMeta, p1, p2, recordSets, allInnings,
      liveTable, liveStream, isLive, isUpcoming, stageBadge, vodHref, highlightHref,
      effectiveLiveId, effectiveBroadNo, watchStreamHref, isActiveBroadcast, streamViewers,
      displayGameTitle, name1, name2, pbaCode1, pbaCode2, p1Won, p2Won, isDraw, hasShootout,
      totalInningsLabel,
    },
  };
}

export type MatchDetail = NonNullable<Awaited<ReturnType<typeof loadMatchDetail>>["detail"]>;
