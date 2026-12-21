import type { UmbLiveTable } from "./types";
import { isRecord, toInt } from "./json-parse.ts";

export interface CuescoRedisPlayer {
  id: string | null;
  score: number;
  currentRun: number;
  innings: number;
  highRun: number;
  highRun2: number;
  timeoutsUsed: number;
  extScore: number;
}

export interface CuescoRedisSnapshot {
  status: "playing" | "paused" | "unknown";
  currentPlayerId: string | null;
  lastPlayerId: string | null;
  firstAttackId: string | null;
  inning: number;
  extensionMode: boolean;
  timestampMs: number | null;
  players: [CuescoRedisPlayer, CuescoRedisPlayer];
}

function cleanId(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!s || s === "undefined" || s === "null" || s === "0") return null;
  return s;
}

function parseRedisPlayer(raw: unknown): CuescoRedisPlayer {
  const p = isRecord(raw) ? raw : {};
  return {
    id: cleanId(p.id),
    score: toInt(p.score),
    currentRun: toInt(p.current_score),
    innings: toInt(p.innings),
    highRun: toInt(p.hr),
    highRun2: toInt(p.hr2),
    timeoutsUsed: toInt(p.used_timeouts),
    extScore: toInt(p.score_ext),
  };
}

function normalizeRedisStatus(raw: unknown): "playing" | "paused" | "unknown" {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (s === "playing" || s === "play" || s === "live") return "playing";
  if (s === "paused" || s === "pause" || s === "break" || s === "stop") return "paused";
  return "unknown";
}

/**
 * Parses `POST http://score.cuesco.net/board/getRedisLastData` JSON payload.
 */
export function parseCuescoRedisSnapshot(payload: unknown): CuescoRedisSnapshot | null {
  if (!isRecord(payload) || !isRecord(payload.game)) return null;
  const game = payload.game;
  const system = isRecord(payload.system) ? payload.system : {};

  const p1 = parseRedisPlayer(game.player1);
  const p2 = parseRedisPlayer(game.player2);
  if (!p1.id && !p2.id) return null;

  const sysInning = toInt(system.inning);
  const inning = Math.max(sysInning, p1.innings, p2.innings);
  const tsRaw = system.timeSmi;
  const ts = typeof tsRaw === "string" || typeof tsRaw === "number" ? Number(tsRaw) : NaN;

  return {
    status: normalizeRedisStatus(game.status),
    currentPlayerId: cleanId(game.current_player),
    lastPlayerId: cleanId(game.last_player),
    firstAttackId: cleanId(game.first_attack),
    inning,
    extensionMode: String(system.extensionMode ?? "").toLowerCase() === "true",
    timestampMs: Number.isFinite(ts) && ts > 0 ? ts : null,
    players: [p1, p2],
  };
}

/**
 * Enriches a parsed Cuesco webtable row with real-time Redis state
 * (active turn, live run, timeouts used, paused/playing status, last event timestamp).
 */
export function mergeCuescoTableWithRedis(
  table: UmbLiveTable,
  redis: CuescoRedisSnapshot | null,
): UmbLiveTable {
  if (!redis || table.players.length < 2) return table;

  const [t0, t1] = table.players;
  let [r0, r1] = redis.players;

  // Guard against a cached liveScore gameId pointing to a previous match on the same table:
  // Require an overlap to establish orientation, then reject any conflicting opponent.
  const tableIds = [t0.id, t1.id].filter((id): id is string => id !== null);
  const redisIds = [r0.id, r1.id].filter((id): id is string => id !== null);
  if (tableIds.length > 0 && redisIds.length > 0) {
    if (!tableIds.some((id) => redisIds.includes(id))) {
      return table;
    }
  }

  const swapped =
    (t0.id !== null && r1.id !== null && t0.id === r1.id) ||
    (t1.id !== null && r0.id !== null && t1.id === r0.id);
  if (swapped) {
    [r0, r1] = [r1, r0];
  }

  if ((t0.id && r0.id && t0.id !== r0.id) || (t1.id && r1.id && t1.id !== r1.id)) {
    return table;
  }

  const mergeSide = (
    side: UmbLiveTable["players"][number],
    r: CuescoRedisPlayer,
  ): UmbLiveTable["players"][number] => {
    const id = r.id ?? side.id;
    const score = r.score;
    const average = r.innings > 0 ? Number((score / r.innings).toFixed(3)) : side.average;
    const highRun = Math.max(r.highRun, side.highRun);
    const highRun2 = Math.max(r.highRun2, side.highRun2 ?? 0);
    const extScore = Math.max(r.extScore, side.extScore ?? 0);
    const brokeFirst = Boolean(
      (redis.firstAttackId && id === redis.firstAttackId) || side.brokeFirst,
    );
    const isCurrent = Boolean(redis.currentPlayerId && id === redis.currentPlayerId);

    return {
      id,
      playerNo: side.playerNo ?? null,
      name: side.name,
      ...(side.nationality ? { nationality: side.nationality } : {}),
      photoUrl: side.photoUrl ?? null,
      score,
      currentRun: r.currentRun,
      average,
      highRun,
      ...(highRun2 > 0 ? { highRun2 } : {}),
      ...(extScore > 0 ? { extScore } : {}),
      ...(brokeFirst ? { brokeFirst: true } : {}),
      timeoutsUsed: r.timeoutsUsed,
      isCurrent,
    };
  };

  return {
    ...table,
    source: "cuesco",
    innings: Math.max(redis.inning, table.innings),
    status: redis.status !== "unknown" ? redis.status : table.status,
    currentPlayerId: redis.currentPlayerId,
    ...(redis.extensionMode ? { extensionMode: true } : {}),
    lastEventAtMs: redis.timestampMs,
    players: [mergeSide(t0, r0), mergeSide(t1, r1)],
  };
}
