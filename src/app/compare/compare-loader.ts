import { getHeadToHead, getPlayerSeasonStats, getPlayerDirectory } from "@/lib/pba/api";
import { getRequestFailures, trackFailures } from "@/lib/pba/failures";
import { getCurrentSeason, getPlayerCached, getSeasonList, getRankingBoard } from "@/lib/pba/service";
import { normalizePlayer, normalizePlayerStat, statLeagueCode } from "@/lib/normalize";
import { warmInBackground } from "@/lib/pba/http";
import type { RawHeadToHead } from "@/lib/pba/types";
import { aggregateH2H } from "@/lib/pba/head-to-head";
import { isValidMemCode } from "@/lib/security";

function squeezeName(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/[^a-z0-9가-힣]/g, "");
}

const COMPARE_TIER: Record<string, number> = { PBA1: 30, LPBA1: 28, PBA2: 10, PBA3: 4 };

async function resolveCode(code?: string, query?: string): Promise<string | null> {
  if (code) return isValidMemCode(code) ? code : null;
  const term = (query ?? "").trim().slice(0, 80);
  if (!term) return null;
  const needle = squeezeName(term);
  if (!needle) return null;
  const list = await getPlayerDirectory();
  let best: { code: string; score: number } | null = null;
  for (const p of list) {
    const en = squeezeName(p.PlayerNameEN || "");
    const ko = squeezeName(p.PlayerNameKO || "");
    const family = squeezeName((p.PlayerNameEN || "").split(/\s+/).pop() ?? "");
    let score = 0;
    if (ko === needle || en === needle) score = 140;
    else if (family === needle) score = 120;
    else if (ko.startsWith(needle) || family.startsWith(needle)) score = 110;
    else if (en.startsWith(needle)) score = 90;
    else if (en.includes(needle) || ko.includes(needle)) score = 60;
    if (score > 0) {
      const rank = Number(p.PrizeRank) || Number(p.RankingPointRank) || 0;
      const total =
        score +
        (COMPARE_TIER[p.LeagueCode] ?? 0) +
        (rank > 0 ? Math.max(0, 32 - Math.log2(rank + 1) * 5.2) : 0);
      if (!best || total > best.score) best = { code: p.MemCode, score: total };
    }
  }
  return best?.code ?? null;
}

export type CompareKey = "a" | "b" | "q1" | "q2" | "season";

export async function loadComparison(params: Partial<Record<CompareKey, string>>) {
  const q1 = (params.q1 ?? "").trim();
  const q2 = (params.q2 ?? "").trim();

  return trackFailures(async () => {
    const [seasons, current, codeA, codeB] = await Promise.all([
      getSeasonList(),
      getCurrentSeason(),
      resolveCode(params.a, q1),
      resolveCode(params.b, q2),
    ]);
    const isAllSeasons = params.season === "all";
    const seasonCode = isAllSeasons
      ? current.SeasonCode
      : params.season && seasons.some((s) => s.SeasonCode === params.season)
        ? params.season
        : current.SeasonCode;
    const seasonParam = isAllSeasons ? "all" : seasonCode;

    const isSamePlayer = Boolean(codeA && codeB && codeA === codeB);

    const [rawA, rawB] = await Promise.all([
      codeA ? getPlayerCached(codeA) : null,
      codeB && !isSamePlayer ? getPlayerCached(codeB) : null,
    ]);

    const playerA = rawA ? normalizePlayer(rawA) : null;
    const playerB = isSamePlayer ? null : rawB ? normalizePlayer(rawB) : null;

    const pbaTypeA = statLeagueCode(playerA?.league ?? "PBA1");
    const pbaTypeB = statLeagueCode(playerB?.league ?? "PBA1");
    const sharedType = pbaTypeA === pbaTypeB ? pbaTypeA : null;

    const [statA, statB, h2h, pbaSuggestions, lpbaSuggestions] = await Promise.all([
      playerA && codeA ? getPlayerSeasonStats({ memCode: codeA, seasonCode, pbaType: pbaTypeA }) : null,
      playerB && codeB && !isSamePlayer
        ? getPlayerSeasonStats({ memCode: codeB, seasonCode, pbaType: pbaTypeB })
        : null,
      playerA && playerB && codeA && codeB && !isSamePlayer && sharedType
        ? isAllSeasons
          ? Promise.all(
              seasons.map((s) =>
                getHeadToHead({
                  memberCode1: codeA,
                  memberCode2: codeB,
                  seasonCode: s.SeasonCode,
                  pbaType: sharedType,
                }),
              ),
            ).then((all) => aggregateH2H(all.filter((x): x is RawHeadToHead => Boolean(x))))
          : getHeadToHead({ memberCode1: codeA, memberCode2: codeB, seasonCode, pbaType: sharedType })
        : null,
      !playerA && !playerB
        ? getRankingBoard({ kind: "prize", leagueCode: "PBA1", season: seasonCode }).then((r) => r.slice(0, 4))
        : Promise.resolve([]),
      !playerA && !playerB
        ? getRankingBoard({ kind: "prize", leagueCode: "LPBA1", season: seasonCode }).then((r) => r.slice(0, 4))
        : Promise.resolve([]),
    ]);

    const suggestions = [
      ...(pbaSuggestions.length >= 2
        ? [
            { circuit: "PBA", label: "PBA #1 vs #2", a: pbaSuggestions[0], b: pbaSuggestions[1] },
            ...(pbaSuggestions.length >= 4
              ? [{ circuit: "PBA", label: "PBA #3 vs #4", a: pbaSuggestions[2], b: pbaSuggestions[3] }]
              : []),
          ]
        : []),
      ...(lpbaSuggestions.length >= 2
        ? [
            { circuit: "LPBA", label: "LPBA #1 vs #2", a: lpbaSuggestions[0], b: lpbaSuggestions[1] },
            ...(lpbaSuggestions.length >= 4
              ? [{ circuit: "LPBA", label: "LPBA #3 vs #4", a: lpbaSuggestions[2], b: lpbaSuggestions[3] }]
              : []),
          ]
        : []),
    ];

    // Silently warm All-Time H2H & recent seasons in RAM so switching Season/All-Time is instant.
    if (codeA && codeB && !isSamePlayer) {
      const warmSeasons = seasons.filter((s) => s.SeasonCode !== seasonCode);
      warmInBackground(`compare:${codeA}:${codeB}:${sharedType ?? ""}`, () =>
        Promise.all([
          ...(sharedType && !isAllSeasons
            ? warmSeasons.map((s) =>
                getHeadToHead({
                  memberCode1: codeA,
                  memberCode2: codeB,
                  seasonCode: s.SeasonCode,
                  pbaType: sharedType,
                }),
              )
            : []),
          ...warmSeasons.slice(0, 4).flatMap((s) => [
            getPlayerSeasonStats({ memCode: codeA, seasonCode: s.SeasonCode, pbaType: pbaTypeA }),
            getPlayerSeasonStats({ memCode: codeB, seasonCode: s.SeasonCode, pbaType: pbaTypeB }),
          ]),
        ]),
      );
    }

    return {
      params,
      q1,
      q2,
      seasons,
      seasonCode,
      seasonParam,
      isAllSeasons,
      isSamePlayer,
      codeA,
      codeB,
      rawA,
      playerA,
      playerB,
      sharedType,
      lineA: normalizePlayerStat(statA),
      lineB: normalizePlayerStat(statB),
      h2h,
      suggestions,
      failures: getRequestFailures(),
    };
  });
}

export type CompareData = Awaited<ReturnType<typeof loadComparison>>;
