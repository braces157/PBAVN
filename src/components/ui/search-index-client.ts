import { scorePlayerMatch, squeezeSearchText } from "../../lib/player-search.ts";

export interface IndexRow {
  c: string;
  e: string;
  k: string;
  l: string;
  r?: number;
  n?: string;
}

export interface UmbSearchPlayer {
  id: number;
  href: string;
  nameEn: string;
  nameKo: string;
  nick: string;
  nation: string | null;
  photoUrl: string | null;
  subtitle: string;
  matches: number;
  average: number | null;
}

const TIER_BONUS: Record<string, number> = {
  PBA1: 28,
  LPBA1: 26,
  PBA2: 10,
  PBA3: 4,
};

export function searchPlayers(rows: IndexRow[], query: string, limit = 8): IndexRow[] {
  const needle = squeezeSearchText(query);
  const isHangul = /[가-힣]/.test(needle);
  if (needle.length < (isHangul ? 1 : 2)) return [];
  const scored: { row: IndexRow; score: number }[] = [];
  for (const row of rows) {
    const score = scorePlayerMatch(query, { en: row.e, ko: row.k, code: row.c });
    if (score > 0) {
      const tier = TIER_BONUS[row.l] ?? 0;
      const rankBoost = row.r && row.r > 0 ? Math.max(0, 32 - Math.log2(row.r + 1) * 5.2) : 0;
      scored.push({ row, score: score + tier + rankBoost - Math.min(row.e.length, 40) * 0.05 });
    }
  }
  return scored
    .sort((a, b) => b.score - a.score || (a.row.r || 9999) - (b.row.r || 9999) || a.row.e.localeCompare(b.row.e))
    .slice(0, limit)
    .map((x) => x.row);
}

export function searchUmbPlayers(players: UmbSearchPlayer[], query: string, limit: number): UmbSearchPlayer[] {
  const needle = squeezeSearchText(query);
  const isHangul = /[가-힣]/.test(needle);
  if (needle.length < (isHangul ? 1 : 2)) return [];
  const scored: { player: UmbSearchPlayer; score: number }[] = [];
  for (const player of players) {
    const score = scorePlayerMatch(query, {
      en: player.nameEn,
      ko: player.nameKo,
      nick: player.nick,
      code: String(player.id),
    });
    if (score > 0) {
      const avgBoost = player.average && player.average > 0 ? Math.min(player.average * 12, 28) : 0;
      const matchBoost = Math.min(Math.log2(player.matches + 1) * 4, 24);
      const photoBoost = player.photoUrl ? 2 : 0;
      scored.push({
        player,
        score: score + avgBoost + matchBoost + photoBoost - Math.min(player.nameEn.length, 40) * 0.05,
      });
    }
  }
  return scored
    .sort((a, b) => b.score - a.score || b.player.matches - a.player.matches || a.player.nameEn.localeCompare(b.player.nameEn))
    .slice(0, limit)
    .map((x) => x.player);
}

async function fetchIndex() {
  const res = await fetch("/api/search-index");
  if (!res.ok) throw new Error("Search index unavailable");
  const data = (await res.json()) as { rows?: IndexRow[]; umbPlayers?: UmbSearchPlayer[] };
  const pba = Array.isArray(data.rows) ? data.rows : [];
  const umb = Array.isArray(data.umbPlayers) ? data.umbPlayers : [];
  if (!pba.length && !umb.length) throw new Error("Empty search index");
  return { rows: pba, umbRows: umb };
}

let indexRequest: ReturnType<typeof fetchIndex> | null = null;

export function loadSearchIndex() {
  indexRequest ??= fetchIndex().catch((error) => {
    indexRequest = null;
    throw error;
  });
  return indexRequest;
}
