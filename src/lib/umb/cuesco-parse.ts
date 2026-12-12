/**
 * Pure parsers for Cuesco live scoring endpoints:
 *  - `http://umb.cuesco.net/competition/liveScore?idx={cscNo}` (table iframe discovery)
 *  - `http://umbeu.cueuny.com/tournament/live/webtables/{cscNo}` (all-tables HTML grid)
 *  - `POST http://score.cuesco.net/board/getRedisLastData` (per-table Redis JSON snapshot)
 *
 * Zero runtime/Node/Next/transport imports.
 */

import type {
  UmbLiveFeed,
  UmbLivePollResponse,
  UmbLiveStream,
  UmbLiveTable,
  UmbMatch,
} from "./types";

export interface CuescoTableRef {
  tableNo: number;
  gameId: string;
  type: string;
  keyName: string;
}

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

type JsonRecord = Record<string, unknown>;

const PRE_SESSION_LEAD_MS = 10 * 60 * 1000;
const STALE_REDIS_AGE_MS = 2 * 60 * 60 * 1000;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toInt(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string") {
    const n = Number.parseInt(value.trim(), 10);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function cleanId(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!s || s === "undefined" || s === "null" || s === "0") return null;
  return s;
}

function decodeHtml(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) ? (cp === 0xa0 ? " " : String.fromCodePoint(cp)) : "";
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) ? (cp === 0xa0 ? " " : String.fromCodePoint(cp)) : "";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html: string): string {
  return decodeHtml(html.replace(/<[^>]+>/g, " "));
}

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

/**
 * Extracts active table scoreboard iframe references from Cuesco `liveScore?idx={cscNo}` HTML.
 */
export function parseCuescoLiveScoreIframes(html: string): CuescoTableRef[] {
  if (!html) return [];
  const byTable = new Map<number, CuescoTableRef>();
  const re = /scoreBoard\?([^"'\s<>]+)/gi;
  let match: RegExpExecArray | null;

  while ((match = re.exec(html)) !== null) {
    const query = match[1].replace(/&amp;/gi, "&");
    const params = new URLSearchParams(query);
    const loginId = params.get("loginid") ?? "";
    const gameId = (params.get("id") ?? "").trim();
    const rawType = (params.get("type") ?? "TOURNAMENT").trim().toUpperCase();

    const tableMatch = loginId.match(/(\d+)$/);
    if (!tableMatch || !/^\d+$/.test(gameId) || !/^[A-Z0-9_]+$/.test(rawType)) continue;

    const tableNo = Number.parseInt(tableMatch[1], 10);
    if (!Number.isFinite(tableNo) || tableNo <= 0) continue;
    if (byTable.has(tableNo)) continue;

    byTable.set(tableNo, {
      tableNo,
      gameId,
      type: rawType,
      keyName: `${rawType}-${gameId}`,
    });
  }

  return [...byTable.values()].sort((a, b) => a.tableNo - b.tableNo);
}

interface ParsedWebtableSide {
  id: string | null;
  name: string;
  photoUrl: string | null;
  average: number | null;
  highRun: number;
}

function normalizeCuescoPhotoUrl(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;

  let candidate = s;
  if (/^http:\/\/eukzintl\.cuesco\.net\/players\//i.test(candidate)) {
    candidate = candidate.replace(
      /^http:\/\/eukzintl\.cuesco\.net/i,
      "https://d10vbuomtgnp40.cloudfront.net",
    );
  } else if (/^http:\/\/live\.kozoom\.com\//i.test(candidate)) {
    candidate = candidate.replace(/^http:\/\//i, "https://");
  }

  if (!/^https:\/\//i.test(candidate)) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" || !parsed.hostname) return null;
    if (/\/fs\.png$/i.test(parsed.pathname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function parseWebtablePlayerBox(boxHtml: string, innings: number, score: number): ParsedWebtableSide {
  const imgMatch = boxHtml.match(/<img\b[^>]*src=["']([^"']+)["']/i);
  const rawImg = imgMatch ? decodeHtml(imgMatch[1]) : "";
  const idMatch = rawImg.match(/\/players\/(\d+)\//i) ?? boxHtml.match(/\/players\/(\d+)\//i);
  const id = idMatch ? idMatch[1] : null;
  const photoUrl = normalizeCuescoPhotoUrl(rawImg);

  const nameMatch = boxHtml.match(/<div[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const name = nameMatch ? stripTags(nameMatch[1]) : "";

  const avgBlockMatch = boxHtml.match(/<div[^>]*class=["'][^"']*\bavg\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const avgText = avgBlockMatch ? stripTags(avgBlockMatch[1]) : "";

  const avgNumMatch = avgText.match(/Avg\.?\s*([0-9]+(?:\.[0-9]+)?)/i);
  const parsedAvg = avgNumMatch ? Number.parseFloat(avgNumMatch[1]) : null;
  const average =
    parsedAvg !== null && Number.isFinite(parsedAvg) && (innings > 0 || score > 0 || parsedAvg > 0)
      ? parsedAvg
      : null;

  const hrMatch = avgText.match(/HR\.?\s*(\d+)/i);
  const highRun = hrMatch ? toInt(hrMatch[1]) : 0;

  return { id, name, photoUrl, average, highRun };
}

/**
 * Parses Cuesco `http://umbeu.cueuny.com/tournament/live/webtables/{cscNo}` HTML
 * into normalized live table cards. Never exposes `http://` player thumbnail URLs.
 */
export function parseCuescoWebtables(html: string): UmbLiveTable[] {
  if (!html) return [];

  const blocks = html.split(/<div\b[^>]*class=["'][^"']*\bpanel_box\b[^"']*["'][^>]*>/i).slice(1);
  const tables: UmbLiveTable[] = [];

  for (const block of blocks) {
    const titMatch = block.match(/<div[^>]*class=["'][^"']*\bscore_tit\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    if (!titMatch) continue;
    const titHtml = titMatch[1];

    const spans = [...titHtml.matchAll(/<span[^>]*class=["'][^"']*\btb_tit\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi)].map(
      (m) => stripTags(m[1]),
    );
    const tableLabel = spans[0] ?? stripTags(titHtml);
    const tableNoMatch = tableLabel.match(/Table\s*(\d+)/i);
    if (!tableNoMatch) continue;
    const tableNo = toInt(tableNoMatch[1]);
    if (tableNo <= 0) continue;

    const roundLabel = spans[1] ?? "";
    const rightMatch = titHtml.match(/<p[^>]*class=["'][^"']*\bright\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
    const kickoff = rightMatch ? stripTags(rightMatch[1]) : "";

    const vsMatch = block.match(
      /<div[^>]*class=["'][^"']*\bvs_box\b[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*(?=<div[^>]*class=["'][^"']*\btable_box\b)/i,
    );
    const vsHtml = vsMatch ? vsMatch[1] : block;
    const scoreMatch = vsHtml.match(/<div[^>]*class=["'][^"']*\bcount\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const scoreNums = scoreMatch ? stripTags(scoreMatch[1]).match(/(\d+)\s*:\s*(\d+)/) : null;
    const leftScore = scoreNums ? toInt(scoreNums[1]) : 0;
    const rightScore = scoreNums ? toInt(scoreNums[2]) : 0;

    const innMatch = vsHtml.match(/INN\s*(\d+)/i);
    const innings = innMatch ? toInt(innMatch[1]) : 0;

    const boxParts = block.split(/<div\b[^>]*class=["'][^"']*\btable_box\b(?![_-])/i).slice(1);
    if (boxParts.length < 2) continue;

    const leftBox = boxParts[0].split(/<div\b[^>]*class=["'][^"']*\bvs_box\b/i)[0] ?? boxParts[0];
    const rightBox = boxParts[1].split(/<div\b[^>]*class=["'][^"']*\bscore_btn\b/i)[0] ?? boxParts[1];

    const left = parseWebtablePlayerBox(leftBox, innings, leftScore);
    const right = parseWebtablePlayerBox(rightBox, innings, rightScore);
    if (!left.name && !right.name) continue;

    // Pre-loaded unstarted tables often display `0 : 0` + `INN 1`; wait for actual
    // scoring/innings (or verified live Redis/SOOP reconciliation) before declaring `playing`.
    const status: UmbLiveTable["status"] =
      leftScore > 0 || rightScore > 0 || innings >= 2 ? "playing" : "unknown";

    tables.push({
      tableNo,
      roundLabel,
      kickoff,
      kickoffIso: null,
      innings,
      status,
      currentPlayerId: null,
      lastEventAtMs: null,
      matchNo: null,
      players: [
        {
          id: left.id,
          playerNo: null,
          name: left.name,
          photoUrl: left.photoUrl,
          score: leftScore,
          currentRun: 0,
          average: left.average,
          highRun: left.highRun,
          timeoutsUsed: 0,
          isCurrent: false,
        },
        {
          id: right.id,
          playerNo: null,
          name: right.name,
          photoUrl: right.photoUrl,
          score: rightScore,
          currentRun: 0,
          average: right.average,
          highRun: right.highRun,
          timeoutsUsed: 0,
          isCurrent: false,
        },
      ],
    });
  }

  return tables.sort((a, b) => a.tableNo - b.tableNo);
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
  // when both webtable and Redis carry player IDs, require at least one overlapping ID.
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
    innings: Math.max(redis.inning, table.innings),
    status: redis.status !== "unknown" ? redis.status : table.status,
    currentPlayerId: redis.currentPlayerId,
    ...(redis.extensionMode ? { extensionMode: true } : {}),
    lastEventAtMs: redis.timestampMs,
    players: [mergeSide(t0, r0), mergeSide(t1, r1)],
  };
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
    if (redisSnap) {
      const enriched = mergeCuescoTableWithRedis(baseTable, redisSnap);
      byTable.set(tableNo, { ...enriched, source: "cuesco" });
    } else {
      byTable.set(tableNo, baseTable);
    }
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
