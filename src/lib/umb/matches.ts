import { keepAlive } from "../background";
import { getCachedTournamentSync, getUmbTournaments } from "./catalog";
import { fetchUmbJson, isUmbOffline, runWithPersistentCache, SOOP_ORIGIN } from "./http";
import { soopMatchList } from "./json-parse";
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

interface MatchRead {
  reachable: boolean;
  matches: UmbMatch[];
}

interface MatchEntry extends MatchRead {
  status: string;
  freshUntil: number;
  staleUntil: number;
}

const cache = new Map<number, MatchEntry>();
const inFlight = new Map<number, { status: string; fresh: boolean; result: Promise<MatchRead> }>();

function currentStatus(gameNo: number): string {
  return getCachedTournamentSync(gameNo)?.status.toUpperCase() ?? "UNKNOWN";
}

function storeMatches(gameNo: number, entry: MatchEntry): void {
  cache.delete(gameNo);
  const now = Date.now();
  for (const [id, cached] of cache) {
    if (cached.staleUntil <= now) cache.delete(id);
  }
  cache.set(gameNo, entry);
  if (cache.size > PARSED_MATCHES_CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

async function loadMatches(gameNo: number, status: string, bypassArchive: boolean): Promise<MatchEntry> {
  const finished = status === "FINISHED";
  const ttl = finished ? FINISHED_MATCHES_TTL_SEC : PLAYING_MATCHES_TTL_SEC;
  const grace = finished ? FINISHED_MATCHES_STALE_MS : PLAYING_MATCHES_STALE_MS;
  const load = async () => {
    // Cache only validated parsed rows. A raw archive must never shadow a changed status.
    const raw = await fetchUmbJson(`${SOOP_ORIGIN}/api/game/${gameNo}/matches`, {
      revalidate: 0,
      timeoutMs: 8_000,
    });
    const rows = soopMatchList(raw);
    const matches = parseSoopMatches(rows);
    if (!rows || matches.length !== rows.length || (finished && currentStatus(gameNo) !== status)) {
      throw new Error(`UMB_MATCHES_UNAVAILABLE_${gameNo}`);
    }
    return sortUmbMatchesChronologically(matches);
  };
  const direct = async () => ({ value: await load(), fetchedAt: Date.now() });
  let feed = finished && !bypassArchive
    ? await runWithPersistentCache(["umb-finished-matches-v2", String(gameNo)], ttl, load)
    : await direct();
  if (!Number.isFinite(feed.fetchedAt) || feed.fetchedAt + ttl * 1000 + grace <= Date.now()) {
    feed = await direct();
  }
  const freshUntil = feed.fetchedAt + ttl * 1000;
  return { status, matches: feed.value, reachable: true, freshUntil, staleUntil: freshUntil + grace };
}

export async function fetchTournamentMatchesParsed(
  gameNo: number,
  fresh = false,
): Promise<MatchRead> {
  if (!Number.isInteger(gameNo) || gameNo <= 0 || isUmbOffline()) {
    return { reachable: false, matches: [] };
  }

  const status = currentStatus(gameNo);
  const hit = cache.get(gameNo);
  const compatible = hit?.status === status;
  const now = Date.now();
  if (!fresh && compatible && now < hit.staleUntil &&
      (now < hit.freshUntil || status === "FINISHED")) {
    cache.delete(gameNo);
    cache.set(gameNo, hit);
    if (now >= hit.freshUntil) keepAlive(fetchTournamentMatchesParsed(gameNo, true));
    return hit;
  }

  const pending = inFlight.get(gameNo);
  if (pending?.status === status && (!fresh || pending.fresh)) return pending.result;
  const changed = (hit && !compatible) || (pending && pending.status !== status);
  const result: Promise<MatchRead> = (async () => {
    // Let the previous status release the shared HTTP flight before forcing a new read.
    if (changed && pending) await pending.result;
    return loadMatches(gameNo, status, fresh || !!changed);
  })().then(entry => {
    if (inFlight.get(gameNo)?.result === result && currentStatus(gameNo) === status) {
      storeMatches(gameNo, entry);
    }
    return entry;
  }).catch(() => {
    const fallback = cache.get(gameNo);
    if (fallback?.status === status && Date.now() < fallback.staleUntil) {
      if (inFlight.get(gameNo)?.result === result) {
        cache.set(gameNo, { ...fallback, reachable: false });
      }
      return { reachable: false, matches: fallback.matches };
    }
    return { reachable: false, matches: [] };
  }).finally(() => {
    if (inFlight.get(gameNo)?.result === result) inFlight.delete(gameNo);
  });

  inFlight.set(gameNo, { status, fresh, result });
  return result;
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
  const catalog = await getUmbTournaments({ fresh });
  const tournament = catalog.tournaments.find(t => t.gameNo === gameNo) ?? null;
  const read = await fetchTournamentMatchesParsed(gameNo, fresh);
  return {
    reachable: catalog.reachable && read.reachable,
    tournament,
    matches: attachTournamentTitles(read.matches, tournament),
  };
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
