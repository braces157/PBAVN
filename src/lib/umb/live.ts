import { getUmbTournaments } from "./catalog";
import { fetchCuescoRawEnrichedTables, type CuescoRawEnrichedResult } from "./cuesco";
import { buildFallbackLiveTablesFromSoop, reconcileCuescoTableWithSoop } from "./cuesco-parse";
import { attachTournamentTitles, fetchTournamentMatchesParsed } from "./matches";
import { fetchUmbJson, isUmbOffline, SOOP_ORIGIN } from "./http";
import {
  mergeStreamsWithLiveMatches,
  parseSoopLiveStreams,
  parseSoopMatches,
  parseSoopOfficialLiveMatches,
  sortUmbMatchesChronologically,
} from "./soop-parse";
import type { UmbLiveFeed, UmbMatch } from "./types";

const LIVE_FEED_FRESH_MS = 15_000;
const LIVE_FEED_STALE_MS = 120_000;

export interface UmbLiveFeedOptions {
  fresh?: boolean;
  includeSchedule?: boolean;
  includeCuesco?: boolean;
}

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
}): Promise<UmbLiveFeed> {
  const { includeSchedule, includeCuesco, freshAll } = params;
  const fetchedAt = new Date().toISOString();

  // Kick off SOOP catalog + live streams (+ today matches if needed) immediately.
  const gamesPromise = getUmbTournaments({ fresh: freshAll });
  const livePromise = fetchUmbJson(`${SOOP_ORIGIN}/api/match/live`, {
    revalidate: 0,
    timeoutMs: 8_000,
    persistent: false,
  });
  const todayPromise = includeSchedule
    ? fetchUmbJson(`${SOOP_ORIGIN}/api/match/today`, {
        revalidate: 0,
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
      ? fetchCuescoRawEnrichedTables(activeTournament.cscNo, 0, freshAll)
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
