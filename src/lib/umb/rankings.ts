import { keepAlive } from "../background";
import { fetchUmbText, isUmbOffline, runWithPersistentCache, UMB_ORIGIN } from "./http";
import { caromLatinKeys, normalizeCountryToIso2 } from "./player-identity";
import { findUmbPlayerInIndex } from "./player-index";
import { parseUmbRankings } from "./ranking-parse";
import type { UmbRankingRow, UmbRankingsData } from "./types";

const RANKINGS_TTL_SEC = 3_600;
const RANKINGS_FRESH_MS = 60 * 60 * 1000;
const RANKINGS_STALE_MS = 24 * 60 * 60 * 1000;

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

export function rankingIndex(data: UmbRankingsData) {
  return rankingsCache?.data === data ? rankingsCache : indexRankingRows(data.rows);
}

export function rankingByName(
  data: UmbRankingsData,
  name: string,
  targetIso2: string | null,
): UmbRankingRow | null {
  const { byLatinKey } = rankingIndex(data);
  const candidates = caromLatinKeys(name).flatMap(key => byLatinKey.get(key) ?? []);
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
