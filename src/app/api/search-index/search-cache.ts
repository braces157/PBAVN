import { unstable_cache } from "next/cache";
import { keepAlive } from "@/lib/background";
import { getPlayerDirectory, getRanking } from "@/lib/pba/api";
import { getRequestFailures, trackFailures } from "@/lib/pba/failures";
import { getCurrentSeason } from "@/lib/pba/service";
import { getUmbSearchPlayers, projectDirectory } from "./search-projection";

const INDEX_FRESH_MS = 30 * 60 * 1000;
const INDEX_STALE_MS = 24 * 60 * 60 * 1000;
const COLD_RACE_BUDGET_MS = 1_000;

let cachedBody: { json: string; freshUntil: number; staleUntil: number } | null = null;
let inFlightRefresh: Promise<string | null> | null = null;

// Rankings are optional enrichment. Track directory failures independently.
async function loadDirectory() {
  return trackFailures(async () => {
    const list = await getPlayerDirectory();
    if (!list.length || getRequestFailures().length) throw new Error("Unavailable PBA directory");
    return list;
  });
}

async function fetchFullPbaRows() {
  const season = await getCurrentSeason();
  const [list, pbaRanks, lpbaRanks, dreamRanks] = await Promise.all([
    loadDirectory(),
    getRanking({ kind: "prize", leagueCode: "PBA1", season: season.SeasonCode }).catch(() => []),
    getRanking({ kind: "prize", leagueCode: "LPBA1", season: season.SeasonCode }).catch(() => []),
    getRanking({ kind: "prize", leagueCode: "PBA2", season: season.SeasonCode }).catch(() => []),
  ]);

  const rows = projectDirectory(list, [pbaRanks, lpbaRanks, dreamRanks]);
  if (rows.length !== list.length) throw new Error("Incomplete PBA directory");
  return rows;
}

const getCachedFullPbaRows = unstable_cache(
  fetchFullPbaRows,
  ["pba-search-index-rows-v2"],
  { revalidate: 3600 },
);

function triggerFullRefresh(): Promise<string | null> {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = (async () => {
    try {
      const rows = await getCachedFullPbaRows();
      if (rows.length === 0) return null;
      const json = JSON.stringify({ rows, umbPlayers: getUmbSearchPlayers() });
      const now = Date.now();
      cachedBody = {
        json,
        freshUntil: now + INDEX_FRESH_MS,
        staleUntil: now + INDEX_FRESH_MS + INDEX_STALE_MS,
      };
      return json;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();
  return inFlightRefresh;
}

export async function getSearchIndex(): Promise<string | null> {
  const now = Date.now();
  if (cachedBody && cachedBody.staleUntil > now) {
    if (cachedBody.freshUntil <= now) keepAlive(triggerFullRefresh());
    return cachedBody.json;
  }
  if (process.env.PBA_OFFLINE === "1") return null;

  // Serve local data after the cold-start budget while the shared refresh continues.
  const refresh = triggerFullRefresh();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      keepAlive(refresh);
      resolve(null);
    }, COLD_RACE_BUDGET_MS);
  });
  try {
    return await Promise.race([refresh, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
