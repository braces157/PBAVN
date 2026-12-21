import type { RawPlayer, RawRankingRow } from "@/lib/pba/types";
import playerCodesJson from "@/lib/pba/data/player-codes.json";
import playerNamesJson from "@/lib/pba/data/player-names.json";
import { getUmbPlayerIndex } from "@/lib/umb/player-index";
import { normalizeCountryToIso2 } from "@/lib/umb/player-bridge";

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

let cachedUmbPlayers: UmbSearchPlayer[] | null = null;
let cachedLocalFallbackJson: string | null = null;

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

export function getUmbSearchPlayers(): UmbSearchPlayer[] {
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

export function getLocalFallbackJson(): string {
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

export function projectDirectory(list: RawPlayer[], boards: RawRankingRow[][]): IndexRow[] {
  const rankByCode = new Map<string, number>();
  for (const board of boards) {
    board.forEach((row, idx) => {
      if (row.MemCode && !rankByCode.has(row.MemCode)) {
        rankByCode.set(row.MemCode, row.Rank || idx + 1);
      }
    });
  }

  return list
    .filter((player) => player.MemCode?.trim() && (player.PlayerNameEN?.trim() || player.PlayerNameKO?.trim()))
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
