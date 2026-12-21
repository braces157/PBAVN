import { keepAlive } from "../background";
import { isUmbOffline, runWithPersistentCache, SOOP_ORIGIN } from "./http";
import { soopGameList } from "./json-parse";
import { parseSoopGames } from "./soop-parse";
import { readUmbResponse } from "./transport";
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
type Catalog = { reachable: boolean; tournaments: UmbTournament[] };
const inFlight = new Map<boolean, Promise<Catalog>>();

function readCatalog(fresh: boolean): Promise<Catalog> {
  const pending = inFlight.get(fresh);
  if (pending) return pending;
  const result = loadTournamentsFromUpstream(fresh).finally(() => inFlight.delete(fresh));
  inFlight.set(fresh, result);
  return result;
}

function storeTournamentsCache(tournaments: UmbTournament[], generation: number, fetchedAt: number): void {
  tournamentsCache = {
    generation,
    tournaments,
    byGameNo: new Map(tournaments.map((t) => [t.gameNo, t])),
    freshUntil: fetchedAt + TOURNAMENTS_FRESH_MS,
    staleUntil: fetchedAt + TOURNAMENTS_STALE_MS,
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

async function loadTournamentsFromUpstream(fresh: boolean): Promise<Catalog> {
  const generation = ++nextGeneration;
  const load = async () => {
    const text = await readUmbResponse(`${SOOP_ORIGIN}/api/games`, { timeoutMs: 8_000 });
    const rows = soopGameList(JSON.parse(text));
    if (!rows) throw new Error("UMB_CATALOG_INVALID");
    if (tournamentsCache && tournamentsCache.generation > generation) {
      throw new Error("UMB_CATALOG_SUPERSEDED");
    }
    return parseSoopGames(rows);
  };
  const direct = async () => ({ value: await load(), fetchedAt: Date.now() });
  try {
    let feed = fresh ? await direct() : await runWithPersistentCache(["umb-catalog-v1"], 300, load);
    if (feed.fetchedAt + TOURNAMENTS_STALE_MS <= Date.now()) feed = await direct();
    if (!tournamentsCache || tournamentsCache.generation < generation) {
      storeTournamentsCache(feed.value, generation, feed.fetchedAt);
    }
  } catch {
    if (!tournamentsCache || Date.now() >= tournamentsCache.staleUntil) {
      return { reachable: false, tournaments: [] };
    }
    return { reachable: tournamentsCache.generation > generation, tournaments: tournamentsCache.tournaments };
  }
  return { reachable: true, tournaments: tournamentsCache?.tournaments ?? [] };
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
    if (now < tournamentsCache.staleUntil) {
      if (now >= tournamentsCache.freshUntil) keepAlive(readCatalog(true));
      return { reachable: true, tournaments: tournamentsCache.tournaments };
    }
  }
  return readCatalog(fresh);
}
