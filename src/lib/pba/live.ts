/**
 * The live match centre.
 *
 * Two circuits publish "what is on the table right now", on two different
 * hosts, and an earlier version of this module only knew about one of them:
 *
 *   PBA / LPBA tours   app.pbatour.org live board → scorecards by PSTCode
 *   Team League        team.pbatour.org/mob/ko/live.asp → a fixture block with
 *                      club names, sets won, the points in the set being played,
 *                      the player on the table and the broadcast link
 *
 * The tour board answers an empty fragment for a team-league round, so a site
 * that reads only that board reports "no match in play" while a franchise
 * fixture is running. Both surfaces are therefore read, and whichever has a
 * match supplies the feed. The result is a single list of `LiveMatch`, so the
 * board component does not need to know which host answered.
 *
 * Nothing is inferred: a side that the terminal has not named stays unnamed, and
 * a score the page did not publish is null rather than zero.
 */

import { IN_PLAY, getLiveBoard, getScorecard } from "./scoreboard";
import { fetchHtmlFragment, fetchTeamFragment } from "./http";
import { parseLiveTourCards, type LiveTourCard, type LiveTourSide } from "./day-cards-parse";
import { parseLiveTeamFixtures, type LiveBout, type LiveTeamFixture } from "./team-live-parse";
import { getPlayerNameIndex, resolveKoreanName, resolvePlayerCode } from "./service";
import { cleanPlayerName, hasHangul } from "../format";
import { normalizeNationCode } from "../flag";
import { photoUrl } from "../photo";
import { analyseSet, inferActiveLiveSide, inferLatestSetBreaker } from "../match";
import type { AnalysedSet } from "../match";

export interface LiveSide {
  name: string;
  memCode?: string | null;
  nation?: string | null;
  photo?: string | null;
  setsWon: number;
  /** Points in the latest set on the table. */
  points: number | null;
  innings: number | null;
  average?: number | null;
  highRun?: number | null;
  /** Active points scored in the current visit, when published by the live board. */
  currentRun?: number | null;
  logo?: string | null;
  /** True when this side broke first in the current set (`선공`). */
  broke?: boolean;
  /** True when this side has already won the latest set. */
  won?: boolean;
}

/** Which feed answered, so the page can say where the numbers come from. */
export type LiveSource = "tour-terminal" | "team-terminal" | "none";

export interface LiveMatch {
  /** A stable key for lists: the scorecard code, or a team fixture identifier. */
  key: string;
  /** The scorecard code for a tour match; empty for a team fixture. */
  pstCode: string;
  watchUrl: string | null;
  sides: LiveSide[];
  /** Index (`0` or `1`) of the side currently in its inning at the table, when determinable. */
  activeSide?: 0 | 1 | null;
  /** The set being played, when the feed says which one. */
  latestSet: { setNo: number; gameType: string | null; target: number | null };
  /** Completed sets, oldest first, as points per side. */
  completedSets: number[][];
  /** "Team League" when the fixture came from the team terminal. */
  competition?: string;
  /** Inferred circuit code from set targets or feed origin (`PBA1`, `LPBA1`, `TLG`). */
  circuit?: "PBA1" | "LPBA1" | "TLG";
  venue?: string | null;
  /** The player (or doubles pair) on the table for each side, when published. */
  players?: (string | null)[];
  /**
   * Games won so far, for a match scored as a series of bouts (a team fixture).
   * Absent for an individual match, whose `setsWon` already is that figure.
   */
  fixtureScore?: number[];
  /** Every bout of a team fixture the terminal lists, newest first. */
  bouts?: LiveBout[];
}

export interface LiveFeed {
  available: boolean;
  matches: LiveMatch[];
  /**
   * False when neither board answered at all. An unreachable scoreboard is not
   * an idle one, and the UI must not print "no match in play" for it.
   */
  reachable: boolean;
  /** Raw text of the tour board, used only when nothing could be read from it. */
  lines: string[];
  fetchedAt: string;
  source: string;
  /** Which surface the matches came from. */
  origin: LiveSource;
}

/** Enough to cover a full 8-table stadium session without dropping live tables. */
const MAX_MATCHES = 8;

interface LivePlayerMeta {
  memCode: string;
  nation: string | null;
  photo: string | null;
  leagueCode: string;
  rankScore: number;
}

interface LivePlayerDirectory {
  byCode: Map<string, LivePlayerMeta>;
  byName: Map<string, LivePlayerMeta[]>;
  byInitials: Map<string, LivePlayerMeta[]>;
}

let cachedPlayerDir: { dir: LivePlayerDirectory; expires: number } | null = null;
let playerDirFlight: Promise<LivePlayerDirectory | null> | null = null;
const cachedPlayerProfile = new Map<
  string,
  { meta: { photo: string | null; nation: string | null }; expires: number }
>();

async function getLivePlayerProfileMeta(
  memCode: string,
): Promise<{ photo: string | null; nation: string | null } | null> {
  const now = Date.now();
  const hit = cachedPlayerProfile.get(memCode);
  if (hit && hit.expires > now) return hit.meta;
  try {
    const api = await import("./api");
    const row = await api.getPlayer(memCode);
    if (!row) return null;
    const meta = {
      photo: photoUrl(row.ImgURLBig, 160) ?? photoUrl(row.ImgURL, 160),
      nation: normalizeNationCode(row.NationCode),
    };
    cachedPlayerProfile.set(memCode, { meta, expires: now + 30 * 60 * 1000 });
    return meta;
  } catch {
    return null;
  }
}

const TIER_WEIGHT: Record<string, number> = {
  PBA1: 100,
  LPBA1: 95,
  PBA2: 40,
  PBA3: 20,
};

function normLookupKey(value: string | null | undefined): string {
  return cleanPlayerName(value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function initialsAliasOf(enName: string): string | null {
  const parts = enName.split(" ").filter(Boolean);
  if (parts.length < 2) return null;
  const surname = parts[parts.length - 1];
  const given = parts
    .slice(0, -1)
    .flatMap((part) => part.split("-"))
    .filter(Boolean);
  if (given.length < 2) return null;
  const initials = given.map((part) => part[0]).join("");
  if (initials.length < 2 || initials.length > 4) return null;
  return `${initials} ${surname}`;
}

async function getLivePlayerDirectory(): Promise<LivePlayerDirectory | null> {
  const now = Date.now();
  if (cachedPlayerDir && cachedPlayerDir.expires > now) {
    return cachedPlayerDir.dir;
  }
  if (!playerDirFlight) {
    playerDirFlight = import("./api")
      .then((api) => api.getPlayers({ page: 1, pageSize: 2000 }))
      .then(({ list }) => {
        const byCode = new Map<string, LivePlayerMeta>();
        const byName = new Map<string, LivePlayerMeta[]>();
        const byInitials = new Map<string, LivePlayerMeta[]>();
        const push = (map: Map<string, LivePlayerMeta[]>, key: string, meta: LivePlayerMeta) => {
          if (!key) return;
          const bucket = map.get(key);
          if (bucket) {
            if (!bucket.some((entry) => entry.memCode === meta.memCode)) bucket.push(meta);
          } else {
            map.set(key, [meta]);
          }
        };

        for (const row of list) {
          const code = (row.MemCode ?? "").trim();
          if (!code) continue;
          const tier = TIER_WEIGHT[row.LeagueCode] ?? 0;
          const merit =
            (Number(row.Prize) > 0 ? Math.log10(Number(row.Prize) + 1) * 5 : 0) +
            (Number(row.Win) || 0) * 0.25;
          const meta: LivePlayerMeta = {
            memCode: code,
            nation: normalizeNationCode(row.NationCode),
            photo: photoUrl(row.ImgURLBig, 160) ?? photoUrl(row.ImgURL, 160),
            leagueCode: row.LeagueCode || "",
            rankScore: tier + merit,
          };
          byCode.set(code, meta);
          const en = normLookupKey(row.PlayerNameEN);
          const enShort = normLookupKey(row.PlayerNameENShort);
          const ko = normLookupKey(row.PlayerNameKO);
          push(byName, en, meta);
          push(byName, enShort, meta);
          push(byName, ko, meta);
          const alias = initialsAliasOf(en);
          if (alias) push(byInitials, alias, meta);
        }

        const dir: LivePlayerDirectory = { byCode, byName, byInitials };
        if (byCode.size > 0) {
          cachedPlayerDir = { dir, expires: Date.now() + 30 * 60 * 1000 };
        }
        return dir;
      })
      .catch(() => null)
      .finally(() => {
        playerDirFlight = null;
      });
  }
  return playerDirFlight;
}

function pickLivePlayerMeta(
  dir: LivePlayerDirectory | null,
  memCode: string | null,
  displayName: string,
  rawName: string,
  circuit?: "PBA1" | "LPBA1" | "TLG",
): LivePlayerMeta | null {
  if (!dir) return null;
  if (memCode) {
    const direct = dir.byCode.get(memCode);
    if (direct) return direct;
  }

  const pickBest = (candidates: LivePlayerMeta[] | undefined): LivePlayerMeta | null => {
    if (!candidates || candidates.length === 0) return null;
    const scoped =
      circuit && circuit !== "TLG"
        ? candidates.filter((c) => c.leagueCode === circuit)
        : candidates;
    const pool = scoped.length > 0 ? scoped : candidates;
    let best = pool[0];
    for (let i = 1; i < pool.length; i++) {
      if (pool[i].rankScore > best.rankScore) best = pool[i];
    }
    return best;
  };

  for (const name of [displayName, rawName]) {
    const key = normLookupKey(name);
    if (!key) continue;
    const byExact = pickBest(dir.byName.get(key));
    if (byExact) return byExact;
    const byInit = pickBest(dir.byInitials.get(key));
    if (byInit) return byInit;
  }
  return null;
}

function matchLiveTourSide(
  card: LiveTourCard | undefined,
  memCode: string | null,
  displayName: string,
  rawName: string,
): LiveTourSide | null {
  if (!card || card.sides.length === 0) return null;
  if (memCode) {
    const byCode = card.sides.find((s) => s.memCode && s.memCode === memCode);
    if (byCode) return byCode;
  }
  const keys = [normLookupKey(displayName), normLookupKey(rawName)].filter(Boolean);
  for (const key of keys) {
    const byName = card.sides.find((s) => normLookupKey(s.name) === key);
    if (byName) return byName;
  }
  return null;
}

function toLiveMatch(
  pstCode: string,
  watchUrl: string | null,
  analysed: AnalysedSet[],
  liveCard?: LiveTourCard,
  playerDir?: LivePlayerDirectory | null,
): LiveMatch | null {
  if (analysed.length === 0) return null;

  const latest = analysed[analysed.length - 1];
  const won = analysed.reduce<number[]>((acc, set) => {
    set.sides.forEach((side) => {
      if (side.won) acc[side.index] = (acc[side.index] ?? 0) + 1;
    });
    return acc;
  }, []);

  const hasPbaTarget = analysed.some((set) => set.target === 15 || set.gameType?.toUpperCase() === "GP15");
  const hasLpbaTarget =
    !hasPbaTarget &&
    analysed.some(
      (set) =>
        set.target === 11 ||
        set.target === 9 ||
        set.target === 25 ||
        /^(?:GP11|GP9|GP25)$/i.test(set.gameType ?? ""),
    );
  const circuit: "PBA1" | "LPBA1" | undefined = hasPbaTarget
    ? "PBA1"
    : hasLpbaTarget
      ? "LPBA1"
      : undefined;

  let terminalTurnSide: 0 | 1 | null = null;
  const mappedSides: LiveSide[] = latest.sides.map((side, index) => {
    const displayName = cleanPlayerName(side.name) || side.name;
    const directCode = resolvePlayerCode(displayName) ?? resolvePlayerCode(side.name);
    const meta = pickLivePlayerMeta(playerDir ?? null, directCode, displayName, side.name, circuit);
    const resolvedCode = directCode ?? meta?.memCode ?? null;
    const cardSide = matchLiveTourSide(liveCard, resolvedCode, displayName, side.name);
    if (cardSide?.isTurn && (index === 0 || index === 1)) {
      terminalTurnSide = index;
    }
    const nation = meta?.nation ?? cardSide?.nation ?? null;
    return {
      name: displayName,
      memCode: resolvedCode ?? cardSide?.memCode ?? null,
      ...(nation ? { nation } : {}),
      ...(meta?.photo ? { photo: meta.photo } : {}),
      setsWon: won[index] ?? 0,
      points: side.points,
      innings: side.innings,
      ...(side.average != null ? { average: side.average } : {}),
      ...(side.highRun != null ? { highRun: side.highRun } : {}),
      ...(cardSide?.currentRun != null && cardSide.currentRun > 0
        ? { currentRun: cardSide.currentRun }
        : {}),
      ...(side.broke ? { broke: true } : {}),
      ...(side.won ? { won: true } : {}),
    };
  });

  const activeSide =
    terminalTurnSide ?? inferActiveLiveSide(latest.sides, inferLatestSetBreaker(analysed));

  return {
    key: `match-${pstCode}`,
    pstCode,
    watchUrl,
    circuit,
    activeSide,
    sides: mappedSides,
    latestSet: { setNo: latest.setNo, gameType: latest.gameType, target: latest.target },
    completedSets: analysed.slice(0, -1).map((set) => set.sides.map((side) => side.points)),
  };
}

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
async function getTeamLive(revalidate = IN_PLAY): Promise<{ matches: LiveMatch[]; reachable: boolean }> {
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
    matches: fixtures.slice(0, MAX_MATCHES).map((fixture) => teamFixtureToLiveMatch(fixture, clubs, players)),
    reachable: true,
  };
}

async function readLiveFeed(tourCode = "", fresh = false): Promise<LiveFeed> {
  const ttl = fresh ? 0 : IN_PLAY;
  // Both surfaces are read together: which one has a match is not known in
  // advance, and they cost one request each.
  const [board, team] = await Promise.all([getLiveBoard(tourCode, ttl), getTeamLive(ttl)]);

  const selected = board.refs.slice(0, MAX_MATCHES);
  const cardsByPst = new Map<string, LiveTourCard>();
  let playerDir: LivePlayerDirectory | null = null;
  if (selected.length > 0) {
    // Reuses the exact `live_info.asp` response just cached by `getLiveBoard` (0 extra upstream calls).
    // Never let a cold 2000-player directory fetch (~8s upstream) stall live scores; race with a short budget
    // while letting the background flight finish warming `cachedPlayerDir` for the next poll.
    let dirTimer: ReturnType<typeof setTimeout> | undefined;
    const dirWithBudget = Promise.race([
      getLivePlayerDirectory(),
      new Promise<null>((resolve) => {
        dirTimer = setTimeout(() => resolve(null), 1_500);
      }),
    ]).finally(() => {
      if (dirTimer) clearTimeout(dirTimer);
    });
    const [liveHtml, dir] = await Promise.all([
      fetchHtmlFragment(
        `/mob/contest_new/code_behind/live_info.asp?TourCode=${encodeURIComponent(tourCode)}&LangCode=en`,
        { revalidate: ttl, timeoutMs: 7_000, allowEmpty: true },
      ),
      dirWithBudget,
    ]);
    playerDir = dir;
    for (const card of parseLiveTourCards(liveHtml)) {
      cardsByPst.set(card.pstCode, card);
    }
  }

  const tourMatches = (
    await Promise.all(
      selected.map(async (ref) => {
        const scorecard = await getScorecard(ref.pstCode, ttl);
        if (scorecard.sets.length === 0) return null;
        // Turn data is not fetched here: the list is polled every 20 seconds and
        // the scorecard already carries the set scores a live reader needs.
        return toLiveMatch(
          ref.pstCode,
          ref.watchUrl,
          scorecard.sets.map((set) => analyseSet(set, null)),
          cardsByPst.get(ref.pstCode),
          playerDir,
        );
      }),
    )
  ).filter((match): match is LiveMatch => match !== null);

  // Directory `indexList` can omit players (e.g., past page cap or inactive tier);
  // backfill missing photos/nations from the cached individual player profile endpoint.
  const missingCodes = new Set<string>();
  for (const match of tourMatches) {
    for (const side of match.sides) {
      if (side.memCode && !side.photo) missingCodes.add(side.memCode);
    }
  }
  if (missingCodes.size > 0) {
    const profileMap = new Map<string, { photo: string | null; nation: string | null }>();
    let profileTimer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      Promise.all(
        [...missingCodes].map(async (code) => {
          const meta = await getLivePlayerProfileMeta(code);
          if (meta) profileMap.set(code, meta);
        }),
      ),
      new Promise<void>((resolve) => {
        profileTimer = setTimeout(resolve, 1_500);
      }),
    ]).finally(() => {
      if (profileTimer) clearTimeout(profileTimer);
    });
    for (const match of tourMatches) {
      for (const side of match.sides) {
        if (!side.memCode) continue;
        const meta = profileMap.get(side.memCode);
        if (!meta) continue;
        if (!side.photo && meta.photo) side.photo = meta.photo;
        if (meta.nation) side.nation = meta.nation;
      }
    }
  }

  const origin: LiveSource =
    tourMatches.length > 0 ? "tour-terminal" : team.matches.length > 0 ? "team-terminal" : "none";

  // Both terminals can answer at once; the label names every surface that has
  // matches on the wire, not just the first one.
  const surfaces = [
    ...(tourMatches.length > 0 ? ["app.pbatour.org scoring terminal"] : []),
    ...(team.matches.length > 0 ? ["team.pbatour.org live board"] : []),
  ];

  return {
    available: tourMatches.length > 0 || team.matches.length > 0,
    reachable: board.reachable || team.reachable,
    matches: [...tourMatches, ...team.matches],
    lines: board.lines.slice(0, 40),
    fetchedAt: new Date().toISOString(),
    source: surfaces.length > 0 ? surfaces.join(" + ") : "app.pbatour.org scoring terminal",
    origin,
  };
}

/**
 * Concurrent reads of the same wire share one flight.
 *
 * The feed is polled every 20 seconds from every open tab, and the home page
 * reads it in two places (header and wire panel) of one render. The underlying
 * `unstable_cache` stores results but does not single-flight a cold or expired
 * window, so without this guard N simultaneous callers fire N identical fan-outs
 * at the terminals — a dozen upstream requests each. The map holds only the
 * promises in flight; it is empty at rest.
 */
const inFlight = new Map<string, Promise<LiveFeed>>();

export function getLiveFeed(tourCode = "", options: { fresh?: boolean } = {}): Promise<LiveFeed> {
  const fresh = Boolean(options.fresh);
  const flightKey = `${tourCode}:${fresh ? "1" : "0"}`;
  const existing = inFlight.get(flightKey);
  if (existing) return existing;

  const flight = readLiveFeed(tourCode, fresh).finally(() => inFlight.delete(flightKey));
  inFlight.set(flightKey, flight);
  return flight;
}
