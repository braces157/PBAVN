import { keepAlive } from "../background";
import { fetchUmbJson, isUmbOffline, SOOP_ORIGIN } from "./http";
import { parseSoopGames } from "./soop-parse";
import type { UmbTournament } from "./types";

const TOURNAMENTS_FRESH_MS = 120_000;
const TOURNAMENTS_STALE_MS = 30 * 60 * 1000;

interface TournamentsCacheEntry {
  generation: number;
  tournaments: UmbTournament[];
  byGameNo: Map<number, UmbTournament>;
  freshUntil: number;
  staleUntil: number;
}

let nextGeneration = 0;
let tournamentsCache: TournamentsCacheEntry | null = null;
let tournamentsInFlight: Promise<{ reachable: boolean; tournaments: UmbTournament[] }> | null =
  null;
let tournamentsRefreshInFlight: Promise<void> | null = null;

function storeTournamentsCache(tournaments: UmbTournament[], generation: number): void {
  const now = Date.now();
  tournamentsCache = {
    generation,
    tournaments,
    byGameNo: new Map(tournaments.map((t) => [t.gameNo, t])),
    freshUntil: now + TOURNAMENTS_FRESH_MS,
    staleUntil: now + TOURNAMENTS_STALE_MS,
  };
}

export function getCachedTournamentSync(gameNo: number): UmbTournament | null {
  if (!tournamentsCache) return null;
  if (Date.now() >= tournamentsCache.staleUntil) return null;
  return tournamentsCache.byGameNo.get(gameNo) ?? null;
}

export function getCachedActiveTournament(): UmbTournament | null {
  if (!tournamentsCache || Date.now() >= tournamentsCache.staleUntil) return null;
  return tournamentsCache.tournaments.find(t => t.status.toUpperCase() === "PLAYING") ?? null;
}

async function loadTournamentsFromUpstream(fresh: boolean): Promise<{
  reachable: boolean;
  tournaments: UmbTournament[];
}> {
  const generation = ++nextGeneration;
  const raw = await fetchUmbJson(`${SOOP_ORIGIN}/api/games`, {
    revalidate: fresh ? 0 : 300,
    staleGraceSeconds: 0,
    timeoutMs: 8_000,
  });
  if (tournamentsCache && tournamentsCache.generation > generation && Date.now() < tournamentsCache.staleUntil) {
    return { reachable: true, tournaments: tournamentsCache.tournaments };
  }
  if (raw === null) {
    return { reachable: false, tournaments: [] };
  }
  const tournaments = parseSoopGames(raw);
  storeTournamentsCache(tournaments, generation);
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
