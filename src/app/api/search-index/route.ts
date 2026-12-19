import { NextResponse } from "next/server";
import { keepAlive } from "@/lib/background";
import { unstable_cache } from "next/cache";
import { getPlayerDirectory, getRanking, refreshDirectoryAfterResponse } from "@/lib/pba/api";
import { getCurrentSeason } from "@/lib/pba/service";
import { refreshSportsAfterResponse } from "@/lib/pba/sports-sync";
import playerCodesJson from "@/lib/pba/data/player-codes.json";
import playerNamesJson from "@/lib/pba/data/player-names.json";
import { getUmbPlayerIndex } from "@/lib/umb/player-index";
import { normalizeCountryToIso2 } from "@/lib/umb/player-bridge";

/**
 * A frozen, minimal index of PBA and UMB professionals for instant header search.
 *
 * The PBA directory is projected to compact fields and persisted in
 * Next's Data Cache (`unstable_cache`, 1h) plus module-level SWR (30m fresh / 24h stale),
 * paired with the zero-network local UMB player archive (~1,078 rows). On a true cold
 * cache miss, if the directory exceeds the fast race budget, an instant
 * local fallback built from committed `player-names.json` + `player-codes.json` + UMB
 * `players.json` responds immediately while the full ranked directory refreshes in
 * background so `Cmd+K` never stalls for 10 seconds.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface IndexRow {
  /** member code */
  c: string;
  /** English name */
  e: string;
  /** Korean name, empty when it repeats the English one */
  k: string;
  /** circuit code */
  l: string;
  /** prize or points rank, omitted when unranked */
  r?: number;
  /** nation code */
  n?: string;
}

interface UmbSearchPlayer {
  id: number;
  href: string;
  nameEn: string;
  nameKo: string;
  nick: string;
  nation?: string | null;
  photoUrl?: string | null;
  subtitle: string;
  matches: number;
  average?: number | null;
}

const INDEX_FRESH_MS = 30 * 60 * 1000;
const INDEX_STALE_MS = 24 * 60 * 60 * 1000;
const COLD_RACE_BUDGET_MS = 1_000;

const INDEX_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
};

const FALLBACK_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=30, s-maxage=30",
};

let cachedBody: { json: string; freshUntil: number; staleUntil: number } | null = null;
let cachedUmbPlayers: UmbSearchPlayer[] | null = null;
let cachedLocalFallbackJson: string | null = null;
let inFlightRefresh: Promise<string | null> | null = null;

function safeHttpsPhoto(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!/^https:\/\//i.test(trimmed)) return null;
  if (/\/players\/fs\.png(?:$|[?#])/i.test(trimmed)) return null;
  return trimmed;
}

function buildUmbSubtitle(avg: number | null, bestHr: number, matches: number): string {
  const parts = ["UMB"];
  if (avg !== null && Number.isFinite(avg) && avg > 0) {
    parts.push(`${avg.toFixed(3)} AVG`);
  }
  if (bestHr > 0) {
    parts.push(`HR ${bestHr}`);
  }
  if (parts.length === 1 && matches > 0) {
    parts.push(`${matches} ${matches === 1 ? "match" : "matches"}`);
  }
  return parts.join(" · ");
}

function getUmbSearchPlayers(): UmbSearchPlayer[] {
  if (cachedUmbPlayers) return cachedUmbPlayers;
  const index = getUmbPlayerIndex();
  cachedUmbPlayers = index
    .filter((player) => player.playerNo > 0 && (player.nameEn || player.nameKo || player.nick))
    .map((player) => {
      const nameEn = (player.nameEn || player.nick || player.nameKo || "").trim();
      const rawKo = (player.nameKo || "").trim();
      const rawNick = (player.nick || "").trim();
      const nation = normalizeCountryToIso2(player.nationality);
      const photoUrl = safeHttpsPhoto(player.photoUrl);
      const avg =
        player.average !== null && Number.isFinite(player.average) && player.average > 0
          ? Number(player.average.toFixed(3))
          : null;
      return {
        id: player.playerNo,
        href: `/umb/players/${player.playerNo}`,
        nameEn,
        nameKo: rawKo === nameEn ? "" : rawKo,
        nick: rawNick === nameEn ? "" : rawNick,
        ...(nation ? { nation } : {}),
        ...(photoUrl ? { photoUrl } : {}),
        subtitle: buildUmbSubtitle(avg, player.bestHighRun, player.matches),
        matches: player.matches,
        ...(avg !== null ? { average: avg } : {}),
      };
    });
  return cachedUmbPlayers;
}

function getLocalFallbackJson(): string {
  if (cachedLocalFallbackJson) return cachedLocalFallbackJson;
  const codes = playerCodesJson as Record<string, string>;
  const names = playerNamesJson as Record<string, string>;
  const seen = new Set<string>();
  const rows: IndexRow[] = [];

  for (const [koRaw, enRaw] of Object.entries(names)) {
    const ko = koRaw.trim();
    const en = (enRaw || "").trim();
    const code = codes[ko] ?? (en ? codes[en.toLowerCase()] : undefined);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const english = en || ko;
    rows.push({
      c: code,
      e: english,
      k: ko === english ? "" : ko,
      l: "",
    });
  }

  const umbPlayers = getUmbSearchPlayers();
  cachedLocalFallbackJson = JSON.stringify({ rows, umbPlayers });
  return cachedLocalFallbackJson;
}

async function fetchFullPbaRows(): Promise<IndexRow[]> {
  if (process.env.PBA_OFFLINE === "1") return [];
  const season = await getCurrentSeason();
  const [list, pbaRanks, lpbaRanks, dreamRanks] = await Promise.all([
    getPlayerDirectory(),
    getRanking({ kind: "prize", leagueCode: "PBA1", season: season.SeasonCode }).catch(() => []),
    getRanking({ kind: "prize", leagueCode: "LPBA1", season: season.SeasonCode }).catch(() => []),
    getRanking({ kind: "prize", leagueCode: "PBA2", season: season.SeasonCode }).catch(() => []),
  ]);

  const rankByCode = new Map<string, number>();
  for (const board of [pbaRanks, lpbaRanks, dreamRanks]) {
    board.forEach((row, idx) => {
      if (row.MemCode && !rankByCode.has(row.MemCode)) {
        rankByCode.set(row.MemCode, row.Rank || idx + 1);
      }
    });
  }

  return list
    .filter((player) => player.MemCode && (player.PlayerNameEN || player.PlayerNameKO))
    .map((player) => {
      const english = (player.PlayerNameEN || player.PlayerNameKO || "").trim();
      const korean = (player.PlayerNameKO || "").trim();
      const rank =
        rankByCode.get(player.MemCode) ??
        (Number(player.PrizeRank) > 0
          ? Number(player.PrizeRank)
          : Number(player.RankingPointRank) > 0
            ? Number(player.RankingPointRank)
            : 0);
      return {
        c: player.MemCode,
        e: english,
        k: korean === english ? "" : korean,
        l: player.LeagueCode || "",
        ...(rank > 0 ? { r: rank } : {}),
        ...(player.NationCode ? { n: player.NationCode } : {}),
      };
    });
}

const getCachedFullPbaRows = unstable_cache(
  fetchFullPbaRows,
  ["pba-search-index-rows-v1"],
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

function raceWithTimeout<T>(promise: Promise<T>, ms: number): Promise<{ timedOut: boolean; value?: T }> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({ timedOut: true });
      }
    }, ms);
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ timedOut: false, value });
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ timedOut: false, value: undefined });
        }
      },
    );
  });
}

export async function GET() {
  refreshDirectoryAfterResponse();
  refreshSportsAfterResponse();
  const now = Date.now();
  if (cachedBody && cachedBody.staleUntil > now) {
    if (cachedBody.freshUntil <= now) {
      keepAlive(triggerFullRefresh());
    }
    return new NextResponse(cachedBody.json, { headers: INDEX_HEADERS });
  }

  if (process.env.PBA_OFFLINE === "1") {
    return new NextResponse(getLocalFallbackJson(), { headers: FALLBACK_HEADERS });
  }

  const refresh = triggerFullRefresh();
  const raced = await raceWithTimeout(refresh, COLD_RACE_BUDGET_MS);
  if (raced.timedOut) keepAlive(refresh);
  if (!raced.timedOut && raced.value) {
    return new NextResponse(raced.value, { headers: INDEX_HEADERS });
  }

  // Instant zero-network fallback (~10ms) while the background refresh populates RAM + unstable_cache.
  return new NextResponse(getLocalFallbackJson(), { headers: FALLBACK_HEADERS });
}
