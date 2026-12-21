import {
  CUESCO_SCORE_ORIGIN,
  CUESCO_TABLES_ORIGIN,
  CUESCO_WEB_ORIGIN,
  fetchUmbJson,
  fetchUmbText,
  isUmbOffline,
} from "./http";
import {
  type CuescoRedisSnapshot,
  type CuescoTableRef,
  mergeCuescoTableWithRedis,
  parseCuescoLiveScoreIframes,
  parseCuescoRedisSnapshot,
  parseCuescoWebtables,
} from "./cuesco-parse";
import type { UmbLiveTable } from "./types";

const MAX_REDIS_TABLES = 16;
const CUESCO_REFS_TTL_SEC = 120;
const CUESCO_REFS_STALE_SEC = 300;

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

export interface CuescoRawEnrichedResult {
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
export async function fetchCuescoRawEnrichedTables(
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
