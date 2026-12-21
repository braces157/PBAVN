import { cache } from "react";
import { keepAlive } from "../background";
import { cleanDisplayText } from "../format";
import { normalizeTeam } from "../normalize";
import { getTeamLeagueRounds, getTeamLeagueSeasons, getTeamPlayerStats, getTeamStandings } from "./api";
import { FIXTURES_ARCHIVE_TTL, FIXTURES_IN_PLAY_TTL, readRoundFixtures } from "./team-matches";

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

export async function readEventTeamRound(matchCode: string, seasonCode: string, fresh = false) {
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
    readFixtures: () => readRoundFixtures(matchCode, round.라운드, fresh ? 0 : ttl),
  };
}

export async function getEventTeamRound(matchCode: string, seasonCode: string, fresh = false) {
  const details = await readEventTeamRound(matchCode, seasonCode, fresh);
  if (!details) return null;
  const { season, round, readFixtures } = details;
  return { season, round, loadFixtures: async () => (await readFixtures()) ?? [] };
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
