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
  generation: number;
  feed: UmbLiveFeed;
  freshUntil: number;
  staleUntil: number;
}

const liveFeedCache = new Map<string, LiveFeedCacheEntry>();
const liveFeedInFlight = new Map<string, Promise<UmbLiveFeed>>();

let nextGeneration = 0;
let latestTournament: { generation: number; gameNo: number | null } | null = null;

function storeLiveFeedCache(variantKey: string, entry: LiveFeedCacheEntry): void {
  const gameNo = entry.feed.activeTournament?.gameNo ?? null;
  if (
    variantKey === "s1-c1" &&
    latestTournament &&
    entry.generation < latestTournament.generation &&
    gameNo !== latestTournament.gameNo
  ) {
    return;
  }
  const previous = liveFeedCache.get(variantKey);
  if (!previous || previous.generation < entry.generation) liveFeedCache.set(variantKey, entry);
  if (!latestTournament || latestTournament.generation < entry.generation) {
    latestTournament = { generation: entry.generation, gameNo };
  }
}

async function buildUmbLiveFeed(params: {
  includeSchedule: boolean;
  includeCuesco: boolean;
  freshAll: boolean;
}): Promise<UmbLiveFeed> {
  const { includeSchedule, includeCuesco, freshAll } = params;
  const fetchedAt = new Date().toISOString();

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

  // Tournament requests need only the catalog and can overlap both match feeds.
  const catalog = await gamesPromise;
  const tournaments = catalog.tournaments;
  const umbGameNos = new Set(tournaments.map((t) => t.gameNo));
  const activeTournament =
    tournaments.find((t) => t.status.toUpperCase() === "PLAYING") ?? null;

  const activeMatchesPromise =
    activeTournament && (includeSchedule || includeCuesco)
      ? fetchTournamentMatchesParsed(activeTournament.gameNo, freshAll)
      : Promise.resolve(null);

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
            p.playerNo > 0
              ? freshLive.players.find((x) => x.playerNo === p.playerNo)
              : freshLive.players[idx] && freshLive.players[idx].playerNo <= 0
                ? freshLive.players[idx]
                : undefined;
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
      ? overlayOfficialLive(attachTournamentTitles(activeMatchesRaw.matches, activeTournament))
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
    catalog.reachable &&
    liveRaw !== null &&
    (!includeSchedule || todayRaw !== null) &&
    (activeMatchesRaw?.reachable ?? true);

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

  const hit = liveFeedCache.get(variantKey);
  if (!fresh && hit && Date.now() < hit.freshUntil) return hit.feed;

  const flightKey = fresh ? `fresh:${variantKey}` : variantKey;
  const existingFlight = liveFeedInFlight.get(flightKey);
  if (existingFlight) return existingFlight;

  const generation = ++nextGeneration;
  const flight = buildUmbLiveFeed({
    includeSchedule,
    includeCuesco,
    freshAll: fresh,
  })
    .then((feed) => {
      if (!feed.reachable) {
        const fallback = liveFeedCache.get(variantKey);
        if (fallback && Date.now() < fallback.staleUntil &&
            (!feed.activeTournament || feed.activeTournament.gameNo === fallback.feed.activeTournament?.gameNo)) {
          return { ...fallback.feed, reachable: false };
        }
        return feed;
      }
      const freshUntil = Date.now() + LIVE_FEED_FRESH_MS;
      const entry = { generation, feed, freshUntil, staleUntil: freshUntil + LIVE_FEED_STALE_MS };
      storeLiveFeedCache(variantKey, entry);
      if (variantKey === "s1-c1") {
        storeLiveFeedCache("s0-c1", {
          ...entry,
          feed: { ...feed, todayMatches: [], scheduleMatches: [] },
        });
      } else if (variantKey === "s0-c1") {
        const cachedFull = liveFeedCache.get("s1-c1");
        if (
          cachedFull &&
          cachedFull.generation < entry.generation &&
          cachedFull.feed.activeTournament?.gameNo !== feed.activeTournament?.gameNo
        ) {
          liveFeedCache.delete("s1-c1");
        }
      }
      return feed;
    })
    .finally(() => {
      liveFeedInFlight.delete(flightKey);
    });

  liveFeedInFlight.set(flightKey, flight);
  return flight;
}
