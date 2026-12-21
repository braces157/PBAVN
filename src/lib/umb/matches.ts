import { keepAlive } from "../background";
import { getCachedTournamentSync, getUmbTournaments } from "./catalog";
import { fetchUmbJson, isUmbOffline, runWithPersistentCache, SOOP_ORIGIN } from "./http";
import { parseSoopMatches, parseSoopMatchRecord, sortUmbMatchesChronologically } from "./soop-parse";
import type { UmbMatch, UmbMatchRecord, UmbTournament } from "./types";

const FINISHED_MATCHES_TTL_SEC = 86_400; // 24 hours
const FINISHED_MATCHES_STALE_MS = 72 * 60 * 60 * 1000;
const PLAYING_MATCHES_TTL_SEC = 15;
const PLAYING_MATCHES_STALE_MS = 90 * 1000;
const PARSED_MATCHES_CACHE_LIMIT = 60;

export function attachTournamentTitles(matches: UmbMatch[], tournament: UmbTournament | null): UmbMatch[] {
  if (!tournament) return matches;
  return matches.map((m) => ({
    ...m,
    titleEn: m.titleEn ?? tournament.titleEn,
    titleKo: m.titleKo ?? tournament.titleKo,
  }));
}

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

export async function fetchTournamentMatchesParsed(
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
      revalidate: 0,
      timeoutMs: 8_000,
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
