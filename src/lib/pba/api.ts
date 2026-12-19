/**
 * One function per upstream endpoint. Everything returns plain arrays / objects
 * with `null` for "the feed did not answer", so callers can render an honest
 * empty state instead of blowing up.
 */

import { revalidateTag, unstable_cache } from "next/cache";
import { after } from "next/server";
import { useNeonFeed } from "../feed-cache";
import { collectDirectory, readDirectory, syncDirectory } from "./directory";
import { sportsRows } from "./sports-store";
import { recordFailure } from "./failures";
import { fetchJson, qs, type PbaEnvelope } from "./http";
import type {
  RawAward,
  RawChampion,
  RawGallery,
  RawHeadToHead,
  RawHomeInfo,
  RawLeague,
  RawPlayer,
  RawPlayerStat,
  RawPeriodStat,
  RawPress,
  RawRankTour,
  RawRankingRow,
  RawWelcomeTopRow,
  RawSeason,
  RawSeasonRank,
  RawTeamInfo,
  RawTeamMatch,
  RawTeamPlayerStat,
  RawTeamRound,
  RawTeamSeason,
  RawTeamStat,
  RawTop5Row,
  RawTotalRank,
  RawTour,
  RawTournament,
  RawTournamentDetail,
  RawVideo,
} from "./types";

const CACHE = {
  /** Leagues and seasons change once a year. */
  static: 86_400,
  /** Completed historical seasons never change. */
  archive: 604_800,
  /** Rankings and stats settle over hours. */
  stats: 900,
  /** Schedules change rarely but matter when they do. */
  schedule: 1_800,
  /** Event details carry MATCH_CODE as soon as a draw opens. */
  detail: 300,
  /** Player directory is large and slow-moving. */
  directory: 3_600,
  /** Editorial content. */
  editorial: 900,
  /** Live-ish data. */
  live: 30,
} as const;

let latestTourSeason = 0;
let latestTeamSeason = 0;

/** Completed past seasons are immutable and cached for 7 days. */
export function seasonTtl(seasonCode: string | number | undefined, team = false): number {
  const num = Number(seasonCode);
  const latest = team ? latestTeamSeason : latestTourSeason;
  if (num > 0 && latest > 0 && num < latest) return CACHE.archive;
  return CACHE.stats;
}

function periodTtl(endDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(endDate);
  if (!match) return CACHE.stats;
  const endMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 2);
  return endMs < Date.now() ? CACHE.archive : CACHE.stats;
}

function rows<T>(envelope: PbaEnvelope<T> | null): T[] {
  if (!envelope) return [];
  if (Array.isArray(envelope.list)) return envelope.list;
  if (envelope.result && Array.isArray(envelope.result.list)) return envelope.result.list;
  return [];
}

/**
 * Wraps a page body so transport failures are recorded for that render only.
 * Pages call this around their data reads, and `DataStatus` reads the result.
 */
export { trackFailures } from "./failures";

export async function getLeagues(): Promise<RawLeague[]> {
  const data = await fetchJson<PbaEnvelope<RawLeague>>("/ajax/leagueInfoList", {
    revalidate: CACHE.static,
  });
  return rows(data);
}

export async function getSeasons(): Promise<RawSeason[]> {
  const data = await fetchJson<PbaEnvelope<RawSeason>>("/tournament/schedule/ajax/season", {
    revalidate: CACHE.static,
  });
  const list = rows(data);
  const newest = Number(list[0]?.SeasonCode);
  if (newest > latestTourSeason) latestTourSeason = newest;
  return list;
}

export async function getTournaments(params: {
  season?: string;
  leagueCode?: string;
  topOnly?: boolean;
} = {}): Promise<RawTournament[]> {
  const { season, leagueCode, topOnly } = params;
  const query = qs({ langCode: "ko", leagueCode, season, top_yn: topOnly ? 1 : undefined });
  const load = async (fresh: boolean) => rows(await fetchJson<PbaEnvelope<RawTournament>>(
    `/tournament/schedule/ajax/list${query}`,
    { revalidate: fresh ? 0 : CACHE.schedule, timeoutMs: 20_000 },
  ));
  return season && !leagueCode && !topOnly
    ? sportsRows("tournaments", { season }, CACHE.schedule, load)
    : load(false);
}

export async function getTournamentDetail(
  seq: string,
  options: { revalidate?: number } = {},
): Promise<RawTournamentDetail | null> {
  const data = await fetchJson<PbaEnvelope<RawTournamentDetail>>(
    `/tournament/schedule/ajax/detail${qs({ seq })}`,
    { revalidate: options.revalidate ?? CACHE.detail },
  );
  return data?.data ?? null;
}

async function getPlayerPage(page: number, fresh = false) {
  const data = await fetchJson<PbaEnvelope<RawPlayer>>(
    `/player/search/ajax/indexList${qs({ curPage: page, pageRowSize: 2000 })}`,
    { revalidate: fresh ? 0 : CACHE.directory, timeoutMs: 20_000 },
  );
  const list = rows(data);
  return { list, total: data?.page?.totcnt ?? list[0]?.tcnt ?? 0 };
}

const directoryTag = "pbavn-directory-v1";
const cachedDirectory = unstable_cache(readDirectory, [directoryTag], {
  revalidate: 300,
  tags: [directoryTag],
});

let nextSyncCheck = 0;
export async function refreshDirectory() {
  if (!useNeonFeed(CACHE.directory)) throw new Error("Directory storage unavailable");
  const updated = await syncDirectory(page => getPlayerPage(page, true));
  if (updated) revalidateTag(directoryTag);
  return updated;
}

export function refreshDirectoryAfterResponse() {
  if (!useNeonFeed(CACHE.directory) || Date.now() < nextSyncCheck) return;
  after(async () => {
    if (Date.now() < nextSyncCheck) return;
    nextSyncCheck = Date.now() + 60_000;
    try {
      await refreshDirectory();
    } catch {
      console.warn("PBA directory sync failed. Keeping the previous directory.");
    }
  });
}

export async function getPlayerDirectory(): Promise<RawPlayer[]> {
  if (process.env.PBA_OFFLINE === "1") {
    recordFailure("player directory");
    return [];
  }
  if (useNeonFeed(CACHE.directory)) {
    try {
      return await cachedDirectory();
    } catch {
      // A new database may not have a complete directory yet.
    }
  }
  try {
    return await collectDirectory(getPlayerPage);
  } catch {
    recordFailure("player directory");
    return [];
  }
}

export async function getPlayer(memCode: string, fresh = false): Promise<RawPlayer | null> {
  if (!memCode) return null;
  const data = await fetchJson<PbaEnvelope<RawPlayer>>(
    `/player/search/ajax/detail${qs({ memCode })}`,
    { revalidate: fresh ? 0 : CACHE.stats },
  );
  return data?.data ?? null;
}

export type RankingKind = "prize" | "point" | "welcome";

const RANKING_PATHS: Record<RankingKind, string> = {
  prize: "/stats/ranking_prize/ajax/list",
  point: "/stats/ranking_point/ajax/list",
  welcome: "/stats/welcome_top_ranking/ajax/list",
};

function rankingParams(leagueCode: string, season: string, tourCode: string) {
  const isLpba = leagueCode.startsWith("LPBA");
  return {
    leagueCode,
    season,
    seasonCode: season,
    tourCode,
    pbaType: isLpba ? "LPBA" : "PBA",
    league: leagueCode.slice(-1),
  };
}

export async function getRanking(params: {
  kind?: RankingKind;
  leagueCode: string;
  season: string;
  tourCode?: string;
}): Promise<RawRankingRow[]> {
  const { kind = "prize", leagueCode, season, tourCode = "0" } = params;
  const ttl = seasonTtl(season);
  const load = async (fresh: boolean) => rows(await fetchJson<PbaEnvelope<RawRankingRow>>(
    `${RANKING_PATHS[kind]}${qs(rankingParams(leagueCode, season, tourCode))}`,
    { revalidate: fresh ? 0 : ttl },
  ));
  return kind !== "welcome" && tourCode === "0"
    ? sportsRows("rankings", { season, league: leagueCode, metric: kind }, ttl, load)
    : load(false);
}

export async function getWelcomeTopRanking(params: {
  leagueCode: string;
  season: string;
  tourCode?: string;
}): Promise<RawWelcomeTopRow[]> {
  const { leagueCode, season, tourCode = "0" } = params;
  const data = await fetchJson<PbaEnvelope<RawWelcomeTopRow>>(
    `${RANKING_PATHS.welcome}${qs(rankingParams(leagueCode, season, tourCode))}`,
    { revalidate: seasonTtl(season) },
  );
  return rows(data);
}

export async function getRankingTours(params: {
  leagueCode: string;
  season: string;
}): Promise<RawRankTour[]> {
  const data = await fetchJson<PbaEnvelope<RawRankTour>>(
    `/stats/ranking_prize/ajax/tourList${qs(rankingParams(params.leagueCode, params.season, "0"))}`,
    { revalidate: seasonTtl(params.season) },
  );
  return rows(data);
}

/**
 * Reads one player's season line.
 *
 * A `null` here is ambiguous on its own: it is both "the request failed" and
 * "the feed answered with no stats". Callers that must tell those apart use
 * `readPlayerSeasonStats`, which keeps the answer.
 */
export async function getPlayerSeasonStats(params: {
  memCode: string;
  seasonCode: string;
  pbaType: string;
}): Promise<RawPlayerStat | null> {
  return (await readPlayerSeasonStats(params)).stat;
}

/**
 * `getPlayerSeasonStats` that also reports whether the feed answered at all,
 * so a caller can skip work on an outage instead of mistaking it for an empty
 * season. An empty season is `{ result: { list: [] } }`, not a `null`.
 */
export async function readPlayerSeasonStats(params: {
  memCode: string;
  seasonCode: string;
  pbaType: string;
}, fresh = false): Promise<{ answered: boolean; stat: RawPlayerStat | null }> {
  const data = await fetchJson<PbaEnvelope<RawPlayerStat>>(
    `/stats/service/season${qs({
      seasonCode: params.seasonCode,
      tourCode: 0,
      memCode: params.memCode,
      pbaType: params.pbaType,
    })}`,
    { revalidate: fresh ? 0 : seasonTtl(params.seasonCode) },
  );
  return { answered: data !== null, stat: rows(data)[0] ?? null };
}

export async function getPlayerTourStats(params: {
  memCode: string;
  seasonCode: string;
  pbaType: string;
}, fresh = false) {
  return (await readPlayerTours(params, fresh)) ?? [];
}

export async function readPlayerTours(params: {
  memCode: string;
  seasonCode: string;
  pbaType: string;
}, fresh = false): Promise<RawPlayerStat[] | null> {
  const data = await fetchJson<PbaEnvelope<RawPlayerStat>>(
    `/stats/service/tour${qs(params)}`,
    { revalidate: fresh ? 0 : seasonTtl(params.seasonCode) },
  );
  return Array.isArray(data?.list) || Array.isArray(data?.result?.list) ? rows(data) : null;
}

export async function getPlayerChampionships(memCode: string, fresh = false): Promise<RawChampion[]> {
  const data = await fetchJson<PbaEnvelope<RawChampion>>(
    `/stats/service/champion${qs({ memCode })}`,
    { revalidate: fresh ? 0 : CACHE.stats },
  );
  return rows(data);
}

export async function getPlayerSeasonRank(params: {
  memCode: string;
  seasonCode: string;
  pbaType: string;
}, fresh = false): Promise<RawSeasonRank | null> {
  const data = await fetchJson<PbaEnvelope<RawSeasonRank>>(
    `/stats/service/rank${qs(params)}`,
    { revalidate: fresh ? 0 : seasonTtl(params.seasonCode) },
  );
  return rows(data)[0] ?? null;
}

export async function getPlayerCareerRank(memCode: string, fresh = false): Promise<RawTotalRank | null> {
  const data = await fetchJson<PbaEnvelope<RawTotalRank>>(
    `/stats/service/rank/total${qs({ memCode })}`,
    { revalidate: fresh ? 0 : CACHE.stats },
  );
  return rows(data)[0] ?? null;
}

export async function getSeasonLeaders(params: {
  seasonCode: string;
  pbaType: string;
}): Promise<RawTop5Row[]> {
  const data = await fetchJson<PbaEnvelope<RawTop5Row>>(
    `/stats/service/top5/season${qs(params)}`,
    { revalidate: seasonTtl(params.seasonCode) },
  );
  return rows(data);
}

/**
 * The full per-player statistical record for a date window.
 *
 * `pbaType` takes the circuit code (`PBA1`, `LPBA1`, `PBA2`), not the display
 * name. `orderBy` is a Korean column alias and the service rejects the request
 * outright when it is empty, so it is always supplied even though callers rank
 * the rows themselves.
 */
export async function getPeriodStats(params: {
  startDate: string;
  endDate: string;
  pbaType: string;
  orderBy?: string;
  sort?: "asc" | "desc";
}): Promise<RawPeriodStat[]> {
  const data = await fetchJson<PbaEnvelope<RawPeriodStat>>(
    `/stats/service/period${qs({
      startDate: params.startDate,
      endDate: params.endDate,
      pbaType: params.pbaType,
      orderBy: params.orderBy ?? "승수",
      sort: params.sort ?? "desc",
      langCode: "en",
    })}`,
    { revalidate: periodTtl(params.endDate), timeoutMs: 25_000 },
  );
  return rows(data);
}

export async function getTourHistory(): Promise<RawTour[]> {
  const data = await fetchJson<PbaEnvelope<RawTour>>("/service/ajax/tour/getTourList", {
    revalidate: CACHE.stats,
    timeoutMs: 20_000,
  });
  return rows(data);
}

export async function getHeadToHead(params: {
  memberCode1: string;
  memberCode2: string;
  seasonCode: string;
  pbaType: string;
}): Promise<RawHeadToHead | null> {
  const { memberCode1, memberCode2, seasonCode, pbaType } = params;
  if (!memberCode1 || !memberCode2) return null;
  const data = await fetchJson<{ result?: { data?: RawHeadToHead[] } }>(
    `/stats/service/headtohead${qs({ seasonCode, memberCode1, memberCode2, pbaType })}`,
    { revalidate: seasonTtl(seasonCode) },
  );
  return data?.result?.data?.[0] ?? null;
}

export async function getTeamLeagueSeasons(revalidate: number = CACHE.static): Promise<RawTeamSeason[]> {
  const data = await fetchJson<PbaEnvelope<RawTeamSeason>>("/teamLeague/ajax/season", {
    revalidate,
  });
  const list = rows(data);
  const newest = Number(list[0]?.시즌코드);
  if (newest > latestTeamSeason) latestTeamSeason = newest;
  return list;
}

export async function getTeamLeagueRounds(leagueCode: string | number, revalidate: number = CACHE.schedule): Promise<RawTeamRound[]> {
  const data = await fetchJson<PbaEnvelope<RawTeamRound>>("/teamLeague/ajax/gameList", {
    method: "POST",
    body: `langCode=ko&LeagueCode=${encodeURIComponent(String(leagueCode))}`,
    headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
    revalidate,
  });
  return rows(data);
}

function teamParams(seasonCode: string, leagueCode: string, roundCode: string, extra: Record<string, string> = {}) {
  return {
    seasonCode1: seasonCode,
    leagueCode1: leagueCode,
    roundCode1: roundCode,
    langCode: "en",
    ...extra,
  };
}

export async function getTeamStandings(params: {
  seasonCode: string;
  leagueCode: string;
  roundCode?: string;
  orderBy?: string;
  orderDirection?: string;
}): Promise<RawTeamStat[]> {
  const { seasonCode, leagueCode, roundCode = "0", orderBy = "", orderDirection = "" } = params;
  const ttl = seasonTtl(seasonCode, true);
  const load = async (fresh: boolean) => rows(await fetchJson<PbaEnvelope<RawTeamStat>>(
    `/teamLeague/stats/ajax/seasonTeam${qs(teamParams(seasonCode, leagueCode, roundCode, { orderBy, orderDirection }))}`,
    { revalidate: fresh ? 0 : ttl },
  ));
  return orderBy || orderDirection
    ? load(false)
    : sportsRows("teams", { season: seasonCode, league: leagueCode, round: roundCode }, ttl, load);
}

/**
 * The same table in Korean.
 *
 * Used to bridge the team terminal's live page, which names clubs in Korean
 * ("크라운해태 라온"), to the English spelling the site prints. The English
 * feed reports the club as `CROWN HAITAI LAON`; nothing in it remembers the
 * Korean any more, so the join key has to come from the localized request.
 */
export async function getTeamStandingsKorean(params: {
  seasonCode: string;
  leagueCode: string;
  roundCode?: string;
}): Promise<RawTeamStat[]> {
  const { seasonCode, leagueCode, roundCode = "0" } = params;
  const data = await fetchJson<PbaEnvelope<RawTeamStat>>(
    `https://www.pbatour.org/ko/teamLeague/stats/ajax/seasonTeam${qs(
      teamParams(seasonCode, leagueCode, roundCode, { orderBy: "", orderDirection: "", langCode: "ko" }),
    )}`,
    { revalidate: CACHE.stats },
  );
  return rows(data);
}

export async function getTeamPlayerStats(params: {
  seasonCode: string;
  leagueCode: string;
  roundCode?: string;
  orderBy?: string;
  orderDirection?: string;
}): Promise<RawTeamPlayerStat[]> {
  const { seasonCode, leagueCode, roundCode = "0", orderBy = "", orderDirection = "" } = params;
  const data = await fetchJson<PbaEnvelope<RawTeamPlayerStat>>(
    `/teamLeague/stats/ajax/seasonPlayer${qs(teamParams(seasonCode, leagueCode, roundCode, { orderBy, orderDirection }))}`,
    { revalidate: seasonTtl(seasonCode, true) },
  );
  return rows(data);
}

export async function getTeamRoster(params: {
  seasonCode: string;
  leagueCode: string;
  roundCode?: string;
}): Promise<RawTeamInfo[]> {
  const data = await fetchJson<PbaEnvelope<RawTeamInfo>>(
    `/teamLeague/stats/ajax/getTeamListBySeasonRound${qs(teamParams(params.seasonCode, params.leagueCode, params.roundCode ?? "0"))}`,
    { revalidate: seasonTtl(params.seasonCode, true) },
  );
  return rows(data);
}

export async function getTeamMatchMatrix(params: {
  seasonCode: string;
  leagueCode: string;
  roundCode?: string;
}): Promise<RawTeamMatch[]> {
  const data = await fetchJson<PbaEnvelope<RawTeamMatch>>(
    `/teamLeague/stats/ajax/getTeamWinLoseByTeam${qs(teamParams(params.seasonCode, params.leagueCode, params.roundCode ?? "0"))}`,
    { revalidate: seasonTtl(params.seasonCode, true) },
  );
  return rows(data);
}

export async function getPressList(page = 1, pageSize = 12): Promise<{
  list: RawPress[];
  total: number;
}> {
  const data = await fetchJson<PbaEnvelope<RawPress>>(
    `/media/press/ajax/list${qs({ curPage: page, pageRowSize: pageSize })}`,
    { revalidate: CACHE.editorial },
  );
  return { list: rows(data), total: data?.page?.totcnt ?? 0 };
}

export async function getPressDetail(seq: string): Promise<RawPress | null> {
  if (!seq) return null;
  const data = await fetchJson<PbaEnvelope<RawPress>>(
    `/media/press/ajax/detail${qs({ seq })}`,
    { revalidate: CACHE.editorial },
  );
  return data?.data ?? rows(data)[0] ?? null;
}

export async function getVideos(page = 1, pageSize = 12): Promise<RawVideo[]> {
  const data = await fetchJson<PbaEnvelope<RawVideo>>(
    `/media/video/ajax/list${qs({ curPage: page, pageRowSize: pageSize })}`,
    { revalidate: CACHE.editorial },
  );
  return rows(data);
}

export async function getGalleries(page = 1, pageSize = 12): Promise<RawGallery[]> {
  const data = await fetchJson<PbaEnvelope<RawGallery>>(
    `/media/gallery/ajax/list${qs({ curPage: page, pageRowSize: pageSize })}`,
    { revalidate: CACHE.editorial },
  );
  return rows(data);
}

export async function getAwards(params: {
  category: string;
  season: string;
}): Promise<RawAward[]> {
  const data = await fetchJson<PbaEnvelope<RawAward>>(
    `/award/ajax/tour${qs({ category: params.category, season: params.season })}`,
    { revalidate: CACHE.editorial },
  );
  return rows(data);
}

export async function getHomeInfo(seasonCode: string): Promise<RawHomeInfo | null> {
  const data = await fetchJson<PbaEnvelope<RawHomeInfo>>(
    `/ajax/info${qs({ seasonCode })}`,
    { revalidate: CACHE.stats, timeoutMs: 25_000 },
  );
  return data?.data ?? null;
}
