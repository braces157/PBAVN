import { getUmbTournaments } from "./catalog";
import { isUmbOffline, runWithPersistentCache } from "./http";
import { fetchTournamentMatchesParsed } from "./matches";
import { findPbaEnglishNameByKorean, findPbaKoreanNameByCode, matchPbaPlayerCode } from "./player-bridge";
import { caromLatinKeys, normalizeCaromName, normalizeCountryToIso2 } from "./player-identity";
import { findUmbPlayerInIndex } from "./player-index";
import { getUmbRankings, rankingByName } from "./rankings";
import type { UmbMatch, UmbPlayerBridge, UmbTournament } from "./types";

const RECENT_BRIDGE_TOURNAMENT_COUNT = 5;
const MAX_BRIDGE_MATCHES = 10;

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

  const umbRanking = nameEn ? rankingByName(rankings, nameEn, targetIso2) : null;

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
