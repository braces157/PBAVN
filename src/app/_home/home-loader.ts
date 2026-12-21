import { getActiveTeamSeason, getCurrentSeason, getLeaders, getRankingBoard } from "@/lib/pba/service";
import { getPressList, getTeamStandings } from "@/lib/pba/api";
import { getDayBoard } from "@/lib/pba/matches-on-day";
import { getLiveFeed } from "@/lib/pba/live";
import { getRoundFixtures, FIXTURES_ARCHIVE_TTL, FIXTURES_IN_PLAY_TTL, type TeamFixture } from "@/lib/pba/team-matches";
import { calendarEvents } from "@/lib/pba/calendar";
import { normalizeArticle, normalizeTeam } from "@/lib/normalize";
import { isoDay, kstDay, shiftIsoDay } from "@/lib/format";
import { translateArticleSummaries } from "@/lib/translate";

export async function loadHome() {
  const today = kstDay();
  const yesterday = shiftIsoDay(today, -1);
  const tomorrow = shiftIsoDay(today, 1);

  const events = calendarEvents();
  const liveEvents = events.filter((e) => e.status === "live");
  const upcomingEvents = events.filter(
    (e) => e.status === "upcoming" && (isoDay(e.start) ?? "") >= today,
  );
  const completedEvents = events.filter((e) => e.status === "completed").reverse();

  const seasonPromise = getCurrentSeason();
  const teamSeasonPromise = getActiveTeamSeason();

  const seasonBundlePromise = seasonPromise.then((s) =>
    Promise.all([
      getRankingBoard({ kind: "point", leagueCode: "PBA1", season: s.SeasonCode }),
      getRankingBoard({ kind: "point", leagueCode: "LPBA1", season: s.SeasonCode }),
      getRankingBoard({ kind: "prize", leagueCode: "PBA1", season: s.SeasonCode }),
      getLeaders(s.SeasonCode, "PBA1"),
    ]),
  );

  const teamBundlePromise = teamSeasonPromise.then((ts) => {
    if (!ts) return [[], []] as [ReturnType<typeof normalizeTeam>[], TeamFixture[]];
    const lr = ts.liveRound;
    return Promise.all([
      getTeamStandings({
        seasonCode: ts.season.시즌코드,
        leagueCode: String(ts.season.리그코드),
        roundCode: lr ? String(lr.라운드코드) : "0",
      }).then((rows) => rows.map(normalizeTeam)),
      lr
        ? getRoundFixtures(
            String(lr.라운드코드),
            lr.라운드,
            lr.진행상황 === "진행중" ? FIXTURES_IN_PLAY_TTL : FIXTURES_ARCHIVE_TTL,
          )
        : Promise.resolve([] as TeamFixture[]),
    ]);
  });

  const articlesPromise = getPressList(1, 12).then(async ({ list }) =>
    translateArticleSummaries(list.map(normalizeArticle), 155),
  );

  const [
    feed,
    yesterdayBoard,
    todayBoard,
    tomorrowBoard,
    [pbaPointsRank, lpbaPointsRank, prizeRank, leaders],
    articles,
    teamSeason,
    [standings, roundFixtures],
  ] = await Promise.all([
    getLiveFeed(),
    getDayBoard(yesterday),
    getDayBoard(today),
    getDayBoard(tomorrow),
    seasonBundlePromise,
    articlesPromise,
    teamSeasonPromise,
    teamBundlePromise,
  ]);

  return {
    today, yesterday, tomorrow, liveEvents, upcomingEvents, completedEvents,
    feed, yesterdayBoard, todayBoard, tomorrowBoard, pbaPointsRank, lpbaPointsRank,
    prizeRank, leaders, articles, teamSeason, standings, roundFixtures,
  };
}

export type HomeData = Awaited<ReturnType<typeof loadHome>>;
