import { fetchTeamFragment } from "./http";
import { parseLiveTeamFixtures, type LiveTeamFixture } from "./team-live-parse";
import { getPlayerNameIndex, resolveKoreanName } from "./player-identity";
import { hasHangul } from "../format";
import type { LiveMatch } from "./live";

/** A team-league live fixture as the same shape a tour scorecard produces. */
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
      // The team terminal names clubs in Korean, and its club ids (`25501`) are a
      // different key space from the standings' `T000xx`. The logo file name
      // carries the standings code, so that is the join when there is one; the
      // published Korean name is the fallback, never a guess.
      name: clubs.nameFor(side.nameKo, side.logo) ?? side.nameKo,
      setsWon: side.sets ?? 0,
      points: side.points,
      innings: fixture.innings,
      average: side.average,
      highRun: side.highRun,
      logo: side.logo,
    })),
    // A team fixture is scored over six bouts, and this is the bout on the table.
    latestSet: { setNo: fixture.setNo ?? 0, gameType: null, target: null },
    // What the scoreboard's right-hand column shows: games won so far. The set
    // counts below are individual bouts and would read as 0–0 at the start of
    // every bout, which is not the state of the fixture.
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

/**
 * How the live page's clubs map onto the site's English club names.
 *
 * Three hops, because no single feed carries both spellings:
 *
 *   1. the live page publishes a Korean club name and, for some clubs, a logo
 *      file whose name carries the standings code (`T00020_LOGO_300.png`);
 *   2. the Korean standings table maps that Korean name to its `T000xx` code;
 *   3. the English standings table (the site's ordinary read) maps the code to
 *      the English name it already prints in every table.
 *
 * A club that cannot be traced through all three keeps the name the live page
 * published. Nothing is guessed from a similarity.
 */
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

/**
 * Korean → English for everyone on a team-league scoresheet.
 *
 * Two sources, because they cover different people: the committed directory
 * index holds the PBA members (1,700 names, no network), and the team-league
 * roster feed holds the club squads — which is where the LPBA players on a
 * doubles pairing are found. The index wins where it already knows the name, so
 * a PBA member keeps the spelling the rest of the site prints.
 */
/**
 * One read of the team-league seasons per flight. `clubIndex` and
 * `teamPlayerNames` both start from it, and they run concurrently inside every
 * live poll that found a team fixture — without sharing, a cold window fetches
 * the same endpoint twice per poll.
 */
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
