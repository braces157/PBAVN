import { getCachedActiveTournament, getCachedTournamentSync, getUmbTournaments } from "./catalog";
import { isUmbOffline } from "./http";
import { attachTournamentTitles, fetchTournamentMatchesParsed } from "./matches";
import { matchPbaPlayerCode } from "./player-bridge";
import { normalizeCountryToIso2 } from "./player-identity";
import { getUmbPlayerByNo, getUmbPlayerIndex } from "./player-index";
import { getUmbRankings, rankingByName, rankingIndex } from "./rankings";
import { sortUmbMatchesChronologically } from "./soop-parse";
import type {
  UmbMatch,
  UmbPlayerDetails,
  UmbPlayerHero,
  UmbPlayerProfile,
  UmbPlayerSummary,
  UmbRankingsData,
  UmbTournament,
} from "./types";

let playersDirectoryCache: {
  rankingsRef: UmbRankingsData;
  result: { reachable: boolean; editionLabel: string; players: UmbPlayerSummary[] };
} | null = null;

/**
 * Full UMB player directory joining the local `players.json` archive with
 * live UMB WorldPlayers rankings and PBA crossover IDs.
 */
export async function getUmbPlayers(): Promise<{
  reachable: boolean;
  editionLabel: string;
  players: UmbPlayerSummary[];
}> {
  const rankings = await getUmbRankings();
  if (playersDirectoryCache && playersDirectoryCache.rankingsRef === rankings) {
    return playersDirectoryCache.result;
  }

  const index = getUmbPlayerIndex();
  const rankByPlayerNo = rankingIndex(rankings).byPlayerNo;

  const players: UmbPlayerSummary[] = index.map((entry) => {
    const rankRow = rankByPlayerNo.get(entry.playerNo) ?? null;
    return {
      ...entry,
      worldRank: rankRow?.pos ?? null,
      worldPoints: rankRow?.points ?? null,
      pbaMemCode: matchPbaPlayerCode({ nameKo: entry.nameKo, nameEn: entry.nameEn }),
    };
  });

  players.sort((a, b) => {
    if (a.worldRank !== null && b.worldRank !== null) {
      if (a.worldRank !== b.worldRank) return a.worldRank - b.worldRank;
    } else if (a.worldRank !== null) {
      return -1;
    } else if (b.worldRank !== null) {
      return 1;
    }
    if (b.matches !== a.matches) return b.matches - a.matches;
    const avgDiff = (b.average ?? -1) - (a.average ?? -1);
    if (avgDiff !== 0) return avgDiff;
    return a.playerNo - b.playerNo;
  });

  const result = {
    reachable: rankings.reachable,
    editionLabel: rankings.editionLabel,
    players,
  };
  playersDirectoryCache = { rankingsRef: rankings, result };
  return result;
}

/**
 * Instant zero-network player hero snapshot from local `players.json` + PBA crossover index.
 * Ideal for `generateMetadata()` and immediate first-paint Hero rendering before `<Suspense>` streams details.
 */
export function getUmbPlayerHero(playerNo: number): UmbPlayerHero | null {
  if (!Number.isInteger(playerNo) || playerNo <= 0) return null;
  const entry = getUmbPlayerByNo(playerNo);
  if (!entry) return null;

  const pbaMemCode = matchPbaPlayerCode({ nameKo: entry.nameKo, nameEn: entry.nameEn });
  return {
    ...entry,
    pbaMemCode,
  };
}

/**
 * Async live details for `<Suspense>` streaming on `/umb/players/[playerNo]`:
 * kicks off `entry.recentGameNos` in parallel with `getUmbRankings()` and `getUmbTournaments()` at t=0.
 */
export async function getUmbPlayerDetails(playerNo: number): Promise<UmbPlayerDetails | null> {
  const hero = getUmbPlayerHero(playerNo);
  if (!hero) return null;

  if (isUmbOffline()) {
    return {
      reachable: false,
      playerNo,
      photoUrl: hero.photoUrl,
      worldRank: null,
      worldPoints: null,
      recentMatches: [],
      upcomingMatches: [],
      tournamentsPlayed: [],
    };
  }

  // Kick off rankings, tournament catalog, AND up to 4 events in 1 single parallel wave at t=0.
  const cachedActive = getCachedActiveTournament();
  const initialGameNos = [
    ...new Set([...(cachedActive ? [cachedActive.gameNo] : []), ...hero.recentGameNos]),
  ].slice(0, 4);
  const initialFetchedSet = new Set(initialGameNos);

  const [rankings, catalog, initialEvents] = await Promise.all([
    getUmbRankings(),
    getUmbTournaments(),
    Promise.all(
      initialGameNos.map(async (gno) => {
        const cachedTournament = getCachedTournamentSync(gno);
        // Historical events in `players.json` are FINISHED unless catalog explicitly says PLAYING.
        const isPlaying = cachedTournament?.status.toUpperCase() === "PLAYING";
        const matches = await fetchTournamentMatchesParsed(gno, { isFinished: !isPlaying });
        return { gameNo: gno, matches, fetchedAsFinished: !isPlaying };
      }),
    ),
  ]);

  const tournamentByGameNo = new Map(catalog.tournaments.map((t) => [t.gameNo, t]));
  const activeTournament =
    catalog.tournaments.find((t) => t.status.toUpperCase() === "PLAYING") ?? null;

  // Fetch the active live tournament if it wasn't in `recentGameNos` (or was misclassified as finished on cold boot).
  const fetchedByGameNo = new Map<number, { matches: UmbMatch[] | null }>();
  for (const ev of initialEvents) {
    fetchedByGameNo.set(ev.gameNo, { matches: ev.matches });
  }

  if (activeTournament) {
    const existingActive = initialEvents.find((ev) => ev.gameNo === activeTournament.gameNo);
    if (!initialFetchedSet.has(activeTournament.gameNo) || existingActive?.fetchedAsFinished) {
      const activeMatches = await fetchTournamentMatchesParsed(activeTournament.gameNo, {
        isFinished: false,
      });
      fetchedByGameNo.set(activeTournament.gameNo, { matches: activeMatches });
    }
  }

  const rankRow = rankingIndex(rankings).byPlayerNo.get(playerNo) ??
    rankingByName(rankings, hero.nameEn, normalizeCountryToIso2(hero.nationality));

  const upcomingRaw: Array<UmbMatch & { tournamentTitle: string }> = [];
  const recentRaw: Array<UmbMatch & { tournamentTitle: string }> = [];
  let livePhoto: string | null = hero.photoUrl;
  const appearedGameNos = new Set<number>(hero.recentGameNos);
  let anyEventOk = false;

  for (const [gameNo, { matches }] of fetchedByGameNo) {
    if (matches !== null) anyEventOk = true;
    if (!matches || matches.length === 0) continue;

    const tournament = tournamentByGameNo.get(gameNo) ?? null;
    const titled = attachTournamentTitles(matches, tournament);
    for (const m of titled) {
      const side = m.players.find((p) => p.playerNo === playerNo);
      if (!side) continue;
      appearedGameNos.add(gameNo);
      if (!livePhoto && side.photoUrl) livePhoto = side.photoUrl;

      const withTitle: UmbMatch & { tournamentTitle: string } = {
        ...m,
        tournamentTitle: tournament?.titleEn ?? m.titleEn ?? "",
      };
      if (m.status.toUpperCase() === "FINISHED") {
        recentRaw.push(withTitle);
      } else {
        upcomingRaw.push(withTitle);
      }
    }
  }

  const upcomingMatches = sortUmbMatchesChronologically(upcomingRaw) as Array<
    UmbMatch & { tournamentTitle: string }
  >;
  const recentMatches = (
    sortUmbMatchesChronologically(recentRaw) as Array<UmbMatch & { tournamentTitle: string }>
  )
    .reverse()
    .slice(0, 25);

  const tournamentsPlayed = [...appearedGameNos]
    .map((gno) => tournamentByGameNo.get(gno))
    .filter((t): t is UmbTournament => Boolean(t))
    .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.gameNo - a.gameNo);

  const reachable = rankings.reachable || catalog.reachable || anyEventOk;

  return {
    reachable,
    playerNo,
    photoUrl: livePhoto,
    worldRank: rankRow?.pos ?? null,
    worldPoints: rankRow?.points ?? null,
    recentMatches,
    upcomingMatches,
    tournamentsPlayed,
  };
}

/**
 * Detailed UMB player profile: career totals from `players.json`, live WorldPlayers
 * ranking, PBA cross-tour code, upcoming active-event matches, and recent results.
 */
export async function getUmbPlayerProfile(playerNo: number): Promise<UmbPlayerProfile | null> {
  const hero = getUmbPlayerHero(playerNo);
  if (!hero) return null;

  const details = await getUmbPlayerDetails(playerNo);
  if (!details) return null;

  return {
    reachable: details.reachable,
    player: {
      ...hero,
      photoUrl: details.photoUrl,
      worldRank: details.worldRank,
      worldPoints: details.worldPoints,
    },
    recentMatches: details.recentMatches,
    upcomingMatches: details.upcomingMatches,
    tournamentsPlayed: details.tournamentsPlayed,
  };
}
