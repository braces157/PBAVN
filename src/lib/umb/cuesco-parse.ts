import type {
  UmbLiveFeed,
  UmbLivePollResponse,
  UmbLiveStream,
  UmbLiveTable,
  UmbMatch,
} from "./types";

import { mergeCuescoTableWithRedis, type CuescoRedisSnapshot } from "./cuesco-redis-parse.ts";

export {
  parseCuescoLiveScoreIframes,
  parseCuescoWebtables,
  type CuescoTableRef,
} from "./cuesco-webtables-parse.ts";
export {
  mergeCuescoTableWithRedis,
  parseCuescoRedisSnapshot,
  type CuescoRedisPlayer,
  type CuescoRedisSnapshot,
} from "./cuesco-redis-parse.ts";

const PRE_SESSION_LEAD_MS = 10 * 60 * 1000;
const STALE_REDIS_AGE_MS = 2 * 60 * 60 * 1000;

function normalizeNameTokens(raw: string): string[] {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

function tableNameMatchesSoopPlayer(tableName: string, soopNameEn: string, soopNick: string): boolean {
  const aTokens = normalizeNameTokens(tableName);
  if (aTokens.length === 0) return false;

  const candidates = [soopNameEn, soopNick].filter(Boolean);
  for (const cand of candidates) {
    const bTokens = normalizeNameTokens(cand);
    if (bTokens.length === 0) continue;
    if (aTokens.join(" ") === bTokens.join(" ")) return true;
    // Order-independent full token match (handles "LIM Jung Deok" vs "Jung Deok LIM").
    if (aTokens.length === bTokens.length) {
      const sortedA = [...aTokens].sort().join(" ");
      const sortedB = [...bTokens].sort().join(" ");
      if (sortedA === sortedB) return true;
    }
    // Compacted token match (handles "Jung-Deok" vs "JungDeok").
    if (aTokens.join("") === bTokens.join("")) return true;
  }
  return false;
}

function findMatchingSoopMatch(
  table: UmbLiveTable,
  soopMatches: UmbMatch[],
  nowMs: number,
): { match: UmbMatch; reversed: boolean } | null {
  if (table.players.length < 2 || soopMatches.length === 0) return null;
  const [tp0, tp1] = table.players;
  if (!tp0.name || !tp1.name) return null;

  const candidates: Array<{ match: UmbMatch; reversed: boolean; score: number }> = [];
  for (const m of soopMatches) {
    if (m.players.length < 2) continue;
    const [sp0, sp1] = m.players;
    const direct =
      tableNameMatchesSoopPlayer(tp0.name, sp0.nameEn, sp0.nick) &&
      tableNameMatchesSoopPlayer(tp1.name, sp1.nameEn, sp1.nick);
    const reverse =
      !direct &&
      tableNameMatchesSoopPlayer(tp0.name, sp1.nameEn, sp1.nick) &&
      tableNameMatchesSoopPlayer(tp1.name, sp0.nameEn, sp0.nick);
    if (!direct && !reverse) continue;

    let rank = 0;
    if (m.tableNo === table.tableNo) rank += 100;
    const statusUpper = m.status.toUpperCase();
    if (statusUpper === "PLAYING") rank += 50;
    else if (statusUpper === "READY") rank += 30;
    if (m.kickoffIso) {
      const diffHours = Math.abs(Date.parse(m.kickoffIso) - nowMs) / 3_600_000;
      rank -= Math.min(diffHours, 24);
    }
    candidates.push({ match: m, reversed: reverse, score: rank });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return { match: candidates[0].match, reversed: candidates[0].reversed };
}

function findMatchingStream(
  tableNo: number,
  matchNo: number | null,
  liveId: string,
  broadNo: number,
  streams: UmbLiveStream[],
): UmbLiveStream | null {
  if (streams.length === 0) return null;
  if (broadNo > 0) {
    const byBroad = streams.find((s) => s.broadNo === broadNo);
    if (byBroad) return byBroad;
  }
  if (matchNo && matchNo > 0) {
    const byMatch = streams.find((s) => s.matchNo === matchNo && s.official) ??
      streams.find((s) => s.matchNo === matchNo);
    if (byMatch) return byMatch;
  }
  if (liveId) {
    const lower = liveId.toLowerCase();
    const byLiveId =
      streams.find((s) => s.official && s.liveId.toLowerCase() === lower) ??
      streams.find((s) => s.liveId.toLowerCase() === lower);
    if (byLiveId) return byLiveId;
  }
  if (tableNo > 0) {
    const byTable = streams.find((s) => s.official && s.tableNo === tableNo);
    if (byTable) return byTable;
    const expectedId = `afbilliards${tableNo}`;
    const byChannel = streams.find((s) => s.official && s.liveId.toLowerCase() === expectedId);
    if (byChannel) return byChannel;
  }
  return null;
}

/**
 * Reconciles a Cuesco live table against active-tournament SOOP matches & streams:
 *  - Attaches canonical `kickoffIso` (UTC ISO from SOOP KST), `matchNo`, `gameNo`,
 *    watch stream (`liveId`, `broadNo`, `streamTitle`, `viewers`), and per-player
 *    `playerNo`, `nationality`, and fallback HTTPS `photoUrl`
 *  - Gates pre-loaded / stale unstarted tables to `status: "scheduled"` so
 *    tables never falsely display as LIVE before the session begins.
 */
export function reconcileCuescoTableWithSoop(
  table: UmbLiveTable,
  soopMatches: UmbMatch[],
  nowMs = Date.now(),
  streams: UmbLiveStream[] = [],
): UmbLiveTable {
  const hit = findMatchingSoopMatch(table, soopMatches, nowMs);
  const matched = hit?.match ?? null;
  const kickoffIso = matched?.kickoffIso ?? table.kickoffIso ?? null;
  const matchNo = matched?.matchNo ?? table.matchNo ?? null;
  const gameNo = matched && matched.gameNo > 0 ? matched.gameNo : (table.gameNo ?? null);

  const mappedPlayers =
    matched && matched.players.length >= 2 && table.players.length >= 2
      ? table.players.map((p, idx) => {
          const sp = hit?.reversed ? matched.players[1 - idx] : matched.players[idx];
          return {
            ...p,
            playerNo: sp && sp.playerNo > 0 ? sp.playerNo : (p.playerNo ?? null),
            nationality: p.nationality || sp?.nationality || "",
            photoUrl: p.photoUrl ?? sp?.photoUrl ?? null,
          };
        })
      : table.players;
  // Preserve SOOP's canonical [player0, player1] ordering so repeated cards,
  // lists, and detail views never flip sides as the match leader changes.
  const alignedPlayers =
    hit?.reversed && mappedPlayers.length === 2
      ? [mappedPlayers[1], mappedPlayers[0]]
      : mappedPlayers;

  const totalScore = alignedPlayers.reduce((sum, p) => sum + p.score, 0);
  const isZeroOrOpening = totalScore === 0 && table.innings <= 1;

  const soopStatus = matched?.status.toUpperCase() ?? "";
  const soopIsPlaying = soopStatus === "PLAYING" || soopStatus === "LIVE" || soopStatus === "IN_PLAY";
  const soopIsFinished = soopStatus === "FINISHED" || soopStatus === "END" || soopStatus === "DONE";

  const kickoffMs = kickoffIso ? Date.parse(kickoffIso) : NaN;
  const kickoffMoreThan10mFuture =
    Number.isFinite(kickoffMs) && kickoffMs - nowMs > PRE_SESSION_LEAD_MS;

  const lastEventAtMs = table.lastEventAtMs ?? null;
  const isStaleRedis =
    lastEventAtMs !== null && lastEventAtMs > 0 && nowMs - lastEventAtMs > STALE_REDIS_AGE_MS;

  const matchedStream = findMatchingStream(
    table.tableNo,
    matchNo,
    matched?.liveId || table.liveId || "",
    matched?.broadNo || table.broadNo || 0,
    streams,
  );
  const liveId = matchedStream?.liveId || matched?.liveId || table.liveId || "";
  const broadNo = matchedStream?.broadNo || matched?.broadNo || table.broadNo || 0;
  const streamTitle = matchedStream?.title || matched?.streamTitle || table.streamTitle || "";
  const viewers = matchedStream?.viewers ?? matched?.viewers ?? table.viewers ?? 0;

  const streamMeta = {
    ...(gameNo ? { gameNo } : {}),
    ...(liveId ? { liveId } : {}),
    ...(broadNo > 0 ? { broadNo } : {}),
    ...(streamTitle ? { streamTitle } : {}),
    ...(viewers > 0 ? { viewers } : {}),
    source: table.source ?? ("cuesco" as const),
  };

  const shouldGateScheduled =
    !soopIsPlaying &&
    !soopIsFinished &&
    isZeroOrOpening &&
    (kickoffMoreThan10mFuture || isStaleRedis);

  if (shouldGateScheduled) {
    return {
      ...table,
      ...streamMeta,
      kickoffIso,
      matchNo,
      status: "scheduled",
      currentPlayerId: null,
      players: alignedPlayers.map((p) => ({
        ...p,
        currentRun: 0,
        isCurrent: false,
      })),
    };
  }

  return {
    ...table,
    ...streamMeta,
    kickoffIso,
    matchNo,
    status: table.status === "unknown" && soopIsPlaying ? "playing" : table.status,
    players: alignedPlayers,
  };
}

function extractCuescoIdFromPhoto(photoUrl: string | null | undefined): string | null {
  if (!photoUrl) return null;
  const match = photoUrl.match(/\/players\/(\d+)\//i);
  return match ? match[1] : null;
}

/**
 * Synthesizes live table cards from SOOP `PLAYING` matches whenever Cuesco `webtables`
 * is unreachable, timed out, or missing an active table — optionally enriched with
 * live Cuesco Redis snapshots if `liveScore` iframe refs succeeded independently.
 */
export function buildFallbackLiveTablesFromSoop(
  soopMatches: UmbMatch[],
  streams: UmbLiveStream[] = [],
  existingTables: UmbLiveTable[] = [],
  redisByTable?: ReadonlyMap<number, CuescoRedisSnapshot>,
): UmbLiveTable[] {
  const existingTableNos = new Set(existingTables.map((t) => t.tableNo));
  const existingMatchNos = new Set(
    existingTables.map((t) => t.matchNo).filter((n): n is number => typeof n === "number" && n > 0),
  );

  const byTable = new Map<number, UmbLiveTable>();
  for (const t of existingTables) {
    byTable.set(t.tableNo, t);
  }

  for (const m of soopMatches) {
    const statusUpper = m.status.toUpperCase();
    if (statusUpper !== "PLAYING" && statusUpper !== "LIVE" && statusUpper !== "IN_PLAY") continue;
    if (m.players.length < 2) continue;
    if (m.matchNo > 0 && existingMatchNos.has(m.matchNo)) continue;
    const tableNo = m.tableNo > 0 ? m.tableNo : 0;
    if (tableNo <= 0 || existingTableNos.has(tableNo) || byTable.has(tableNo)) continue;

    const matchedStream = findMatchingStream(tableNo, m.matchNo, m.liveId, m.broadNo, streams);
    const liveId = matchedStream?.liveId || m.liveId || "";
    const broadNo = matchedStream?.broadNo || m.broadNo || 0;
    const streamTitle = matchedStream?.title || m.streamTitle || "";
    const viewers = matchedStream?.viewers ?? m.viewers ?? 0;

    const roundParts = [m.stageName, m.groupName ? `GROUP ${m.groupName}` : ""].filter(Boolean);
    const baseTable: UmbLiveTable = {
      tableNo,
      roundLabel: roundParts.join(" - "),
      kickoff: "",
      kickoffIso: m.kickoffIso,
      innings: Math.max(m.players[0]?.innings ?? 0, m.players[1]?.innings ?? 0),
      status: "playing",
      currentPlayerId: null,
      lastEventAtMs: null,
      matchNo: m.matchNo,
      ...(m.gameNo > 0 ? { gameNo: m.gameNo } : {}),
      ...(liveId ? { liveId } : {}),
      ...(broadNo > 0 ? { broadNo } : {}),
      ...(streamTitle ? { streamTitle } : {}),
      ...(viewers > 0 ? { viewers } : {}),
      source: "soop",
      players: m.players.slice(0, 2).map((p) => ({
        id: extractCuescoIdFromPhoto(p.photoUrl),
        playerNo: p.playerNo > 0 ? p.playerNo : null,
        name: p.nameEn || p.nick || p.nameKo || "TBD",
        nationality: p.nationality,
        photoUrl: p.photoUrl,
        score: p.score,
        currentRun: 0,
        average: p.average,
        highRun: p.highRun1,
        timeoutsUsed: 0,
        isCurrent: false,
      })),
    };

    const redisSnap = redisByTable?.get(tableNo) ?? null;
    byTable.set(tableNo, mergeCuescoTableWithRedis(baseTable, redisSnap));
  }

  return [...byTable.values()].sort((a, b) => a.tableNo - b.tableNo);
}

/**
 * Strips heavy schedule arrays (`todayMatches`, `scheduleMatches`) from a full live feed
 * so 15s polling updates stay compact (~5–8 KB instead of >300 KB).
 */
export function toUmbLivePollResponse(feed: UmbLiveFeed): UmbLivePollResponse {
  return {
    reachable: feed.reachable,
    fetchedAt: feed.fetchedAt,
    activeTournament: feed.activeTournament,
    tables: feed.tables,
    streams: feed.streams,
  };
}
