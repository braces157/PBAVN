import { keepAlive } from "../background";
/**
 * Composed server-side UMB data services combining:
 *  - SOOP Billiards JSON API (`billiards.sooplive.com`)
 *  - Cuesco real-time scoring (`umb.cuesco.net`, `umbeu.cueuny.com`, `score.cuesco.net`)
 *  - Official UMB WorldPlayers rankings (`www.umb-carom.org/ranking`)
 */

import {
  CUESCO_SCORE_ORIGIN,
  CUESCO_TABLES_ORIGIN,
  CUESCO_WEB_ORIGIN,
  SOOP_ORIGIN,
  UMB_ORIGIN,
  fetchUmbJson,
  fetchUmbText,
  isUmbOffline,
  runWithPersistentCache,
} from "./http";
import {
  type CuescoRedisSnapshot,
  type CuescoTableRef,
  buildFallbackLiveTablesFromSoop,
  mergeCuescoTableWithRedis,
  parseCuescoLiveScoreIframes,
  parseCuescoRedisSnapshot,
  parseCuescoWebtables,
  reconcileCuescoTableWithSoop,
  toUmbLivePollResponse,
} from "./cuesco-parse";
import {
  caromLatinKeys,
  findPbaEnglishNameByKorean,
  findPbaKoreanNameByCode,
  matchPbaPlayerCode,
  normalizeCaromName,
  normalizeCountryToIso2,
} from "./player-bridge";
import {
  findUmbPlayerInIndex,
  getUmbPlayerByNo,
  getUmbPlayerIndex,
} from "./player-index";
import { parseUmbRankings } from "./ranking-parse";
import {
  mergeStreamsWithLiveMatches,
  parseSoopGames,
  parseSoopLiveStreams,
  parseSoopMatchRecord,
  parseSoopMatches,
  parseSoopOfficialLiveMatches,
  sortUmbMatchesChronologically,
} from "./soop-parse";
import type {
  UmbLiveFeed,
  UmbLiveTable,
  UmbMatch,
  UmbMatchRecord,
  UmbPlayerBridge,
  UmbPlayerDetails,
  UmbPlayerHero,
  UmbPlayerProfile,
  UmbPlayerSummary,
  UmbRankingRow,
  UmbRankingsData,
  UmbScheduleData,
  UmbTournament,
} from "./types";

export { toUmbLivePollResponse };

const MAX_REDIS_TABLES = 16;
const RECENT_BRIDGE_TOURNAMENT_COUNT = 5;
const MAX_BRIDGE_MATCHES = 10;

const TOURNAMENTS_FRESH_MS = 120_000;
const TOURNAMENTS_STALE_MS = 30 * 60 * 1000;

const FINISHED_MATCHES_TTL_SEC = 86_400; // 24 hours
const FINISHED_MATCHES_STALE_MS = 72 * 60 * 60 * 1000;
const PLAYING_MATCHES_TTL_SEC = 15;
const PLAYING_MATCHES_STALE_MS = 90 * 1000;
const PARSED_MATCHES_CACHE_LIMIT = 60;

const CUESCO_REFS_TTL_SEC = 120;
const CUESCO_REFS_STALE_SEC = 300;

const LIVE_FEED_FRESH_MS = 15_000;
const LIVE_FEED_STALE_MS = 120_000;

const RANKINGS_TTL_SEC = 3_600;
const RANKINGS_FRESH_MS = 60 * 60 * 1000;
const RANKINGS_STALE_MS = 24 * 60 * 60 * 1000;

export interface UmbLiveFeedOptions {
  fresh?: boolean;
  includeSchedule?: boolean;
  includeCuesco?: boolean;
}

export interface UmbScheduleOptions {
  includeLiveTables?: boolean;
}

function attachTournamentTitles(matches: UmbMatch[], tournament: UmbTournament | null): UmbMatch[] {
  if (!tournament) return matches;
  return matches.map((m) => ({
    ...m,
    titleEn: m.titleEn ?? tournament.titleEn,
    titleKo: m.titleKo ?? tournament.titleKo,
  }));
}

// ---------------------------------------------------------------------------
// 1. Cached SOOP tournaments catalog (`/api/games`)
// ---------------------------------------------------------------------------

interface TournamentsCacheEntry {
  tournaments: UmbTournament[];
  byGameNo: Map<number, UmbTournament>;
  freshUntil: number;
  staleUntil: number;
}

let tournamentsCache: TournamentsCacheEntry | null = null;
let tournamentsInFlight: Promise<{ reachable: boolean; tournaments: UmbTournament[] }> | null =
  null;
let tournamentsRefreshInFlight: Promise<void> | null = null;

function storeTournamentsCache(tournaments: UmbTournament[]): void {
  const now = Date.now();
  tournamentsCache = {
    tournaments,
    byGameNo: new Map(tournaments.map((t) => [t.gameNo, t])),
    freshUntil: now + TOURNAMENTS_FRESH_MS,
    staleUntil: now + TOURNAMENTS_STALE_MS,
  };
}

function getCachedTournamentSync(gameNo: number): UmbTournament | null {
  if (!tournamentsCache) return null;
  if (Date.now() >= tournamentsCache.staleUntil) return null;
  return tournamentsCache.byGameNo.get(gameNo) ?? null;
}

async function loadTournamentsFromUpstream(fresh: boolean): Promise<{
  reachable: boolean;
  tournaments: UmbTournament[];
}> {
  const raw = await fetchUmbJson(`${SOOP_ORIGIN}/api/games`, {
    revalidate: fresh ? 0 : 300,
    timeoutMs: 8_000,
  });
  if (raw === null) {
    return { reachable: false, tournaments: [] };
  }
  const tournaments = parseSoopGames(raw);
  storeTournamentsCache(tournaments);
  return { reachable: true, tournaments };
}

export async function getUmbTournaments(opts?: { fresh?: boolean }): Promise<{
  reachable: boolean;
  tournaments: UmbTournament[];
}> {
  if (isUmbOffline()) {
    return { reachable: false, tournaments: [] };
  }

  const fresh = opts?.fresh === true;
  if (!fresh && tournamentsCache) {
    const now = Date.now();
    if (now < tournamentsCache.freshUntil) {
      return { reachable: true, tournaments: tournamentsCache.tournaments };
    }
    if (now < tournamentsCache.staleUntil) {
      if (!tournamentsRefreshInFlight) {
        tournamentsRefreshInFlight = loadTournamentsFromUpstream(true)
          .then(() => undefined)
          .catch(() => undefined)
          .finally(() => {
            tournamentsRefreshInFlight = null;
          });
        keepAlive(tournamentsRefreshInFlight);
      }
      return { reachable: true, tournaments: tournamentsCache.tournaments };
    }
  }

  if (fresh) {
    return loadTournamentsFromUpstream(true);
  }

  if (!tournamentsInFlight) {
    tournamentsInFlight = loadTournamentsFromUpstream(false).finally(() => {
      tournamentsInFlight = null;
    });
  }
  return tournamentsInFlight;
}

// ---------------------------------------------------------------------------
// 2. Unified parsed tournament matches cache (24h persistent for FINISHED)
// ---------------------------------------------------------------------------

interface ParsedMatchesCacheEntry {
  matches: UmbMatch[];
  freshUntil: number;
  staleUntil: number;
  finished: boolean;
}

const parsedMatchesCache = new Map<number, ParsedMatchesCacheEntry>();
const parsedMatchesInFlight = new Map<string, Promise<UmbMatch[] | null>>();
const parsedMatchesRefreshInFlight = new Map<number, Promise<void>>();

function evictParsedMatchesLru(now: number): void {
  for (const [k, v] of parsedMatchesCache) {
    if (v.staleUntil <= now) parsedMatchesCache.delete(k);
  }
  while (parsedMatchesCache.size >= PARSED_MATCHES_CACHE_LIMIT) {
    const oldest = parsedMatchesCache.keys().next().value;
    if (oldest === undefined) break;
    parsedMatchesCache.delete(oldest);
  }
}

function storeParsedMatches(gameNo: number, matches: UmbMatch[], finished: boolean, fetchedAt = Date.now()): UmbMatch[] {
  const freshMs = (finished ? FINISHED_MATCHES_TTL_SEC : PLAYING_MATCHES_TTL_SEC) * 1000;
  const staleMs = finished ? FINISHED_MATCHES_STALE_MS : PLAYING_MATCHES_STALE_MS;
  evictParsedMatchesLru(Date.now());
  parsedMatchesCache.delete(gameNo);
  parsedMatchesCache.set(gameNo, {
    matches,
    freshUntil: fetchedAt + freshMs,
    staleUntil: fetchedAt + freshMs + staleMs,
    finished,
  });
  return matches;
}

function promoteParsedMatchesFinished(gameNo: number): void {
  const existing = parsedMatchesCache.get(gameNo);
  if (!existing || existing.finished) return;
  storeParsedMatches(gameNo, existing.matches, true);
}

async function fetchFinishedTournamentMatchesPersistent(gameNo: number) {
  return runWithPersistentCache(
    ["umb-finished-matches-v1", String(gameNo)],
    FINISHED_MATCHES_TTL_SEC,
    async () => {
      // Skip raw persistent cache since we persist the compact parsed `UmbMatch[]` directly.
      const raw = await fetchUmbJson(`${SOOP_ORIGIN}/api/game/${gameNo}/matches`, {
        revalidate: FINISHED_MATCHES_TTL_SEC,
        timeoutMs: 8_000,
        persistent: false,
      });
      if (raw === null) {
        throw new Error(`UMB_MATCHES_UNREACHABLE_${gameNo}`);
      }
      return sortUmbMatchesChronologically(parseSoopMatches(raw));
    },
  );
}

async function fetchTournamentMatchesParsed(
  gameNo: number,
  opts?: { isFinished?: boolean; fresh?: boolean },
): Promise<UmbMatch[] | null> {
  if (!Number.isInteger(gameNo) || gameNo <= 0 || isUmbOffline()) {
    return null;
  }

  const fresh = opts?.fresh === true;
  const known = getCachedTournamentSync(gameNo);
  const isFinished =
    opts?.isFinished ?? (known ? known.status.toUpperCase() === "FINISHED" : false);

  if (!fresh) {
    const hit = parsedMatchesCache.get(gameNo);
    if (hit) {
      const now = Date.now();
      if (now < hit.freshUntil) {
        // Refresh LRU order
        parsedMatchesCache.delete(gameNo);
        parsedMatchesCache.set(gameNo, hit);
        return hit.matches;
      }
      // Only serve stale-while-revalidate for FINISHED tournaments; for active PLAYING
      // tournaments, await fresh upstream so users joining the site immediately see new results.
      if (isFinished && now < hit.staleUntil) {
        parsedMatchesCache.delete(gameNo);
        parsedMatchesCache.set(gameNo, hit);
        if (!parsedMatchesRefreshInFlight.has(gameNo)) {
          const bg = fetchTournamentMatchesParsed(gameNo, { isFinished, fresh: true })
            .then(() => undefined)
            .catch(() => undefined)
            .finally(() => {
              parsedMatchesRefreshInFlight.delete(gameNo);
            });
          parsedMatchesRefreshInFlight.set(gameNo, bg);
          keepAlive(bg);
        }
        return hit.matches;
      }
      if (now >= hit.staleUntil) {
        parsedMatchesCache.delete(gameNo);
      }
    }
  }

  const flightKey = `${gameNo}:${fresh ? "fresh" : isFinished ? "fin" : "live"}`;
  const existingFlight = parsedMatchesInFlight.get(flightKey);
  if (existingFlight) return existingFlight;

  const flight = (async (): Promise<UmbMatch[] | null> => {
    if (isFinished && !fresh) {
      try {
        const { value, fetchedAt } = await fetchFinishedTournamentMatchesPersistent(gameNo);
        return storeParsedMatches(gameNo, value, true, fetchedAt);
      } catch {
        return parsedMatchesCache.get(gameNo)?.matches ?? null;
      }
    }

    const raw = await fetchUmbJson(`${SOOP_ORIGIN}/api/game/${gameNo}/matches`, {
      revalidate: fresh || !isFinished ? 0 : FINISHED_MATCHES_TTL_SEC,
      timeoutMs: 8_000,
      persistent: isFinished,
    });
    if (raw === null) {
      return parsedMatchesCache.get(gameNo)?.matches ?? null;
    }
    const matches = sortUmbMatchesChronologically(parseSoopMatches(raw));
    return storeParsedMatches(gameNo, matches, isFinished);
  })().finally(() => {
    parsedMatchesInFlight.delete(flightKey);
  });

  parsedMatchesInFlight.set(flightKey, flight);
  return flight;
}

// ---------------------------------------------------------------------------
// 3. Cuesco live scoring (cached liveScore refs 120s SWR + parallel fetch)
// ---------------------------------------------------------------------------

interface CuescoRefsCacheEntry {
  sourceHtml: string;
  refs: CuescoTableRef[];
}

const cuescoRefsCache = new Map<number, CuescoRefsCacheEntry>();

async function fetchCuescoTableRefs(cscNo: number, fresh: boolean): Promise<CuescoTableRef[]> {
  const liveScoreHtml = await fetchUmbText(`${CUESCO_WEB_ORIGIN}/competition/liveScore?idx=${cscNo}`, {
    revalidate: fresh ? 0 : CUESCO_REFS_TTL_SEC,
    staleGraceSeconds: CUESCO_REFS_STALE_SEC,
    timeoutMs: 6_500,
    persistent: false,
  });
  if (!liveScoreHtml) return cuescoRefsCache.get(cscNo)?.refs ?? [];

  const cached = cuescoRefsCache.get(cscNo);
  if (cached && cached.sourceHtml === liveScoreHtml) {
    return cached.refs;
  }

  const refs = parseCuescoLiveScoreIframes(liveScoreHtml);
  cuescoRefsCache.set(cscNo, { sourceHtml: liveScoreHtml, refs });
  return refs;
}

interface CuescoRawEnrichedResult {
  tables: UmbLiveTable[];
  redisByTable: Map<number, CuescoRedisSnapshot>;
}

/**
 * Fetches Cuesco webtables + cached liveScore iframe refs + Redis snapshots WITHOUT
 * waiting on SOOP matches, so callers can run this in parallel with SOOP `/matches`
 * and reconcile synchronously afterward.
 *
 * Even when `umbeu.cueuny.com` webtables times out or blips, still fetches Cuesco
 * Redis snapshots for active iframe refs so SOOP fallback tables get full live stats.
 */
async function fetchCuescoRawEnrichedTables(
  cscNo: number,
  liveTtl: number,
  freshRefs: boolean,
): Promise<CuescoRawEnrichedResult> {
  if (cscNo <= 0 || isUmbOffline()) {
    return { tables: [], redisByTable: new Map() };
  }

  const [webtablesHtml, tableRefs] = await Promise.all([
    fetchUmbText(`${CUESCO_TABLES_ORIGIN}/tournament/live/webtables/${cscNo}`, {
      revalidate: liveTtl,
      timeoutMs: 6_500,
      persistent: false,
    }),
    fetchCuescoTableRefs(cscNo, freshRefs),
  ]);

  const baseTables = webtablesHtml ? parseCuescoWebtables(webtablesHtml) : [];
  const redisByTable = new Map<number, CuescoRedisSnapshot>();

  if (tableRefs.length === 0) {
    return { tables: baseTables, redisByTable };
  }

  const refTargets = tableRefs.slice(0, MAX_REDIS_TABLES);
  const snapshots = await Promise.all(
    refTargets.map(async (ref) => {
      const rawRedis = await fetchUmbJson(`${CUESCO_SCORE_ORIGIN}/board/getRedisLastData`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: `keyName=${encodeURIComponent(ref.keyName)}`,
        revalidate: liveTtl,
        timeoutMs: 3_500,
        allowEmpty: true,
        persistent: false,
      });
      return { tableNo: ref.tableNo, snap: parseCuescoRedisSnapshot(rawRedis) };
    }),
  );

  for (const { tableNo, snap } of snapshots) {
    if (snap) redisByTable.set(tableNo, snap);
  }

  if (baseTables.length === 0) {
    return { tables: [], redisByTable };
  }

  const targets = baseTables.slice(0, MAX_REDIS_TABLES);
  const tables = targets.map((table) =>
    mergeCuescoTableWithRedis(table, redisByTable.get(table.tableNo) ?? null),
  );
  return { tables, redisByTable };
}

export async function getUmbTournamentMatches(
  gameNo: number,
  opts?: { fresh?: boolean },
): Promise<{
  reachable: boolean;
  tournament: UmbTournament | null;
  matches: UmbMatch[];
}> {
  if (!Number.isInteger(gameNo) || gameNo <= 0 || isUmbOffline()) {
    return { reachable: false, tournament: null, matches: [] };
  }

  const fresh = opts?.fresh === true;
  const known = getCachedTournamentSync(gameNo);
  const isFinishedHint = known ? known.status.toUpperCase() === "FINISHED" : undefined;

  const [catalog, parsedMatches] = await Promise.all([
    getUmbTournaments({ fresh }),
    fetchTournamentMatchesParsed(gameNo, { isFinished: isFinishedHint, fresh }),
  ]);

  const tournament = catalog.tournaments.find((t) => t.gameNo === gameNo) ?? null;
  if (parsedMatches === null) {
    return { reachable: false, tournament, matches: [] };
  }

  if (tournament && tournament.status.toUpperCase() === "FINISHED") {
    promoteParsedMatchesFinished(gameNo);
  }

  const matches = attachTournamentTitles(parsedMatches, tournament);
  return { reachable: true, tournament, matches };
}

export async function getUmbMatchRecord(
  matchNo: number,
  opts?: { fresh?: boolean; shortCache?: boolean },
): Promise<{
  reachable: boolean;
  record: UmbMatchRecord | null;
}> {
  if (!Number.isInteger(matchNo) || matchNo <= 0 || isUmbOffline()) {
    return { reachable: false, record: null };
  }

  const fresh = opts?.fresh === true;
  const shortCache = opts?.shortCache === true;
  const raw = await fetchUmbJson(`${SOOP_ORIGIN}/api/match/${matchNo}/record`, {
    revalidate: fresh ? 0 : shortCache ? 15 : 1800,
    persistent: !fresh && !shortCache,
  });
  if (raw === null) {
    return { reachable: false, record: null };
  }

  return { reachable: true, record: parseSoopMatchRecord(raw, matchNo) };
}

// ---------------------------------------------------------------------------
// 4. Live Feed with SWR (15s fresh / 120s stale) + single-flight + parallel Cuesco
// ---------------------------------------------------------------------------

interface LiveFeedCacheEntry {
  feed: UmbLiveFeed;
  freshUntil: number;
  staleUntil: number;
}

const liveFeedCache = new Map<string, LiveFeedCacheEntry>();
const liveFeedInFlight = new Map<string, Promise<UmbLiveFeed>>();

function storeLiveFeedCache(variantKey: string, feed: UmbLiveFeed): void {
  if (!feed.reachable) return;
  const now = Date.now();
  const entry: LiveFeedCacheEntry = {
    feed,
    freshUntil: now + LIVE_FEED_FRESH_MS,
    staleUntil: now + LIVE_FEED_FRESH_MS + LIVE_FEED_STALE_MS,
  };
  liveFeedCache.set(variantKey, entry);

  // Full feed also seeds the lightweight poll variant so the first poll after SSR is instant.
  if (variantKey === "s1-c1") {
    liveFeedCache.set("s0-c1", {
      feed: {
        ...feed,
        todayMatches: [],
        scheduleMatches: [],
      },
      freshUntil: entry.freshUntil,
      staleUntil: entry.staleUntil,
    });
  }
}

async function buildUmbLiveFeed(params: {
  includeSchedule: boolean;
  includeCuesco: boolean;
  freshAll: boolean;
  bypassLiveTransport: boolean;
}): Promise<UmbLiveFeed> {
  const { includeSchedule, includeCuesco, freshAll, bypassLiveTransport } = params;
  const fetchedAt = new Date().toISOString();
  const liveTtl = freshAll || bypassLiveTransport ? 0 : 10;

  // Kick off SOOP catalog + live streams (+ today matches if needed) immediately.
  const gamesPromise = getUmbTournaments({ fresh: freshAll });
  const livePromise = fetchUmbJson(`${SOOP_ORIGIN}/api/match/live`, {
    revalidate: liveTtl,
    timeoutMs: 8_000,
    persistent: false,
  });
  const todayPromise = includeSchedule
    ? fetchUmbJson(`${SOOP_ORIGIN}/api/match/today`, {
        revalidate: liveTtl,
        timeoutMs: 8_000,
        persistent: false,
      })
    : Promise.resolve(null);

  // Await ONLY catalog first (0ms when warm) so active tournament fetches start without
  // blocking behind `/api/match/today` or `/api/match/live`.
  const catalog = await gamesPromise;
  const tournaments = catalog.tournaments;
  const umbGameNos = new Set(tournaments.map((t) => t.gameNo));
  const activeTournament =
    tournaments.find((t) => t.status.toUpperCase() === "PLAYING") ?? null;

  // Run SOOP `/game/{id}/matches` and Cuesco `webtables + liveScore + Redis` IN PARALLEL.
  const activeMatchesPromise =
    activeTournament && (includeSchedule || includeCuesco)
      ? fetchTournamentMatchesParsed(activeTournament.gameNo, {
          isFinished: false,
          fresh: freshAll,
        })
      : Promise.resolve<UmbMatch[] | null>(null);

  const rawCuescoPromise =
    activeTournament && includeCuesco && activeTournament.cscNo > 0
      ? fetchCuescoRawEnrichedTables(activeTournament.cscNo, liveTtl, freshAll)
      : Promise.resolve<CuescoRawEnrichedResult>({ tables: [], redisByTable: new Map() });

  const [todayRaw, liveRaw, activeMatchesRaw, rawCuesco] = await Promise.all([
    todayPromise,
    livePromise,
    activeMatchesPromise,
    rawCuescoPromise,
  ]);

  const allTodayMatches = includeSchedule && todayRaw !== null ? parseSoopMatches(todayRaw) : [];
  const todayMatches = includeSchedule
    ? sortUmbMatchesChronologically(
        umbGameNos.size > 0
          ? allTodayMatches.filter((m) => umbGameNos.has(m.gameNo))
          : allTodayMatches,
      )
    : [];

  const rawStreams = liveRaw !== null ? parseSoopLiveStreams(liveRaw) : [];
  const officialLiveMatches =
    liveRaw !== null
      ? parseSoopOfficialLiveMatches(liveRaw).map((m) =>
          activeTournament && m.gameNo <= 0 ? { ...m, gameNo: activeTournament.gameNo } : m,
        )
      : [];

  const liveByMatchNo = new Map(officialLiveMatches.map((m) => [m.matchNo, m]));

  const overlayOfficialLive = (matches: UmbMatch[]): UmbMatch[] => {
    if (liveByMatchNo.size === 0) return matches;
    return matches.map((m) => {
      const freshLive = liveByMatchNo.get(m.matchNo);
      if (!freshLive) return m;
      return {
        ...m,
        status: freshLive.status || m.status,
        liveId: freshLive.liveId || m.liveId,
        broadNo: freshLive.broadNo > 0 ? freshLive.broadNo : m.broadNo,
        ...(freshLive.streamTitle ? { streamTitle: freshLive.streamTitle } : {}),
        ...(freshLive.viewers ? { viewers: freshLive.viewers } : {}),
        players: m.players.map((p, idx) => {
          const fp =
            (p.playerNo > 0 ? freshLive.players.find((x) => x.playerNo === p.playerNo) : null) ??
            freshLive.players[idx];
          if (!fp) return p;
          return {
            ...p,
            score: fp.score,
            average: fp.average ?? p.average,
          };
        }),
      };
    });
  };

  const activeScheduleMatches =
    activeMatchesRaw !== null
      ? overlayOfficialLive(attachTournamentTitles(activeMatchesRaw, activeTournament))
      : [];

  const scheduleMatches = includeSchedule
    ? activeScheduleMatches.length > 0
      ? activeScheduleMatches
      : overlayOfficialLive(todayMatches)
    : [];

  const reconcilePool =
    activeScheduleMatches.length > 0
      ? activeScheduleMatches
      : officialLiveMatches.length > 0
        ? officialLiveMatches
        : todayMatches;

  const streams = mergeStreamsWithLiveMatches(rawStreams, reconcilePool);

  const nowMs = Date.now();
  const reconciledCuesco = rawCuesco.tables.map((table) =>
    reconcileCuescoTableWithSoop(table, reconcilePool, nowMs, streams),
  );
  const fallbackSource =
    officialLiveMatches.length > 0
      ? [...officialLiveMatches, ...reconcilePool]
      : reconcilePool;
  const tables = includeCuesco
    ? buildFallbackLiveTablesFromSoop(
        fallbackSource,
        streams,
        reconciledCuesco,
        rawCuesco.redisByTable,
      )
    : reconciledCuesco;

  const reachable =
    catalog.reachable ||
    todayRaw !== null ||
    liveRaw !== null ||
    activeMatchesRaw !== null ||
    tables.length > 0;

  return {
    reachable,
    fetchedAt,
    activeTournament,
    tables,
    todayMatches,
    scheduleMatches,
    streams,
  };
}

export async function getUmbLiveFeed(opts?: UmbLiveFeedOptions): Promise<UmbLiveFeed> {
  if (isUmbOffline()) {
    return {
      reachable: false,
      fetchedAt: new Date().toISOString(),
      activeTournament: null,
      tables: [],
      todayMatches: [],
      scheduleMatches: [],
      streams: [],
    };
  }

  const fresh = opts?.fresh === true;
  const includeSchedule = opts?.includeSchedule !== false;
  const includeCuesco = opts?.includeCuesco !== false;
  const variantKey = `s${includeSchedule ? 1 : 0}-c${includeCuesco ? 1 : 0}`;

  const staleHit = liveFeedCache.get(variantKey);
  const now = Date.now();
  const staleFallback = staleHit && now < staleHit.staleUntil ? staleHit.feed : null;

  if (!fresh) {
    if (staleHit && now < staleHit.freshUntil) {
      return staleHit.feed;
    }

    // If poll mode misses but the full feed is still fresh, derive poll response instantly.
    if (variantKey === "s0-c1") {
      const fullHit = liveFeedCache.get("s1-c1");
      if (fullHit && now < fullHit.freshUntil) {
        return {
          ...fullHit.feed,
          todayMatches: [],
          scheduleMatches: [],
        };
      }
    }
  }

  const flightKey = fresh ? `fresh:${variantKey}` : variantKey;
  const existingFlight = liveFeedInFlight.get(flightKey);
  if (existingFlight) return existingFlight;

  const flight = buildUmbLiveFeed({
    includeSchedule,
    includeCuesco,
    freshAll: fresh,
    bypassLiveTransport: true,
  })
    .then((feed) => {
      if (feed.reachable) {
        storeLiveFeedCache(variantKey, feed);
        return feed;
      }
      return staleFallback ?? feed;
    })
    .finally(() => {
      liveFeedInFlight.delete(flightKey);
    });

  liveFeedInFlight.set(flightKey, flight);
  return flight;
}

// ---------------------------------------------------------------------------
// 5. Schedule Data (supports non-blocking `includeLiveTables: false` + parallel Cuesco)
// ---------------------------------------------------------------------------

const scheduleInFlight = new Map<string, Promise<UmbScheduleData>>();

async function buildUmbScheduleData(
  gameNo: number | undefined,
  includeLiveTables: boolean,
): Promise<UmbScheduleData> {
  const catalog = await getUmbTournaments();
  if (!catalog.reachable || catalog.tournaments.length === 0) {
    return {
      reachable: catalog.reachable,
      activeTournament: null,
      selectedTournament: null,
      tournaments: catalog.tournaments,
      matches: [],
      liveTables: [],
    };
  }

  const activeTournament =
    catalog.tournaments.find((t) => t.status.toUpperCase() === "PLAYING") ?? null;
  const requestedTournament =
    typeof gameNo === "number" && Number.isInteger(gameNo) && gameNo > 0
      ? catalog.tournaments.find((t) => t.gameNo === gameNo) ?? null
      : null;
  const selectedTournament =
    requestedTournament ?? activeTournament ?? catalog.tournaments[0] ?? null;

  if (!selectedTournament) {
    return {
      reachable: true,
      activeTournament,
      selectedTournament: null,
      tournaments: catalog.tournaments,
      matches: [],
      liveTables: [],
    };
  }

  const isSelectedPlaying = selectedTournament.status.toUpperCase() === "PLAYING";
  const shouldFetchCuesco =
    includeLiveTables && isSelectedPlaying && selectedTournament.cscNo > 0;

  // Run SOOP matches and Cuesco live tables IN PARALLEL when liveTables are requested.
  const [parsedMatches, rawCuesco] = await Promise.all([
    fetchTournamentMatchesParsed(selectedTournament.gameNo, {
      isFinished: !isSelectedPlaying,
    }),
    shouldFetchCuesco
      ? fetchCuescoRawEnrichedTables(selectedTournament.cscNo, 15, false)
      : Promise.resolve<CuescoRawEnrichedResult>({ tables: [], redisByTable: new Map() }),
  ]);

  const matches =
    parsedMatches !== null ? attachTournamentTitles(parsedMatches, selectedTournament) : [];

  const nowMs = Date.now();
  const reconciledTables = rawCuesco.tables.map((table) =>
    reconcileCuescoTableWithSoop(table, matches, nowMs),
  );
  const liveTables = shouldFetchCuesco
    ? buildFallbackLiveTablesFromSoop(matches, [], reconciledTables, rawCuesco.redisByTable)
    : reconciledTables;

  return {
    reachable: parsedMatches !== null || catalog.reachable,
    activeTournament,
    selectedTournament,
    tournaments: catalog.tournaments,
    matches,
    liveTables,
  };
}

export async function getUmbScheduleData(
  gameNo?: number,
  opts?: UmbScheduleOptions,
): Promise<UmbScheduleData> {
  if (isUmbOffline()) {
    return {
      reachable: false,
      activeTournament: null,
      selectedTournament: null,
      tournaments: [],
      matches: [],
      liveTables: [],
    };
  }

  const includeLiveTables = opts?.includeLiveTables !== false;
  const key = `${gameNo ?? "default"}:${includeLiveTables ? 1 : 0}`;
  const existing = scheduleInFlight.get(key);
  if (existing) return existing;

  const flight = buildUmbScheduleData(gameNo, includeLiveTables).finally(() => {
    scheduleInFlight.delete(key);
  });
  scheduleInFlight.set(key, flight);
  return flight;
}

// ---------------------------------------------------------------------------
// 6. Persistent Parsed+Enriched Rankings (1h + 24h RAM SWR + dedup)
// ---------------------------------------------------------------------------

interface ParsedRankingsCache {
  data: UmbRankingsData;
  byLatinKey: Map<string, UmbRankingRow[]>;
  byPlayerNo: Map<number, UmbRankingRow>;
  freshUntil: number;
  staleUntil: number;
}

let rankingsCache: ParsedRankingsCache | null = null;
let rankingsInFlight: Promise<UmbRankingsData> | null = null;
let rankingsRefreshInFlight: Promise<void> | null = null;

function indexRankingRows(rows: UmbRankingRow[]): {
  byLatinKey: Map<string, UmbRankingRow[]>;
  byPlayerNo: Map<number, UmbRankingRow>;
} {
  const byLatinKey = new Map<string, UmbRankingRow[]>();
  const byPlayerNo = new Map<number, UmbRankingRow>();
  for (const row of rows) {
    if (row.playerNo && !byPlayerNo.has(row.playerNo)) {
      byPlayerNo.set(row.playerNo, row);
    }
    for (const key of caromLatinKeys(row.name)) {
      const list = byLatinKey.get(key);
      if (list) list.push(row);
      else byLatinKey.set(key, [row]);
    }
  }
  return { byLatinKey, byPlayerNo };
}

function storeRankingsCache(data: UmbRankingsData, fetchedAt: number): UmbRankingsData {
  const { byLatinKey, byPlayerNo } = indexRankingRows(data.rows);
  rankingsCache = {
    data,
    byLatinKey,
    byPlayerNo,
    freshUntil: fetchedAt + RANKINGS_FRESH_MS,
    staleUntil: fetchedAt + RANKINGS_STALE_MS,
  };
  return data;
}

async function fetchAndEnrichRankingsUpstream(): Promise<UmbRankingsData> {
  // Raw HTML is ~1.77 MB (close to Next.js 2 MB Data Cache limit), so keep raw fetch
  // non-persistent and cache only the compact ~396 KB parsed+enriched payload below.
  const html = await fetchUmbText(`${UMB_ORIGIN}/ranking`, {
    revalidate: RANKINGS_TTL_SEC,
    timeoutMs: 12_000,
    persistent: false,
  });
  if (html === null) {
    throw new Error("UMB_RANKINGS_UNREACHABLE");
  }

  const parsed = parseUmbRankings(html);
  const enrichedRows: UmbRankingRow[] = parsed.rows.map((row) => {
    const indexed = findUmbPlayerInIndex({
      nameEn: row.name,
      federation: row.federation,
    });
    return {
      ...row,
      playerNo: indexed?.playerNo ?? null,
      photoUrl: indexed?.photoUrl ?? null,
    };
  });

  return {
    reachable: true,
    editionLabel: parsed.editionLabel,
    pdfUrl: parsed.pdfUrl,
    rows: enrichedRows,
  };
}

async function loadPersistentRankings(): Promise<UmbRankingsData> {
  try {
    const { value, fetchedAt } = await runWithPersistentCache(
      ["umb-rankings-enriched-v1"],
      RANKINGS_TTL_SEC,
      fetchAndEnrichRankingsUpstream,
    );
    return storeRankingsCache(value, fetchedAt);
  } catch {
    if (rankingsCache) return rankingsCache.data;
    return { reachable: false, editionLabel: "", pdfUrl: null, rows: [] };
  }
}

export async function getUmbRankings(): Promise<UmbRankingsData> {
  if (isUmbOffline()) {
    return { reachable: false, editionLabel: "", pdfUrl: null, rows: [] };
  }

  if (rankingsCache) {
    const now = Date.now();
    if (now < rankingsCache.freshUntil) {
      return rankingsCache.data;
    }
    if (now < rankingsCache.staleUntil) {
      if (!rankingsRefreshInFlight) {
        rankingsRefreshInFlight = loadPersistentRankings()
          .then(() => undefined)
          .catch(() => undefined)
          .finally(() => {
            rankingsRefreshInFlight = null;
          });
        keepAlive(rankingsRefreshInFlight);
      }
      return rankingsCache.data;
    }
  }

  if (!rankingsInFlight) {
    rankingsInFlight = loadPersistentRankings().finally(() => {
      rankingsInFlight = null;
    });
  }
  return rankingsInFlight;
}

// ---------------------------------------------------------------------------
// 7. Player Directory & Streaming Player Profile (`getUmbPlayerHero` / `getUmbPlayerDetails`)
// ---------------------------------------------------------------------------

let playersDirectoryCache: {
  rankingsRef: UmbRankingsData;
  result: { reachable: boolean; editionLabel: string; players: UmbPlayerSummary[] };
} | null = null;

/**
 * Full UMB player directory joining the local `players.json` archive with
 * live UMB WorldPlayers rankings and PBA crossover IDs.
 */
export async function getUmbPlayers(): Promise<{
  reachable: boolean;
  editionLabel: string;
  players: UmbPlayerSummary[];
}> {
  const rankings = await getUmbRankings();
  if (playersDirectoryCache && playersDirectoryCache.rankingsRef === rankings) {
    return playersDirectoryCache.result;
  }

  const index = getUmbPlayerIndex();
  const rankByPlayerNo =
    rankings.reachable && rankingsCache?.data === rankings
      ? rankingsCache.byPlayerNo
      : new Map<number, UmbRankingRow>(
          rankings.reachable
            ? rankings.rows
                .filter((row): row is UmbRankingRow & { playerNo: number } => Boolean(row.playerNo))
                .map((row) => [row.playerNo, row])
            : [],
        );

  const players: UmbPlayerSummary[] = index.map((entry) => {
    const rankRow = rankByPlayerNo.get(entry.playerNo) ?? null;
    return {
      ...entry,
      worldRank: rankRow?.pos ?? null,
      worldPoints: rankRow?.points ?? null,
      pbaMemCode: matchPbaPlayerCode({ nameKo: entry.nameKo, nameEn: entry.nameEn }),
    };
  });

  players.sort((a, b) => {
    if (a.worldRank !== null && b.worldRank !== null) {
      if (a.worldRank !== b.worldRank) return a.worldRank - b.worldRank;
    } else if (a.worldRank !== null) {
      return -1;
    } else if (b.worldRank !== null) {
      return 1;
    }
    if (b.matches !== a.matches) return b.matches - a.matches;
    const avgDiff = (b.average ?? -1) - (a.average ?? -1);
    if (avgDiff !== 0) return avgDiff;
    return a.playerNo - b.playerNo;
  });

  const result = {
    reachable: rankings.reachable,
    editionLabel: rankings.editionLabel,
    players,
  };
  playersDirectoryCache = { rankingsRef: rankings, result };
  return result;
}

/**
 * Instant zero-network player hero snapshot from local `players.json` + PBA crossover index.
 * Ideal for `generateMetadata()` and immediate first-paint Hero rendering before `<Suspense>` streams details.
 */
export function getUmbPlayerHero(playerNo: number): UmbPlayerHero | null {
  if (!Number.isInteger(playerNo) || playerNo <= 0) return null;
  const entry = getUmbPlayerByNo(playerNo);
  if (!entry) return null;

  const pbaMemCode = matchPbaPlayerCode({ nameKo: entry.nameKo, nameEn: entry.nameEn });
  return {
    ...entry,
    pbaMemCode,
  };
}

/**
 * Async live details for `<Suspense>` streaming on `/umb/players/[playerNo]`:
 * kicks off `entry.recentGameNos` in parallel with `getUmbRankings()` and `getUmbTournaments()` at t=0.
 */
export async function getUmbPlayerDetails(playerNo: number): Promise<UmbPlayerDetails | null> {
  const hero = getUmbPlayerHero(playerNo);
  if (!hero) return null;

  if (isUmbOffline()) {
    return {
      reachable: false,
      playerNo,
      photoUrl: hero.photoUrl,
      worldRank: null,
      worldPoints: null,
      recentMatches: [],
      upcomingMatches: [],
      tournamentsPlayed: [],
    };
  }

  // Kick off rankings, tournament catalog, AND up to 4 events in 1 single parallel wave at t=0.
  const cachedActive =
    tournamentsCache && Date.now() < tournamentsCache.staleUntil
      ? tournamentsCache.tournaments.find((t) => t.status.toUpperCase() === "PLAYING") ?? null
      : null;
  const initialGameNos = [
    ...new Set([...(cachedActive ? [cachedActive.gameNo] : []), ...hero.recentGameNos]),
  ].slice(0, 4);
  const initialFetchedSet = new Set(initialGameNos);

  const [rankings, catalog, initialEvents] = await Promise.all([
    getUmbRankings(),
    getUmbTournaments(),
    Promise.all(
      initialGameNos.map(async (gno) => {
        const cachedTournament = getCachedTournamentSync(gno);
        // Historical events in `players.json` are FINISHED unless catalog explicitly says PLAYING.
        const isPlaying = cachedTournament?.status.toUpperCase() === "PLAYING";
        const matches = await fetchTournamentMatchesParsed(gno, { isFinished: !isPlaying });
        return { gameNo: gno, matches, fetchedAsFinished: !isPlaying };
      }),
    ),
  ]);

  const tournamentByGameNo = new Map(catalog.tournaments.map((t) => [t.gameNo, t]));
  const activeTournament =
    catalog.tournaments.find((t) => t.status.toUpperCase() === "PLAYING") ?? null;

  // Fetch the active live tournament if it wasn't in `recentGameNos` (or was misclassified as finished on cold boot).
  const fetchedByGameNo = new Map<number, { matches: UmbMatch[] | null }>();
  for (const ev of initialEvents) {
    fetchedByGameNo.set(ev.gameNo, { matches: ev.matches });
  }

  if (activeTournament) {
    const existingActive = initialEvents.find((ev) => ev.gameNo === activeTournament.gameNo);
    if (!initialFetchedSet.has(activeTournament.gameNo) || existingActive?.fetchedAsFinished) {
      const activeMatches = await fetchTournamentMatchesParsed(activeTournament.gameNo, {
        isFinished: false,
      });
      fetchedByGameNo.set(activeTournament.gameNo, { matches: activeMatches });
    }
  }

  let rankRow: UmbRankingRow | null = null;
  if (rankings.reachable) {
    rankRow =
      rankingsCache?.byPlayerNo.get(playerNo) ??
      rankings.rows.find((r) => r.playerNo === playerNo) ??
      null;
    if (!rankRow && rankingsCache && hero.nameEn) {
      const hits: UmbRankingRow[] = [];
      for (const k of caromLatinKeys(hero.nameEn)) {
        const matched = rankingsCache.byLatinKey.get(k);
        if (matched) hits.push(...matched);
      }
      rankRow = pickRankingMatch(hits, normalizeCountryToIso2(hero.nationality));
    }
  }

  const upcomingRaw: Array<UmbMatch & { tournamentTitle: string }> = [];
  const recentRaw: Array<UmbMatch & { tournamentTitle: string }> = [];
  let livePhoto: string | null = hero.photoUrl;
  const appearedGameNos = new Set<number>(hero.recentGameNos);
  let anyEventOk = false;

  for (const [gameNo, { matches }] of fetchedByGameNo) {
    if (matches !== null) anyEventOk = true;
    if (!matches || matches.length === 0) continue;

    const tournament = tournamentByGameNo.get(gameNo) ?? null;
    const titled = attachTournamentTitles(matches, tournament);
    for (const m of titled) {
      const side = m.players.find((p) => p.playerNo === playerNo);
      if (!side) continue;
      appearedGameNos.add(gameNo);
      if (!livePhoto && side.photoUrl) livePhoto = side.photoUrl;

      const withTitle: UmbMatch & { tournamentTitle: string } = {
        ...m,
        tournamentTitle: tournament?.titleEn ?? m.titleEn ?? "",
      };
      if (m.status.toUpperCase() === "FINISHED") {
        recentRaw.push(withTitle);
      } else {
        upcomingRaw.push(withTitle);
      }
    }
  }

  const upcomingMatches = sortUmbMatchesChronologically(upcomingRaw) as Array<
    UmbMatch & { tournamentTitle: string }
  >;
  const recentMatches = (
    sortUmbMatchesChronologically(recentRaw) as Array<UmbMatch & { tournamentTitle: string }>
  )
    .reverse()
    .slice(0, 25);

  const tournamentsPlayed = [...appearedGameNos]
    .map((gno) => tournamentByGameNo.get(gno))
    .filter((t): t is UmbTournament => Boolean(t))
    .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.gameNo - a.gameNo);

  const reachable = rankings.reachable || catalog.reachable || anyEventOk;

  return {
    reachable,
    playerNo,
    photoUrl: livePhoto,
    worldRank: rankRow?.pos ?? null,
    worldPoints: rankRow?.points ?? null,
    recentMatches,
    upcomingMatches,
    tournamentsPlayed,
  };
}

/**
 * Detailed UMB player profile: career totals from `players.json`, live WorldPlayers
 * ranking, PBA cross-tour code, upcoming active-event matches, and recent results.
 */
export async function getUmbPlayerProfile(playerNo: number): Promise<UmbPlayerProfile | null> {
  const hero = getUmbPlayerHero(playerNo);
  if (!hero) return null;

  const details = await getUmbPlayerDetails(playerNo);
  if (!details) return null;

  return {
    reachable: details.reachable,
    player: {
      ...hero,
      photoUrl: details.photoUrl,
      worldRank: details.worldRank,
      worldPoints: details.worldPoints,
    },
    recentMatches: details.recentMatches,
    upcomingMatches: details.upcomingMatches,
    tournamentsPlayed: details.tournamentsPlayed,
  };
}

// ---------------------------------------------------------------------------
// 8. PBA <-> UMB Player Presence Bridge (`/players/[memCode]`)
// ---------------------------------------------------------------------------

interface PlayerMatchBucket {
  playerNo: number;
  iso2: string | null;
  matches: UmbMatch[];
}

type BridgeEvent = { tournament: UmbTournament; matches: UmbMatch[] };

class PartialBridge extends Error {
  events: BridgeEvent[];
  constructor(events: BridgeEvent[]) {
    super("Incomplete UMB events");
    this.events = events;
  }
}

interface RecentMatchesIndex {
  expiresAt: number;
  byHangul: Map<string, PlayerMatchBucket[]>;
  byLatinKey: Map<string, PlayerMatchBucket[]>;
}

let recentMatchesCache: RecentMatchesIndex | null = null;
let recentMatchesInFlight: Promise<RecentMatchesIndex> | null = null;

function pushBucketMatch(
  index: Map<string, PlayerMatchBucket[]>,
  key: string,
  playerNo: number,
  iso2: string | null,
  match: UmbMatch,
): void {
  if (!key) return;
  let buckets = index.get(key);
  if (!buckets) {
    buckets = [];
    index.set(key, buckets);
  }
  let bucket = buckets.find((b) => b.playerNo === playerNo && b.iso2 === iso2);
  if (!bucket) {
    bucket = { playerNo, iso2, matches: [] };
    buckets.push(bucket);
  }
  if (!bucket.matches.some((m) => m.matchNo === match.matchNo)) {
    bucket.matches.push(match);
  }
}

async function getRecentUmbMatchesIndex(): Promise<RecentMatchesIndex> {
  const now = Date.now();
  if (recentMatchesCache && recentMatchesCache.expiresAt > now) {
    return recentMatchesCache;
  }
  if (recentMatchesInFlight) return recentMatchesInFlight;

  recentMatchesInFlight = (async () => {
    const byHangul = new Map<string, PlayerMatchBucket[]>();
    const byLatinKey = new Map<string, PlayerMatchBucket[]>();

    const catalog = await getUmbTournaments();
    if (!catalog.reachable || catalog.tournaments.length === 0) {
      return { expiresAt: now + 60_000, byHangul, byLatinKey };
    }

    // Prioritize World Cups ("01") and World Championships ("02"), falling back to latest UMB events.
    const majorEvents = catalog.tournaments.filter(
      (t) => t.eventCode === "01" || t.eventCode === "02",
    );
    const selected = (
      majorEvents.length >= RECENT_BRIDGE_TOURNAMENT_COUNT ? majorEvents : catalog.tournaments
    ).slice(0, RECENT_BRIDGE_TOURNAMENT_COUNT);

    // Keep one copy of each match. Rebuild the name maps locally without storing duplicate rows.
    const eventKey = selected.map(t => [t.gameNo, t.status]);
    let partial = false;
    const { value: perEvent, fetchedAt } = await runWithPersistentCache(
      ["umb-bridge-v1", JSON.stringify(eventKey)], 900, async () => {
        const results = await Promise.allSettled(selected.map(async tournament => {
          const matches = await fetchTournamentMatchesParsed(tournament.gameNo, {
            isFinished: tournament.status.toUpperCase() === "FINISHED",
          });
          if (!matches) throw new Error("Incomplete UMB event");
          return { tournament, matches };
        }));
        const events = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
        // Throw through both persistent caches so only complete snapshots are published.
        if (events.length !== selected.length) throw new PartialBridge(events);
        return events;
      },
    ).catch(error => {
      if (!(error instanceof PartialBridge)) throw error;
      partial = true;
      return { value: error.events, fetchedAt: Date.now() };
    });

    for (const { tournament, matches } of perEvent) {
      for (const match of matches) {
        const enriched: UmbMatch = {
          ...match,
          titleEn: match.titleEn ?? tournament.titleEn,
          titleKo: match.titleKo ?? tournament.titleKo,
        };
        for (const p of match.players) {
          const iso2 = normalizeCountryToIso2(p.nationality);
          if (p.nameKo) {
            const koKey = normalizeCaromName(p.nameKo).replace(/\s+/g, "");
            pushBucketMatch(byHangul, koKey, p.playerNo, iso2, enriched);
          }
          if (p.nameEn) {
            for (const key of caromLatinKeys(p.nameEn)) {
              pushBucketMatch(byLatinKey, key, p.playerNo, iso2, enriched);
            }
          }
        }
      }
    }

    const built: RecentMatchesIndex = {
      expiresAt: fetchedAt + (partial ? 60_000 : 900_000),
      byHangul,
      byLatinKey,
    };
    recentMatchesCache = built;
    return built;
  })().finally(() => {
    recentMatchesInFlight = null;
  });

  return recentMatchesInFlight;
}

function pickRankingMatch(
  candidates: UmbRankingRow[],
  targetIso2: string | null,
): UmbRankingRow | null {
  if (candidates.length === 0) return null;
  const deduped = new Map<number, UmbRankingRow>();
  for (const row of candidates) deduped.set(row.pos, row);
  const unique = [...deduped.values()].sort((a, b) => a.pos - b.pos);

  if (targetIso2) {
    const byNation = unique.filter((r) => normalizeCountryToIso2(r.federation) === targetIso2);
    if (byNation.length === 1) return byNation[0];
    if (byNation.length > 1) return byNation[0];
    // Name exists in rankings under a different federation only — avoid false cross-country match.
    return null;
  }

  return unique.length === 1 ? unique[0] : null;
}

function pickRecentBuckets(
  buckets: PlayerMatchBucket[],
  targetIso2: string | null,
): PlayerMatchBucket | null {
  if (buckets.length === 0) return null;
  const filtered = targetIso2
    ? buckets.filter((b) => !b.iso2 || b.iso2 === targetIso2)
    : buckets;
  if (filtered.length === 0) return null;

  // Prefer bucket with most matches (same player across multiple recent UMB tournaments).
  const byPlayerNo = new Map<number, PlayerMatchBucket>();
  for (const b of filtered) {
    const existing = byPlayerNo.get(b.playerNo);
    if (!existing) {
      byPlayerNo.set(b.playerNo, { ...b, matches: [...b.matches] });
    } else {
      for (const m of b.matches) {
        if (!existing.matches.some((x) => x.matchNo === m.matchNo)) {
          existing.matches.push(m);
        }
      }
    }
  }
  const merged = [...byPlayerNo.values()].sort((a, b) => b.matches.length - a.matches.length);
  return merged[0] ?? null;
}

/**
 * Resolves a PBA player's UMB presence (current UMB WorldPlayers ranking + recent SOOP UMB matches).
 * Returns `null` cleanly when offline or when no UMB presence is found.
 */
export async function findUmbPresenceForPbaPlayer(opts: {
  nameKo?: string | null;
  nameEn?: string | null;
  nation?: string | null;
}): Promise<UmbPlayerBridge | null> {
  if (isUmbOffline()) return null;
  const nameKo = opts.nameKo?.trim() || null;
  const nameEn = opts.nameEn?.trim() || findPbaEnglishNameByKorean(nameKo);
  if (!nameKo && !nameEn) return null;

  const targetIso2 = normalizeCountryToIso2(opts.nation);

  const [rankings, recentIdx] = await Promise.all([
    getUmbRankings(),
    getRecentUmbMatchesIndex().catch((): RecentMatchesIndex => ({
      expiresAt: 0, byHangul: new Map(), byLatinKey: new Map(),
    })),
  ]);

  let umbRanking: UmbRankingRow | null = null;
  if (rankings.reachable && rankingsCache && nameEn) {
    const hits: UmbRankingRow[] = [];
    for (const key of caromLatinKeys(nameEn)) {
      const matched = rankingsCache.byLatinKey.get(key);
      if (matched) hits.push(...matched);
    }
    umbRanking = pickRankingMatch(hits, targetIso2);
  }

  let matchedBucket: PlayerMatchBucket | null = null;
  if (nameKo) {
    const koKey = normalizeCaromName(nameKo).replace(/\s+/g, "");
    const koHits = recentIdx.byHangul.get(koKey);
    if (koHits && koHits.length > 0) {
      matchedBucket = pickRecentBuckets(koHits, targetIso2);
    }
  }
  if (!matchedBucket && nameEn) {
    const latinHits: PlayerMatchBucket[] = [];
    for (const key of caromLatinKeys(nameEn)) {
      const hits = recentIdx.byLatinKey.get(key);
      if (hits) latinHits.push(...hits);
    }
    if (latinHits.length > 0) {
      matchedBucket = pickRecentBuckets(latinHits, targetIso2);
    }
  }

  const indexedPlayer = findUmbPlayerInIndex({
    nameKo,
    nameEn,
    federation: opts.nation,
  });

  const recentMatches = matchedBucket
    ? [...matchedBucket.matches]
        .sort((a, b) => b.datetime.localeCompare(a.datetime))
        .slice(0, MAX_BRIDGE_MATCHES)
    : [];

  if (!umbRanking && recentMatches.length === 0 && !indexedPlayer) {
    return null;
  }

  const pbaMemCode = matchPbaPlayerCode({ nameKo, nameEn });
  const pbaNameKo = nameKo ?? findPbaKoreanNameByCode(pbaMemCode);

  return {
    pbaNameKo,
    pbaMemCode,
    umbRanking,
    umbPlayerNo:
      matchedBucket?.playerNo ?? umbRanking?.playerNo ?? indexedPlayer?.playerNo ?? null,
    recentMatches,
  };
}
