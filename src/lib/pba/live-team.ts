import { fetchTeamFragment } from "./http";
import { parseLiveTeamFixtures, type LiveTeamFixture } from "./team-live-parse";
import { getPlayerNameIndex, resolveKoreanName } from "./player-identity";
import { hasHangul } from "../format";
import type { LiveMatch } from "./live";

function teamFixtureToLiveMatch(
  fixture: LiveTeamFixture,
  clubs: ClubIndex,
  playerNames: Map<string, string>,
): LiveMatch {
  return {
    key: `team-${fixture.sides.map((side) => side.clubCode ?? side.nameKo).join("-")}-${fixture.setNo ?? 0}`,
    pstCode: "",
    watchUrl: fixture.watchUrl,
    sides: fixture.sides.map((side) => ({
      // Terminal club IDs (25501) differ from standings codes (T000xx) embedded in logos.
      name: clubs.nameFor(side.nameKo, side.logo) ?? side.nameKo,
      setsWon: side.sets ?? 0,
      points: side.points,
      innings: fixture.innings,
      average: side.average,
      highRun: side.highRun,
      logo: side.logo,
    })),
    latestSet: { setNo: fixture.setNo ?? 0, gameType: null, target: null },
    // The fixture score persists when the points reset at the start of each bout.
    fixtureScore: fixture.sides.map((side) => side.sets ?? 0),
    completedSets: [],
    competition: "Team League",
    venue: fixture.venue,
    players: fixture.sides.map((side) => (side.player ? resolveKoreanName(side.player, playerNames) : null)),
    bouts: fixture.bouts.map((bout) => ({
      ...bout,
      // A doubles pair arrives as one string ("김재근,임정숙"); each name is
      // translated on its own so the separator survives.
      sides: bout.sides.map((side) => ({
        ...side,
        name: side.name
          .split(",")
          .map((part) => resolveKoreanName(part.trim(), playerNames))
          .join(", "),
      })),
    })),
  };
}

interface ClubIndex {
  /** English name for a club, matched on its standings code or its Korean name. */
  nameFor: (koreanName: string, logo: string | null) => string | null;
}

// When a logo lacks the standings code, join Korean and English standings by code.
async function clubIndex(): Promise<ClubIndex> {
  const englishByCode = new Map<string, string>();
  const codeByKorean = new Map<string, string>();
  try {
    const { getTeamLeagueRounds, getTeamStandings, getTeamStandingsKorean } = await import("./api");

    const seasons = await sharedTeamSeasons();
    const season = seasons[0];
    if (!season) throw new Error("no team season");

    const rounds = await getTeamLeagueRounds(season.리그코드);
    const ordered = [
      ...rounds.filter((round) => round.진행상황 === "진행중"),
      ...rounds.filter((round) => round.진행상황 !== "진행중").reverse(),
    ].slice(0, 2);

    for (const round of ordered) {
      const roundCode = String(round.라운드코드);
      const [english, korean] = await Promise.all([
        getTeamStandings({ seasonCode: season.시즌코드, leagueCode: String(season.리그코드), roundCode }),
        getTeamStandingsKorean({ seasonCode: season.시즌코드, leagueCode: String(season.리그코드), roundCode }),
      ]);

      for (const raw of english) {
        const code = (raw.팀코드 ?? "").toUpperCase();
        if (code) englishByCode.set(code, (raw.팀단축명 || raw.이름 || "").trim());
      }
      for (const raw of korean) {
        const code = (raw.팀코드 ?? "").toUpperCase();
        if (!code) continue;
        for (const spelling of [raw.이름, raw.팀단축명]) {
          const korean2 = (spelling ?? "").trim();
          if (korean2) codeByKorean.set(korean2, code);
        }
      }
      if (englishByCode.size > 0) break;
    }
  } catch {
    // An unreachable standings read leaves the published Korean names in place.
  }

  return {
    nameFor(koreanName, logo) {
      const logoCode = logo ? /T\d{5}/i.exec(logo)?.[0]?.toUpperCase() : null;
      const code = logoCode && englishByCode.has(logoCode) ? logoCode : codeByKorean.get(koreanName) ?? null;
      const english = code ? englishByCode.get(code) : null;
      return english || null;
    },
  };
}

// Club and player lookups request the same seasons concurrently on each live poll.
let teamSeasonsFlight: Promise<Awaited<ReturnType<typeof import("./api").getTeamLeagueSeasons>>> | null =
  null;

function sharedTeamSeasons() {
  if (!teamSeasonsFlight) {
    teamSeasonsFlight = import("./api")
      .then((api) => api.getTeamLeagueSeasons())
      .finally(() => {
        teamSeasonsFlight = null;
      });
  }
  return teamSeasonsFlight;
}

let cachedTeamNames: { map: Map<string, string>; expires: number } | null = null;

// Keep directory spellings and fill gaps such as LPBA doubles partners from the club roster.
async function teamPlayerNames(): Promise<Map<string, string>> {
  const now = Date.now();
  if (cachedTeamNames && cachedTeamNames.expires > now) {
    return cachedTeamNames.map;
  }
  const index = new Map(getPlayerNameIndex());
  try {
    const { getTeamPlayerStats } = await import("./api");
    const seasons = await sharedTeamSeasons();
    const season = seasons[0];
    if (!season) return index;
    const rows = await getTeamPlayerStats({
      seasonCode: season.시즌코드,
      leagueCode: String(season.리그코드),
      roundCode: "0",
    });
    for (const row of rows) {
      const a = (row.이름 ?? "").trim();
      const b = (row.외국이름 ?? "").trim();
      const korean = hasHangul(a) ? a : hasHangul(b) ? b : "";
      const english = a && !hasHangul(a) ? a : b && !hasHangul(b) ? b : "";
      if (korean && english && !index.has(korean)) index.set(korean, english);
    }
    cachedTeamNames = { map: index, expires: now + 10 * 60 * 1000 };
  } catch {
    // A missing roster leaves the names as published.
  }
  return index;
}

/** What the team terminal is publishing right now, if anything. */
export async function getTeamLive(revalidate: number, limit: number): Promise<{ matches: LiveMatch[]; reachable: boolean }> {
  const html = await fetchTeamFragment("/mob/ko/live.asp", {
    method: "GET",
    revalidate,
    timeoutMs: 10_000,
  });
  if (html === null) return { matches: [], reachable: false };
  const fixtures = parseLiveTeamFixtures(html);
  if (fixtures.length === 0) return { matches: [], reachable: true };

  const [clubs, players] = await Promise.all([clubIndex(), teamPlayerNames()]);
  return {
    matches: fixtures.slice(0, limit).map((fixture) => teamFixtureToLiveMatch(fixture, clubs, players)),
    reachable: true,
  };
}
