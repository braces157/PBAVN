import { keepAlive } from "../background";
/**
 * Composed reads. Pages should not talk to `api.ts` directly when the answer is
 * "the current season" or "what is on right now" — those questions have one
 * correct answer per request, and `cache()` keeps them to a single upstream hit.
 */

import { cache } from "react";
import { after } from "next/server";
import { completeHistory, playerStore } from "./player-store";
import {
  getLeagues,
  getPeriodStats,
  getPlayerDirectory,
  getPlayer,
  getRanking,
  getSeasonLeaders,
  getSeasons,
  getTeamLeagueRounds,
  getTeamLeagueSeasons,
  getTeamPlayerStats,
  getTeamStandings,
  getTournaments,
  readPlayerTours,
  getTourHistory,
  seasonTtl,
  type RankingKind,
} from "./api";
import { byStart, eventStatus, normalizeEvent, normalizeTeam, type Event } from "../normalize";
import {
  computePeriodRanks,
  normalizePeriodStat,
  tourSeasonWindow,
  type ComputedCircuitRanks,
} from "../period";
import { cleanDisplayText, cleanPlayerName, daysUntil, hasHangul, isPlaceholder, romanizeKoreanName } from "../format";
import { getPlayerSeasonMatches, searchNameOf, type TourMatch } from "./match-search";
import { FIXTURES_ARCHIVE_TTL, FIXTURES_IN_PLAY_TTL, getRoundFixtures } from "./team-matches";
import type { RawLeague, RawSeason } from "./types";

export const getSeasonList = cache(async (): Promise<RawSeason[]> => {
  const seasons = await getSeasons();
  return seasons.length > 0 ? seasons : [{ SeasonCode: "2026", SeasonTitle: "2026-2027" }];
});

export const getLeagueList = cache(async (): Promise<RawLeague[]> => {
  const leagues = await getLeagues();
  return leagues.length > 0 ? leagues : [];
});

/** Newest season first in the upstream feed, so `[0]` is the live one. */
export const getCurrentSeason = cache(async (): Promise<RawSeason> => {
  const seasons = await getSeasonList();
  return seasons[0];
});

export const getSeasonEvents = cache(async (season: string): Promise<Event[]> => {
  const tournaments = await getTournaments({ season });
  const events = tournaments.map(normalizeEvent).filter((e) => e.title !== "—");
  return events.sort(byStart);
});

export interface EventSnapshot {
  live: Event[];
  upcoming: Event[];
  completed: Event[];
  current: Event | null;
  next: Event | null;
}

export function snapshotEvents(events: Event[], now = new Date()): EventSnapshot {
  const live: Event[] = [];
  const upcoming: Event[] = [];
  const completed: Event[] = [];

  for (const event of events) {
    const status = eventStatus(event.start, event.end, now);
    if (status === "live") live.push(event);
    else if (status === "upcoming") upcoming.push(event);
    else completed.push(event);
  }

  upcoming.sort(byStart);
  completed.sort((a, b) => (b.start?.getTime() ?? 0) - (a.start?.getTime() ?? 0));

  return {
    live,
    upcoming,
    completed,
    current: live[0] ?? upcoming[0] ?? completed[0] ?? null,
    next: upcoming[0] ?? null,
  };
}

export const getSeasonSnapshot = cache(async (season: string): Promise<EventSnapshot> => {
  return snapshotEvents(await getSeasonEvents(season));
});

/** The most recently finished team-league season, which is the one people care about. */
export const getActiveTeamSeason = cache(async () => {
  const seasons = await getTeamLeagueSeasons();
  const current = seasons[0] ?? null;
  if (!current) return null;
  const rounds = await getTeamLeagueRounds(current.리그코드);
  const liveRound =
    rounds.find((r) => r.진행상황 === "진행중") ??
    rounds.find((r) => r.포스트여부 === "N") ??
    rounds[0] ??
    null;
  return { season: current, rounds, liveRound };
});

export const getTeamBoard = cache(
  async (seasonCode: string, leagueCode: string, roundCode = "0") => {
    const [standings, players] = await Promise.all([
      getTeamStandings({ seasonCode, leagueCode, roundCode }),
      getTeamPlayerStats({ seasonCode, leagueCode, roundCode }),
    ]);
    return { standings, players };
  },
);

export async function getEventTeamRound(matchCode: string, seasonCode: string, fresh = false) {
  const seasons = await getTeamLeagueSeasons(fresh ? 0 : undefined);
  const season = seasons.find(s => s.시즌코드 === seasonCode);
  if (!season) return null;

  const rounds = await getTeamLeagueRounds(season.리그코드, fresh ? 0 : undefined);
  const round = rounds.find(r => String(r.라운드코드) === matchCode);
  if (!round) return null;

  const ttl = round.진행상황 === "진행중" ? FIXTURES_IN_PLAY_TTL : FIXTURES_ARCHIVE_TTL;
  return {
    season,
    round,
    loadFixtures: () => getRoundFixtures(matchCode, round.라운드, fresh ? 0 : ttl),
  };
}

/**
 * A team-league event page has no bracket on the scoring terminal: the
 * schedule feed publishes the team-league round code as its MATCH_CODE, and
 * the same number over there is some finished tour from years ago. The
 * matches therefore come from the team terminal as round fixtures, and the
 * club display joins to the round's standings, where the English names live.
 */
export const getEventTeamFixtures = cache(
  async (params: { matchCode: string; seasonCode: string }) => {
    const details = await getEventTeamRound(params.matchCode, params.seasonCode);
    if (!details) return null;
    const { season, round, loadFixtures } = details;
    const roundCode = params.matchCode;
    const [fixtures, standingsRaw] = await Promise.all([
      loadFixtures(),
      getTeamStandings({
        seasonCode: season.시즌코드,
        leagueCode: String(season.리그코드),
        roundCode,
      }),
    ]);

    const standings = standingsRaw.map(normalizeTeam);
    const clubs = new Map<string, { name: string; shortName: string; logo: string | null }>();
    for (const team of standings) {
      clubs.set(team.code, {
        name: team.name,
        shortName: team.shortName || team.name,
        logo: team.logo,
      });
    }

    return { fixtures, clubs, standings, round, seasonCode: season.시즌코드 };
  },
);

export interface PlayerMatchHistory {
  matches: TourMatch[];
  /** Tours the search actually queried this render. */
  toursSearched: number;
  toursFailed: number;
  /** True when a page or request cap bound the search with rows possibly missing. */
  partial: boolean;
  /** Null when the player has no searchable (Latin-script) English name. */
  searchTerm: string | null;
}

export const getPlayerCached = cache(getPlayer);

/**
 * Every recorded individual-tour match of one player in one season.
 *
 * The join runs through `readPlayerTours` — one row per tour entered — and
 * the search itself is one request per tour, paged and capped in
 * `./match-search`. Only complete results can replace a saved history.
 */
interface HistoryParams {
  memCode: string;
  nameEn: string | null | undefined;
  nameEnShort: string | null | undefined;
  seasonCode: string;
  pbaType: string;
}

const readHistory = playerStore<PlayerMatchHistory>("history");

export const getPlayerMatchHistory = cache(async (params: HistoryParams, force = false) => {
  return readHistory(params.memCode, params.seasonCode + ":" + params.pbaType,
    fresh => loadHistory(params, fresh),
    history => completeHistory(history, params.memCode),
    after, force,
  );
});

async function loadHistory(params: HistoryParams, fresh: boolean): Promise<PlayerMatchHistory> {
  const empty: PlayerMatchHistory = {
    matches: [],
    toursSearched: 0,
    toursFailed: 0,
    partial: false,
    searchTerm: null,
  };

  const searchTerm = searchNameOf(params.nameEn, params.nameEnShort);
  if (!searchTerm) return empty;

  const tours = await readPlayerTours({
    memCode: params.memCode,
    seasonCode: params.seasonCode,
    pbaType: params.pbaType,
  }, fresh);
  if (!tours) return { ...empty, searchTerm, partial: true };
  if (tours.length === 0) return { ...empty, searchTerm };

  const [result, tourHistory] = await Promise.all([getPlayerSeasonMatches({
    fresh,
    memCode: params.memCode,
    searchName: searchTerm,
    tours: tours.map((tour) => ({
      code: String(tour.TourCode ?? ""),
      title: tour.TourTitleEn || tour.TourTitle || "",
    })),
  }), getTourHistory()]);
  const dates = new Map(tourHistory.map((tour) => [String(tour.투어코드), tour.투어시작일자]));
  const ordered = [...result.matches]
    .map((m) => ({
      ...m,
      tourStartDate: dates.get(m.tourCode) ?? null,
    }))
    .sort((a, b) => (dates.get(b.tourCode) ?? "").localeCompare(dates.get(a.tourCode) ?? ""));

  return {
    matches: ordered,
    toursSearched: result.searched,
    toursFailed: result.toursFailed,
    partial: result.partial,
    searchTerm,
  };
}

type TeamClubInfo = { teamCode: string; teamName: string; seasonCode: string };
let teamClubMapCache: { map: Map<string, TeamClubInfo>; freshUntil: number; staleUntil: number } | null = null;
let teamClubMapFlight: Promise<Map<string, TeamClubInfo>> | null = null;

async function buildTeamClubMap(): Promise<Map<string, TeamClubInfo>> {
  const map = new Map<string, TeamClubInfo>();
  try {
    const active = await getActiveTeamSeason();
    if (!active) return map;
    const board = await getTeamBoard(active.season.시즌코드, String(active.season.리그코드), "0");
    const nameByCode = new Map<string, string>();
    for (const t of board.standings) {
      const code = String(t.팀코드 ?? "");
      if (!code) continue;
      nameByCode.set(code, cleanDisplayText(t.이름 || t.팀단축명) || code);
    }
    for (const p of board.players) {
      const mem = String(p.선수코드 ?? "");
      const teamCode = String(p.팀코드 ?? "");
      if (!mem || !teamCode) continue;
      const teamName =
        nameByCode.get(teamCode) || cleanDisplayText(p.팀명 || p.팀단축명) || teamCode;
      map.set(mem, { teamCode, teamName, seasonCode: active.season.시즌코드 });
    }
  } catch {
    return map;
  }
  const now = Date.now();
  if (map.size > 0) {
    teamClubMapCache = { map, freshUntil: now + 900_000, staleUntil: now + 86_400_000 };
  }
  return map;
}

/**
 * Active Team League club lookup by player `MemCode` (current season, overall roster).
 * Backed by a cross-request SWR map for O(1) lookups across profiles and season switches.
 */
export const getPlayerTeamClub = cache(
  async (memCode: string): Promise<TeamClubInfo | null> => {
    if (!memCode) return null;
    const now = Date.now();
    if (teamClubMapCache && teamClubMapCache.staleUntil > now) {
      if (teamClubMapCache.freshUntil <= now && !teamClubMapFlight) {
        teamClubMapFlight = buildTeamClubMap().finally(() => {
          teamClubMapFlight = null;
        });
        keepAlive(teamClubMapFlight);
      }
      return teamClubMapCache.map.get(memCode) ?? null;
    }
    if (!teamClubMapFlight) {
      teamClubMapFlight = buildTeamClubMap().finally(() => {
        teamClubMapFlight = null;
      });
    }
    const map = await teamClubMapFlight;
    return map.get(memCode) ?? null;
  },
);

export const getRankingBoard = cache(
  async (params: { kind: RankingKind; leagueCode: string; season: string; tourCode?: string }) => {
    return getRanking(params);
  },
);

export const getLeaders = cache(async (season: string, pbaType: string) => {
  return getSeasonLeaders({ seasonCode: season, pbaType });
});

const circuitRanksCache = new Map<
  string,
  { ranks: Map<string, ComputedCircuitRanks>; freshUntil: number; staleUntil: number }
>();
const circuitRanksFlight = new Map<string, Promise<Map<string, ComputedCircuitRanks>>>();

async function computeSeasonCircuitRanks(
  key: string,
  seasonCode: string,
  pbaType: string,
): Promise<Map<string, ComputedCircuitRanks>> {
  const tours = await getTourHistory();
  const window = tourSeasonWindow(tours, seasonCode);
  if (!window) return new Map();
  const period = await getPeriodStats({
    startDate: window.startDate,
    endDate: window.endDate,
    pbaType,
  });
  if (period.length === 0) return new Map();
  const ranks = computePeriodRanks(period.map(normalizePeriodStat));
  const ttlMs = seasonTtl(seasonCode) * 1000;
  const now = Date.now();
  if (circuitRanksCache.size >= 80) {
    const oldest = circuitRanksCache.keys().next().value;
    if (oldest !== undefined) circuitRanksCache.delete(oldest);
  }
  circuitRanksCache.set(key, {
    ranks,
    freshUntil: now + ttlMs,
    staleUntil: now + ttlMs + 86_400_000,
  });
  return ranks;
}

/**
 * Circuit-wide ranks computed from `/stats/service/period` across the season's
 * tour date span, memoized cross-request with SWR so profile season switches
 * never re-sort the full circuit.
 */
export const getSeasonCircuitRanks = cache(
  async (seasonCode: string, pbaType: string): Promise<Map<string, ComputedCircuitRanks>> => {
    const key = `${seasonCode}:${pbaType}`;
    const now = Date.now();
    const hit = circuitRanksCache.get(key);
    if (hit && hit.staleUntil > now) {
      if (hit.freshUntil <= now && !circuitRanksFlight.has(key)) {
        const bg = computeSeasonCircuitRanks(key, seasonCode, pbaType)
          .catch(() => hit.ranks)
          .finally(() => {
            circuitRanksFlight.delete(key);
          });
        circuitRanksFlight.set(key, bg);
        keepAlive(bg);
      }
      return hit.ranks;
    }
    let pending = circuitRanksFlight.get(key);
    if (!pending) {
      pending = computeSeasonCircuitRanks(key, seasonCode, pbaType).finally(() => {
        circuitRanksFlight.delete(key);
      });
      circuitRanksFlight.set(key, pending);
    }
    return pending;
  },
);

export function seasonLabel(season: RawSeason | null | undefined): string {
  if (!season) return "—";
  return season.SeasonTitle || season.SeasonCode;
}

export function nextEventCountdown(event: Event | null): string {
  if (!event?.start) return "";
  const days = daysUntil(event.start);
  if (days === null) return "";
  if (days <= 0) return "Starts today";
  if (days === 1) return "Starts tomorrow";
  if (days < 7) return `In ${days} days`;
  if (days < 30) return `In ${Math.round(days / 7)} weeks`;
  return `In ${Math.round(days / 30)} months`;
}

/**
 * The tour-history feed only carries Korean titles, and the team-league round
 * feed only carries Korean venues. Both have English equivalents elsewhere in
 * the API, so we join rather than translate:
 *
 *  - tournament schedule rows keyed by `MATCH_CODE` (== the tour code) hold `TITLE_EN`
 *  - the player directory maps Korean member names to their English spelling
 */

const VENUES: Record<string, string> = {
  "고양 킨텍스 PBA 스타디움": "Goyang Kintex PBA Stadium",
  "포항종합운동장 실내체육관": "Pohang Indoor Gymnasium",
  "화성종합경기타운 실내체육관": "Hwaseong Indoor Gymnasium",
  "광명시민체육관": "Gwangmyeong Citizens Gymnasium",
  "제주 한라체육관": "Jeju Halla Gymnasium",
  "고양체육관": "Goyang Gymnasium",
};

const SPONSORS: Record<string, string> = {
  웰컴저축은행: "Welcome Savings Bank",
  신한금융투자: "Shinhan Financial Investment",
  하나카드: "Hana Card",
  NH농협카드: "NH Nonghyup Card",
  우리금융캐피탈: "Woori Financial Capital",
  "SK렌터카": "SK rent-a-car",
  하이원리조트: "High1 Resort",
  에스와이: "SY",
  크라운해태: "Crown Haitai",
  휴온스: "Huons",
  하림: "Harim",
  제비스코: "JEVISCO",
  삼다수: "Jeju Samdasoo",
  블루원리조트: "Blueone Resort",
  고리나: "Gorina",
  "프로당구협회(PBA)": "Professional Billiards Association",
};

export function englishVenue(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "—";
  if (VENUES[raw]) return VENUES[raw];
  // Partial matches cover venues published with a suffix ("… 실내체육관 A").
  const partial = Object.keys(VENUES).find((key) => raw.includes(key));
  return partial ? VENUES[partial] : raw;
}

export function englishSponsor(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "—";
  const exact = SPONSORS[raw];
  if (exact) return exact;
  const partial = Object.keys(SPONSORS).find((key) => raw.includes(key));
  return partial ? SPONSORS[partial] : raw;
}

/** `2026-2027` + Korean league title -> a stable English league name. */
export function teamLeagueTitle(seasonName: string): string {
  return `PBA Team League ${seasonName}`;
}

export function englishRoundStatus(status: string | null | undefined): string {
  const s = (status ?? "").trim();
  if (s === "진행중") return "In progress";
  if (s === "종료") return "Completed";
  if (s === "예정" || s === "진행예정") return "Upcoming";
  return s || "—";
}

export function translateKoreanTourTitle(rawTitle: string | null | undefined): string {
  const cleaned = cleanDisplayText(rawTitle);
  if (!cleaned) return "";
  if (!hasHangul(cleaned)) return cleaned;

  let out = cleaned;
  for (const [ko, en] of Object.entries(SPONSORS)) {
    out = out.replaceAll(ko, en);
  }
  out = out
    .replace(/제(\d+)차\s*투어/g, "Tour $1")
    .replace(/제(\d+)차/g, "No.$1")
    .replace(/월드\s*챔피언십/g, "World Championship")
    .replace(/챔피언십/g, "Championship")
    .replace(/개막전/g, "Opening Tour")
    .replace(/파이널/g, "Final")
    .replace(/드림투어/g, "PBA Dream Tour")
    .replace(/챌린지투어/g, "PBA Challenge Tour")
    .replace(/투어/g, "Tour")
    .replace(/채리티/g, "Charity")
    .replace(/한가위/g, "Hangawi")
    .replace(/하노이\s*오픈/g, "Hanoi Open")
    .replace(/팀리그/g, "Team League")
    .replace(/포스트시즌/g, "Postseason")
    .replace(/\s+/g, " ")
    .trim();
  return out;
}

export interface TourTitleEntry {
  titleEn: string;
  titleKo: string;
  seq: string;
}

/**
 * Translation lookups ship as pre-built artefacts in `./data`.
 *
 * Building them from the live API meant a 783 KB player fetch that takes ~8 s on
 * a cold cache, on every page that renders a champion name. The data changes
 * only when a new season's roster is published, so it is snapshotted instead:
 * refresh with `npm run refresh-data`.
 */
import tourTitles from "./data/tour-titles.json";
import playerNames from "./data/player-names.json";
import playerCodes from "./data/player-codes.json";

/** Tour code → English title. */
let tourTitleIndex: Map<string, TourTitleEntry> | null = null;

export function getTourTitleIndex(): Map<string, TourTitleEntry> {
  // The artefacts are static, so the map is built once per process. This used to
  // rebuild per call, and the champion columns call it per row.
  if (!tourTitleIndex) {
    const index = new Map<string, TourTitleEntry>();
    for (const [key, title] of Object.entries(tourTitles as Record<string, string>)) {
      if (title) index.set(key, { titleEn: title, titleKo: title, seq: key });
    }
    tourTitleIndex = index;
  }
  return tourTitleIndex;
}

/** Korean member name → English member name, for the champion columns. */
let playerNameIndex: Map<string, string> | null = null;

export function getPlayerNameIndex(): Map<string, string> {
  if (!playerNameIndex) {
    playerNameIndex = new Map(Object.entries(playerNames as Record<string, string>));
  }
  return playerNameIndex;
}

/** Normalized player name (KO, EN full, or EN short) → `MemCode`. */
let playerCodeIndex: Map<string, string> | null = null;
let playerAliasesByCodeIndex: Map<string, string[]> | null = null;

export function getPlayerCodeIndex(): Map<string, string> {
  if (!playerCodeIndex) {
    playerCodeIndex = new Map(Object.entries(playerCodes as Record<string, string>));
  }
  return playerCodeIndex;
}

/** `MemCode` → all known KO, EN full, and EN short names from the prebuilt roster map. */
export function getPlayerAliasesByCode(): Map<string, string[]> {
  if (!playerAliasesByCodeIndex) {
    const map = new Map<string, string[]>();
    for (const [alias, code] of getPlayerCodeIndex()) {
      if (!code || !alias) continue;
      let list = map.get(code);
      if (!list) {
        list = [];
        map.set(code, list);
      }
      if (!list.includes(alias)) list.push(alias);
    }
    playerAliasesByCodeIndex = map;
  }
  return playerAliasesByCodeIndex;
}

/** Resolve all known search aliases for a player by `MemCode` or display name. */
export function resolvePlayerAliases(
  memCode: string | null | undefined,
  displayName?: string | null,
): string[] {
  const code = memCode || resolvePlayerCode(displayName);
  const aliases = code ? (getPlayerAliasesByCode().get(code) ?? []) : [];
  if (!displayName) return aliases;
  const trimmed = displayName.trim();
  if (!trimmed || aliases.some((a) => a.toLowerCase() === trimmed.toLowerCase())) return aliases;
  return [trimmed, ...aliases];
}

let initialsCodeIndex: Map<string, string | null> | null = null;

function getInitialsCodeIndex(): Map<string, string | null> {
  if (initialsCodeIndex) return initialsCodeIndex;
  const index = new Map<string, string | null>();
  for (const [key, code] of getPlayerCodeIndex()) {
    if (hasHangul(key)) continue;
    const parts = key.split(/\s+/).filter(Boolean);
    if (parts.length < 2) continue;
    const surname = parts[parts.length - 1];
    const givenParts = parts
      .slice(0, -1)
      .flatMap((part) => part.split("-"))
      .filter(Boolean);
    if (givenParts.length < 2) continue;
    const initials = givenParts.map((part) => part[0]).join("");
    if (initials.length < 2 || initials.length > 4) continue;
    const alias = `${initials} ${surname}`;
    const existing = index.get(alias);
    if (existing === undefined) index.set(alias, code);
    else if (existing !== code) index.set(alias, null);
  }
  initialsCodeIndex = index;
  return index;
}

export function resolvePlayerCode(name: string | null | undefined): string | null {
  const cleaned = cleanDisplayText(name);
  if (!cleaned || isPlaceholder(cleaned)) return null;
  const codes = getPlayerCodeIndex();
  const key = cleaned.toLowerCase().replace(/\s+/g, " ");
  const direct = codes.get(key);
  if (direct) return direct;

  // Handle abbreviated English scoreboard names like "KH Cho" -> "keon-hwi cho" when unique.
  if (/^[a-z]{2,4}\s+[a-z][a-z'-]+$/i.test(key)) {
    const byInitials = getInitialsCodeIndex().get(key);
    if (byInitials) return byInitials;
  }

  // Handle abbreviated Korean names like "Q.응우옌" by resolving to official EN name first.
  if (hasHangul(cleaned)) {
    const en = lookupKoreanName(cleaned, getPlayerNameIndex());
    if (en) {
      const byEn = codes.get(en.toLowerCase().replace(/\s+/g, " "));
      if (byEn) return byEn;
    }
  }
  return null;
}

const DIRECTORY_TIER_SCORE: Record<string, number> = {
  PBA1: 100,
  LPBA1: 95,
  PBA2: 40,
  PBA3: 20,
};

/**
 * Resolve scoreboard player names (including abbreviated forms like "KH Cho"
 * that collide across divisions) by falling back to the cached player directory
 * weighted by active circuit tier and career prize/wins.
 */
export const resolveMatchPlayerCodes = cache(async (names: string[]): Promise<(string | null)[]> => {
  const direct = names.map((name) => resolvePlayerCode(name));
  if (direct.every(Boolean)) return direct;

  const list = await getPlayerDirectory();
  const norm = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

  return direct.map((code, idx) => {
    if (code) return code;
    const cleaned = cleanDisplayText(names[idx]);
    if (!cleaned || isPlaceholder(cleaned)) return null;
    const key = norm(cleaned);

    let best: { code: string; score: number } | null = null;
    for (const player of list) {
      const en = norm(player.PlayerNameEN || "");
      const enShort = norm(player.PlayerNameENShort || "");
      const ko = norm(player.PlayerNameKO || "");
      let matchScore = 0;

      if (en === key || enShort === key || ko === key) {
        matchScore = 200;
      } else if (/^[a-z]{2,4}\s+[a-z][a-z'-]+$/.test(key) && en) {
        const parts = en.split(" ").filter(Boolean);
        if (parts.length >= 2) {
          const surname = parts[parts.length - 1];
          const given = parts
            .slice(0, -1)
            .flatMap((part) => part.split("-"))
            .filter(Boolean);
          const initials = given.map((p) => p[0]).join("");
          if (`${initials} ${surname}` === key) matchScore = 150;
        }
      }

      if (matchScore > 0) {
        const tier = DIRECTORY_TIER_SCORE[player.LeagueCode] ?? 0;
        const merit =
          (Number(player.Prize) > 0 ? Math.log10(Number(player.Prize) + 1) * 5 : 0) +
          (Number(player.Win) || 0) * 0.25;
        const total = matchScore + tier + merit;
        if (!best || total > best.score) best = { code: player.MemCode, score: total };
      }
    }
    return best?.code ?? null;
  });
});

/**
 * The winner field uses a display abbreviation ("Q.응우옌") that never matches the
 * directory's full Korean name, so a miss falls back to a suffix lookup.
 */
const KoreanInitialPattern = /^[A-Za-z가-힣]\.\s*/;

export function lookupKoreanName(champion: string, index: Map<string, string>): string | null {
  const raw = cleanDisplayText(champion);
  if (!raw || isPlaceholder(raw) || !hasHangul(raw)) return null;

  const finish = (candidate: string): string => cleanPlayerName(candidate);

  const exact = index.get(raw);
  if (exact && !hasHangul(exact) && !isPlaceholder(exact)) {
    const cleaned = finish(exact);
    if (cleaned) return cleaned;
  }

  const withoutInitial = raw.replace(KoreanInitialPattern, "").trim();
  if (withoutInitial && withoutInitial !== raw) {
    const direct = index.get(withoutInitial);
    if (direct && !hasHangul(direct) && !isPlaceholder(direct)) {
      const cleaned = finish(direct);
      if (cleaned) return cleaned;
    }
  }

  const needle = withoutInitial || raw;
  for (const [ko, en] of index) {
    if (ko.endsWith(needle) && !hasHangul(en) && !isPlaceholder(en)) {
      const cleaned = finish(en);
      if (cleaned) return cleaned;
    }
  }
  return null;
}

export function resolveKoreanName(champion: string, index: Map<string, string>): string {
  const raw = cleanDisplayText(champion);
  if (!raw || isPlaceholder(raw)) return "";

  const matched = lookupKoreanName(raw, index);
  if (matched) return matched;

  const cleaned = cleanPlayerName(raw);
  if (!cleaned || isPlaceholder(cleaned)) return "";
  return hasHangul(cleaned) ? romanizeKoreanName(cleaned) : cleaned;
}

/** Prefer the official English directory spelling for a Team League player when available. */
export function resolveOfficialTeamPlayer<
  T extends { name: string; nameEn: string; raw: { 이름?: string; 외국이름?: string } },
>(player: T, index: Map<string, string>): T {
  const rawKo = [player.raw.이름, player.raw.외국이름].find((v) => v && hasHangul(v));
  if (!rawKo) return player;
  const official = lookupKoreanName(rawKo, index);
  if (official) return { ...player, name: official, nameEn: official };
  if (hasHangul(player.name)) {
    const romanized = resolveKoreanName(rawKo, index);
    if (romanized) return { ...player, name: romanized, nameEn: romanized };
  }
  return player;
}

/** Resolve a tour row's Korean title and champion into English where possible. */
export function resolveTourLabels(rows: {
  title: string;
  champion: string;
  code: string | number;
}[]): { title: string; champion: string; championCode: string | null }[] {
  const titles = getTourTitleIndex();
  const names = getPlayerNameIndex();
  return rows.map((row) => {
    const entry = titles.get(String(row.code));
    const title = cleanDisplayText(entry?.titleEn) || translateKoreanTourTitle(row.title);
    const champion = resolveKoreanName(row.champion, names);
    const championCode = resolvePlayerCode(row.champion) ?? resolvePlayerCode(champion);
    return {
      title,
      champion,
      championCode,
    };
  });
}
