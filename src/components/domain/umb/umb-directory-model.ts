import { federationLabel, matchesSearchTokens, umbFlagCode, unpackUmbPhotoUrl } from "./umb-format.ts";

export type UmbPlayerDirectoryTuple = [
  playerNo: number,
  nameEn: string,
  nameKo: string,
  nationality: string,
  photo: string | null,
  matches: number,
  wins: number,
  losses: number,
  draws: number,
  average: number | null,
  bestHighRun: number,
  eventsCount: number,
  worldRank: number | null,
  worldPoints: number | null,
  pbaMemCode: string | null,
];

export interface DirectoryPlayer {
  playerNo: number;
  nameEn: string;
  nameKo: string;
  nationality: string;
  photoUrl: string | null;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  average: number | null;
  bestHighRun: number;
  eventsCount: number;
  worldRank: number | null;
  worldPoints: number | null;
  pbaMemCode: string | null;
}

export type SortKey = "rank" | "avg" | "hr" | "matches" | "wins";
export type SortDir = "asc" | "desc";

const SECONDARY_COUNTRIES = ["TR", "BE", "NL", "ES", "EG", "DE", "FR", "IT", "JP", "CO"] as const;
const VALID_SORTS = new Set<SortKey>(["rank", "avg", "hr", "matches", "wins"]);

export function displayNameOf(p: DirectoryPlayer): string {
  return (p.nameEn || p.nameKo || `Player #${p.playerNo}`).trim();
}

export function parseUrlParams(sp: URLSearchParams) {
  const rawCountry = sp.get("country");
  const normCountry = rawCountry ? umbFlagCode(rawCountry) : "";
  const country = normCountry && /^[A-Z]{2}$/.test(normCountry) ? normCountry : "ALL";
  const query = sp.get("q")?.trim() ?? "";
  const rawSort = (sp.get("sort")?.trim().toLowerCase() ?? "") as SortKey;
  const sortKey: SortKey = VALID_SORTS.has(rawSort) ? rawSort : "rank";
  const sortDir: SortDir = sortKey === "rank" ? "asc" : "desc";
  const rawCrossover = sp.get("crossover")?.trim().toLowerCase() ?? "";
  const pbaOnly = rawCrossover === "1" || rawCrossover === "true";
  return { country, query, sortKey, sortDir, pbaOnly };
}

export type DirectoryFilters = ReturnType<typeof parseUrlParams>;

export function decodeDirectoryPlayer(r: UmbPlayerDirectoryTuple): DirectoryPlayer {
  return {
    playerNo: r[0],
    nameEn: r[1],
    nameKo: r[2],
    nationality: r[3],
    photoUrl: unpackUmbPhotoUrl(r[4]),
    matches: r[5],
    wins: r[6],
    losses: r[7],
    draws: r[8],
    average: r[9],
    bestHighRun: r[10],
    eventsCount: r[11],
    worldRank: r[12],
    worldPoints: r[13],
    pbaMemCode: r[14],
  };
}

export function directoryOptions(players: DirectoryPlayer[]) {
  const countryCounts = new Map<string, number>();
  let crossoverCount = 0;
  for (const player of players) {
    if (player.pbaMemCode) crossoverCount++;
    const code = umbFlagCode(player.nationality);
    if (code) countryCounts.set(code, (countryCounts.get(code) ?? 0) + 1);
  }
  const allCountries = [...countryCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const quickSecondary = SECONDARY_COUNTRIES.filter((code) => countryCounts.has(code));
  return { countryCounts, allCountries, quickSecondary, crossoverCount };
}

export function directoryResults(
  players: DirectoryPlayer[],
  { query, country, pbaOnly, sortKey, sortDir }: DirectoryFilters,
) {
  const q = query.trim();
  const filtered = players.filter((p) => {
    const iso2 = umbFlagCode(p.nationality);
    if (country !== "ALL" && iso2 !== country) return false;
    if (pbaOnly && !p.pbaMemCode) return false;
    if (q) {
      const hay = [
        p.nameEn,
        p.nameKo,
        p.nationality,
        iso2,
        federationLabel(iso2),
        String(p.playerNo),
      ]
        .filter(Boolean)
        .join(" ");
      if (!matchesSearchTokens(hay, q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    let cmp = 0;
    if (sortKey === "rank") {
      const ra = a.worldRank ?? Number.MAX_SAFE_INTEGER;
      const rb = b.worldRank ?? Number.MAX_SAFE_INTEGER;
      cmp = ra - rb;
      if (cmp === 0) cmp = (b.average ?? -1) - (a.average ?? -1);
    } else if (sortKey === "avg") {
      // Require a baseline sample only on tie; always keep null averages last
      const aa = a.average ?? -1;
      const ab = b.average ?? -1;
      cmp = aa - ab;
    } else if (sortKey === "hr") {
      cmp = a.bestHighRun - b.bestHighRun;
    } else if (sortKey === "matches") {
      cmp = a.matches - b.matches;
    } else if (sortKey === "wins") {
      cmp = a.wins - b.wins;
    }
    if (cmp === 0) cmp = b.matches - a.matches;
    if (cmp === 0) cmp = displayNameOf(a).localeCompare(displayNameOf(b));
    return sortDir === "asc" ? cmp : -cmp;
  });
}

export function paginate<T>(rows: T[], requestedPage: number, pageSize: number) {
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.max(1, Math.min(requestedPage, pageCount));
  const start = (page - 1) * pageSize;
  return { page, pageCount, start, visible: rows.slice(start, start + pageSize) };
}
