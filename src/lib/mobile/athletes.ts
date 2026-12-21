import { playerResult } from "../match.ts";
import { getHeadToHead, getPlayerCareerRank, getPlayerChampionships, getPlayerSeasonRank, getPlayerSeasonStats, getPlayerTourStats } from "@/lib/pba/api";
import type { RawHeadToHead } from "@/lib/pba/types";
import { aggregateH2H } from "@/lib/pba/head-to-head";
import { getPlayerCached, getPlayerMatchHistory, getPlayerTeamClub, getSeasonCircuitRanks, translateKoreanTourTitle } from "@/lib/pba/service";
import { getUmbPlayerProfile } from "@/lib/umb/service";
import { findUmbPlayerInIndex } from "@/lib/umb/player-index";
import { leagueName, normalizePlayer, normalizePlayerStat, statLeagueCode, type PlayerStatLine } from "@/lib/normalize";
import { fmtRange } from "@/lib/format";
import { photoUrl } from "@/lib/photo";
import { bracketRow, worldRow } from "./tournaments";
import { avg, cash, comp, facts, filter, join, link, metric, opt, pba, pct, pick, seasonFor, seasonOptions, str, umb, type Page, type Params, type Section } from "./presentation";

const rank = (n?: number | null) => n && n > 0 ? "#" + n : undefined;
const record = (w: number, l: number, d = 0) => w + " W · " + l + " L" + (d ? " · " + d + " D" : "");
const line = (s: PlayerStatLine) => ({
  "Matches": metric(s.matches), "Record": record(s.wins,s.losses), "Win rate": pct(s.winRate),
  "Sets won": metric(s.setWins), "Sets lost": metric(s.setLosses), "Average": avg(s.average),
  "High run": metric(s.highRun), "Innings": metric(s.innings), "Points": metric(s.points),
  "1-point shots": metric(s.onePoint), "2-point shots": metric(s.twoPoint), "Bank shots": metric(s.bankShots),
  "Bank shot rate": pct(s.bankShotRate), "Long runs": metric(s.longRunCount), "Long run rate": pct(s.longRunRate),
  "First shot": pct(s.firstShotRate), "Attack success": pct(s.attackRate),
  "Attacks made": metric(s.attackMade), "Attempts": metric(s.attackTried), "Shootout wins": pct(s.shootoutRate),
});

export async function athlete(q: Params): Promise<Page> {
  const memCode = q.id!;
  const [raw,{ season, seasonFilter }] = await Promise.all([getPlayerCached(memCode),seasonFor(q)]);
  if (!raw) return { title: "Player", sections: [], empty: "Player record unavailable." };
  const p = normalizePlayer(raw);
  const pbaType = statLeagueCode(p.league);
  const input = { memCode, seasonCode: season, pbaType };
  const hero = [{ name: p.name, player: pba(p.code), nation: p.nation, photo: photoUrl(p.photoPath,256), note: leagueName(pbaType) }];
  if (q.view === "history") {
    const history = await getPlayerMatchHistory({ ...input, nameEn: raw.PlayerNameEN, nameEnShort: raw.PlayerNameENShort });
    const choices = [opt("all","All results"), opt("win","Wins"), opt("loss","Losses"), opt("so","Shootouts")];
    const result = pick(choices,q.result).value;
    const outcomes = history.matches.map(m => playerResult(m, memCode));
    const won = outcomes.filter(outcome => outcome === "win").length;
    const lost = outcomes.filter(outcome => outcome === "loss").length;
    const rows = history.matches.filter((m,i) => {
      if (result === "so") return outcomes[i] !== null && !m.isPointsFormat &&
        m.sides.length === 2 && m.sides.every(s => s.sets === 2);
      return result === "all" || outcomes[i] === result;
    }).map(bracketRow);
    return {
      title: "Match history", subtitle: join(p.name, history.toursSearched + " events", record(won,lost)),
      partial: history.partial || history.toursFailed > 0,
      filters: [seasonFilter,filter("result","Result",result,choices)],
      sections: [{ title: "Matches", rows }],
    };
  }
  const [stats, tours, titles, standings, career, team, ranks] = await Promise.all([
    getPlayerSeasonStats(input),getPlayerTourStats(input),getPlayerChampionships(memCode),
    getPlayerSeasonRank(input),getPlayerCareerRank(memCode),getPlayerTeamClub(memCode),getSeasonCircuitRanks(season,pbaType),
  ]);
  const world = findUmbPlayerInIndex({ nameEn: p.name, nameKo: p.nameKo, federation: p.nation });
  const actions = [
    { title: "Match history", to: link("athlete",{ id: memCode, season, view: "history" }) },
    { title: "Compare", to: link("duel",{ a: memCode }) },
  ];
  if (team) actions.push({ title: team.teamName, to: link("teams",{ club: team.teamCode, season: team.seasonCode, view: "club" }) });
  if (world) actions.push({ title: "UMB profile", to: link("world-player",{ id: world.playerNo }) });
  const sections: Section[] = [
    facts("Career", {
      Circuit: leagueName(pbaType), Nation: p.nation, Born: p.birth, "Korean name": p.nameKo, Club: team?.teamName,
      Record: record(p.wins,p.losses,p.draws), Average: avg(p.average), "High run": p.highRun,
      "Bank shot rate": pct(p.bankShotRate), Events: career?.참가횟수, Titles: career?.우승횟수 ?? titles.length,
      "Prize money": cash(career?.상금 ?? p.prize), "Prize rank": rank(p.prizeRank),
      "Ranking points": metric(career?.랭킹포인트 ?? p.points), "Points rank": rank(p.pointsRank),
    }),
  ];
  if (stats) {
    const stat = normalizePlayerStat(stats);
    const calculated = ranks.get(memCode);
    sections.push(facts(season + " season", { ...line(stat), "Prize money": cash(standings?.상금),
      "Ranking points": standings?.랭킹포인트, Titles: standings?.우승횟수, Events: standings?.참가대회 }));
    sections.push(facts("Circuit ranks", {
      Average: rank(stat.ranks.average), "High run": rank(stat.ranks.highRun), "Win rate": rank(calculated?.winRate),
      "Total points": rank(calculated?.points), "Bank shot": rank(stat.ranks.bankShotRate),
      "Long run": rank(stat.ranks.longRunRate), Attack: rank(stat.ranks.attackRate),
      "First shot": rank(stat.ranks.firstShotRate), Shootout: rank(calculated?.shootoutRate),
      Prize: rank(standings?.상금순위 ?? stat.ranks.prize), "Ranking points": rank(standings?.랭킹포인트순위 ?? stat.ranks.rankingPoints),
    }));
  }
  sections.push({ title: "Tour results", rows: tours.map(t => {
    const s = normalizePlayerStat(t);
    return { title: translateKoreanTourTitle(t.TourTitleEn || t.TourTitle) || "Tour " + t.TourCode,
      subtitle: join(s.matches ? s.matches + (s.matches === 1 ? " match" : " matches") : "",
        t.하이런 != null ? "HR " + s.highRun : "", cash(t.상금)),
      note: join(t.뱅크샷비율 != null ? "Bank " + pct(s.bankShotRate) : "", t.공격성공률 != null ? "Attack " + pct(s.attackRate) : ""),
      value: avg(t.에버리지), detail: "average",
      to: t.TourCode ? link("rankings",{ league: pbaType, season, tour: t.TourCode }) : undefined };
  }) }, { title: "Championships", rows: titles.map(t => ({ title: t.TourTitleEn || t.TourTitle, subtitle: t.SeasonTitle })) });
  return { title: "Player statistics", hero, actions, sections, filters: [seasonFilter] };
}

export async function worldPlayer(q: Params): Promise<Page> {
  const profile = await getUmbPlayerProfile(Number(q.id));
  if (!profile) return { title: "UMB player", sections: [], empty: "Profile unavailable." };
  const p = profile.player;
  return {
    title: "UMB statistics", partial: !profile.reachable,
    hero: [{ name: p.nameEn || p.nick, player: umb(p.playerNo), nation: p.nationality, photo: p.photoUrl, note: p.nationality }],
    actions: p.pbaMemCode ? [{ title: "PBA profile", to: link("athlete", { id: p.pbaMemCode }) }] : [],
    sections: [
      facts("Career", { "World rank": rank(p.worldRank), "Ranking points": p.worldPoints, Matches: p.matches,
        Record: record(p.wins,p.losses,p.draws), Average: avg(p.average), "High run": p.bestHighRun,
        Points: p.totalScore, Innings: p.totalInnings, Events: p.eventsCount, "Last match": p.lastMatchDate }),
      { title: "Upcoming", rows: profile.upcomingMatches.map(m => ({ ...worldRow(m), subtitle: m.tournamentTitle })) },
      { title: "Recent matches", rows: profile.recentMatches.map(m => ({ ...worldRow(m), subtitle: m.tournamentTitle })) },
      { title: "Tournaments", rows: profile.tournamentsPlayed.map(t => ({ title: t.titleEn || t.titleKo,
        subtitle: join(t.cityEn,fmtRange(t.startDate,t.endDate)), to: link("world-event",{ id: t.gameNo }) })) },
    ],
  };
}

export async function comparison(q: Params): Promise<Page> {
  const [one,two] = await Promise.all([getPlayerCached(q.a!),getPlayerCached(q.b!)]);
  if (!one || !two) return { title: "Head to head", sections: [], empty: "The player profiles are unavailable." };
  const a = normalizePlayer(one), b = normalizePlayer(two);
  const [pbaType, other] = [a,b].map(p => statLeagueCode(p.league));
  const seasons = seasonOptions();
  const options = [opt("all","All seasons"), ...seasons];
  const season = pick(options,q.season).value;
  const active = season === "all" ? seasons[0].value : season;
  const [games,statA,statB] = await Promise.all([
    pbaType !== other ? [] : Promise.all((season === "all" ? seasons.map(s => s.value) : [season])
      .map(seasonCode => getHeadToHead({ memberCode1:a.code,memberCode2:b.code,seasonCode,pbaType }))),
    getPlayerSeasonStats({ memCode:a.code, seasonCode:active, pbaType }),
    getPlayerSeasonStats({ memCode:b.code, seasonCode:active, pbaType:other }),
  ]);
  const valid: RawHeadToHead[] = games.flatMap(g => g ? [g] : []);
  const h = season === "all" ? aggregateH2H(valid) : valid[0];
  const labels = [a.name,b.name];
  const sections: Section[] = [];
  if (h) sections.push({ title: "Head to head", kind: "compare", labels, rows: [
    comp("Wins",h.player1_wins,h.player2_wins),comp("Sets won",h.player1_set_wins,h.player2_set_wins),
    comp("Average",avg(h.player1_average),avg(h.player2_average)),comp("High run",h.player1_hr,h.player2_hr),
    comp("Innings",h.player1_inn,h.player2_inn),comp("Points",h.player1_total_score,h.player2_total_score),
    comp("Attack success",pct(h.player1_success_rate),pct(h.player2_success_rate)),
    comp("Closing rate",pct(h.player1_closing_rate),pct(h.player2_closing_rate)),
    comp("1-point shots",h.player1_1point,h.player2_1point),comp("2-point shots",h.player1_2point,h.player2_2point),
    comp("2-point rate",pct(h.player1_2point_rate),pct(h.player2_2point_rate)),
    comp("Long runs",h.player1_long_cnt,h.player2_long_cnt),comp("Long run rate",pct(h.player1_long_rate),pct(h.player2_long_rate)),
    comp("First shot",pct(h.player1_first_shot_rate),pct(h.player2_first_shot_rate)),
  ] });
  if (statA || statB) {
    const s1 = line(normalizePlayerStat(statA)), s2 = line(normalizePlayerStat(statB));
    sections.push({ title: active + " season", kind: "compare", labels, rows:
      (Object.keys(s1) as (keyof typeof s1)[]).map(key => comp(key, statA ? s1[key] : null, statB ? s2[key] : null)) });
  }
  sections.push({ title: "Career", kind: "compare", labels, rows: [
    comp("Wins",a.wins,b.wins), comp("Losses",a.losses,b.losses), comp("Draws",a.draws,b.draws),
    comp("Average",avg(a.average),avg(b.average)),comp("High run",a.highRun,b.highRun),
    comp("Bank shot rate",pct(a.bankShotRate),pct(b.bankShotRate)),comp("Prize money",cash(a.prize),cash(b.prize)),
    comp("Ranking points",metric(a.points),metric(b.points)),
  ] });
  return { title: "Compare players", subtitle: h ? h.total_matches + " meetings" : "No recorded meetings for this selection",
    hero: [a,b].map((p,i) => ({ name:p.name,player:pba(p.code),nation:p.nation,photo:photoUrl(p.photoPath,256),
      score: h ? str(i ? h.player2_wins : h.player1_wins) : undefined, note:h ? "wins" : leagueName(p.league) })),
    filters: [filter("season","Season",season,options)], sections };
}
