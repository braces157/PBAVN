import { getTeamLeagueRounds, getTeamLeagueSeasons, getTeamMatchMatrix, getTeamRoster } from "@/lib/pba/api";
import { getBoutInnings, getFixtureBouts, getRoundFixtures, FIXTURES_IN_PLAY_TTL, FIXTURES_ARCHIVE_TTL } from "@/lib/pba/team-matches";
import { getPlayerNameIndex, getTeamBoard, resolveKoreanName, resolveOfficialTeamPlayer, resolvePlayerCode, englishRoundStatus } from "@/lib/pba/service";
import { matchMatrix, normalizeTeam, normalizeTeamPlayer, normalizeTeamProfile } from "@/lib/normalize";
import { eventArtUrl } from "@/lib/event-art";
import { matchRosterPlayer, matchTeamByNameOrLogo } from "@/lib/team-links";
import { fmtRange } from "@/lib/format";
import { avg, comp, facts, filter, join, kst, link, metric, opt, pba, pct, pick, str, type Params, type Page, type Section } from "./presentation";

const views = [opt("standings","Standings"),opt("fixtures","Fixtures"),opt("players","Player stats"),opt("club","Clubs"),opt("matrix","Head to head")];

async function context(q: Params, needRound: boolean) {
  const seasons = await getTeamLeagueSeasons();
  const season = seasons.find(s => s.시즌코드 === q.season) ?? seasons[0];
  if (!season) return null;
  const rounds = await getTeamLeagueRounds(season.리그코드);
  const selected = rounds.find(r => str(r.라운드코드) === q.round)
    ?? (needRound ? rounds.find(r => r.진행상황 === "진행중") ?? rounds[0] : undefined);
  const options = rounds.map(r => opt(r.라운드코드, join("Round " + r.라운드, englishRoundStatus(r.진행상황))));
  if (!needRound) options.unshift(opt("0","Overall"));
  const seasonCode = season.시즌코드;
  const roundCode = str(selected?.라운드코드 || 0);
  return {
    round: selected, season: seasonCode, roundCode, rounds,
    ttl: selected?.진행상황 === "진행중" ? FIXTURES_IN_PLAY_TTL : FIXTURES_ARCHIVE_TTL,
    params: { seasonCode, leagueCode: str(season.리그코드), roundCode },
    filters: [
      filter("season","Season",seasonCode,seasons.map(s => opt(s.시즌코드,s.시즌명)),["round","club"]),
      filter("round","Round",roundCode,options),
    ],
  };
}

export async function teams(q: Params): Promise<Page> {
  const view = pick(views,q.view).value;
  const ctx = await context(q,view === "fixtures");
  if (!ctx) return { title: "Team League", sections: [], partial: true };
  const { season, roundCode, params, round, ttl } = ctx;
  const [board, roster, matrix, fixtures] = await Promise.all([
    getTeamBoard(season,params.leagueCode,roundCode),getTeamRoster(params),
    view === "matrix" || view === "club" ? getTeamMatchMatrix(params) : [],
    round && (view === "fixtures" || view === "club") ? getRoundFixtures(roundCode,round.라운드,ttl) : [],
  ]);
  const standings = board.standings.map(normalizeTeam);
  const profiles = roster.map(normalizeTeamProfile);
  const clubs = new Map(standings.map(t => [t.code, t.name]));
  if (!clubs.size) profiles.forEach(t => clubs.set(t.code,t.name));
  const codes = [...clubs.entries()].map(([code,name]) => opt(code,name));
  const club = clubs.has(q.club ?? "") ? q.club : view === "club" ? codes[0]?.value : undefined;
  const name = (code: string | null, fallback: string) => clubs.get(code || "") || fallback;
  const teamLink = (code: string) => link("teams",{ season,round:roundCode,club:code,view:"club" });
  const names = getPlayerNameIndex();
  const filters = [filter("view","Table",view,views,["club"]), ...ctx.filters];
  const sections: Section[] = [];
  const actions = [];
  if (view !== "standings" && codes.length) {
    filters.push(filter("club","Club",club ?? "all",view === "club" ? codes : [opt("all","All clubs"), ...codes]));
  }
  if (view === "standings") {
    sections.push({ title:"Standings", kind:"rank", rows: standings.map(t => ({
      rank:t.rank, title:t.name, photo:eventArtUrl(t.logo,128) ?? t.logo, value:t.points + " pts", detail: "AVG " + avg(t.average),
      subtitle:join(t.wins + " W", t.draws + " D", t.losses + " L"), note:join(t.setWins + "–" + t.setLosses + " sets",pct(t.winRate)),
      to:teamLink(t.code),
    })) });
    sections.push({ title:"Rounds", rows:ctx.rounds.map(r => ({
      title:"Round " + r.라운드, subtitle:fmtRange(r.시작일자,r.종료일자), note:r.경기장소, value:englishRoundStatus(r.진행상황),
      to:link("teams",{ view:"fixtures",season,round:r.라운드코드 }),
    })) });
  }
  if (view === "club" && club) {
    const p = profiles.find(t => t.code === club);
    const t = standings.find(t => t.code === club);
    sections.push(facts(name(club,"Club"),{ Coach:p?.coach, Base:p?.base, Sponsor:p?.sponsor, Description:p?.description,
      Rank:t?.rank, Points:t?.points, Matches:t?.matches, Wins:t?.wins, Draws:t?.draws, Losses:t?.losses, "Win rate":pct(t?.winRate),
      "Sets won":t?.setWins, "Sets lost":t?.setLosses,"Set ratio":avg(t?.setRatio),
      "Points for":t?.pointsFor,"Points against":t?.pointsAgainst,"Points ratio":avg(t?.pointRatio),
      "High run":t?.highRun,Average:avg(t?.average) }));
    actions.push({ title:"Club fixtures",to:link("teams",{ season,round:roundCode,view:"fixtures",club }) });
  }
  if (view === "players" || view === "club") {
    const players = board.players.map(normalizeTeamPlayer).filter(p => !club || p.teamCode === club)
      .map(p => resolveOfficialTeamPlayer(p,names));
    const metrics = [opt("average","Average"),opt("winRate","Win rate"),opt("highRun","High run"),
      opt("pointsFor","Points"),opt("sets","Sets"),opt("bankShotRate","Bank shot rate")];
    const key = pick(metrics,q.stat).value as "average" | "winRate" | "highRun" | "pointsFor" | "sets" | "bankShotRate";
    filters.push(filter("stat","Sort",key,metrics));
    players.sort((a,b) => b[key] - a[key]);
    sections.push({ title:"Player statistics", kind:"rank", rows:players.map((p,i) => ({
      title:p.name,player:pba(p.code),rank:i+1,subtitle:join(p.team,p.isCaptain ? "Captain" : ""),
      value:key === "average" ? avg(p.average) : key.endsWith("Rate") ? pct(p[key]) : metric(p[key]),
      detail:"HR " + p.highRun,
      note:join(p.setWins + "–" + p.setLosses + " sets", p.singlesWins + "–" + p.singlesLosses + " singles",
        p.doublesWins + "–" + p.doublesLosses + " doubles", "AVG " + avg(p.average), "Win " + pct(p.winRate),
        "Bank " + pct(p.bankShotRate), "Attack " + pct(p.attackRate), "First shot " + pct(p.firstShotRate)),
    })) });
  }
  if (view === "matrix" || view === "club") {
    const table = matchMatrix(matrix,new Map(profiles.map(t => [t.rosterCode,t.code])));
    sections.push({ title:"Club head to head", rows:[...table].flatMap(([pair,cell]) => {
      const [a,b] = pair.split("|");
      if (!clubs.has(a) || !clubs.has(b)) return [];
      if (club && club !== a && club !== b) return [];
      return [{ title: join("Wins",cell.draws + " draws"), sides: [
        { name:name(a,a),score:str(cell.wins),note:cell.setWins + " sets" },
        { name:name(b,b),score:str(cell.losses),note:cell.setLosses + " sets" },
      ] }];
    }) });
  }
  if (view === "fixtures" || view === "club") {
    const rows = fixtures.filter(f => !club || f.home.clubCode === club || f.away.clubCode === club)
      .sort((a,b) => (a.playedAt || "").localeCompare(b.playedAt || ""));
    sections.push({ title:"Round fixtures", rows:rows.map(f => ({
      title:f.played ? "Result" : "Fixture", at:kst(f.playedAt),
      sides:[f.home,f.away].map(s => ({ name:name(s.clubCode,s.name),score:f.played ? str(s.sets) : "",winner:s.won,
        note:s.average ? "AVG " + avg(s.average) : undefined })),
      to:f.gameNo ? link("fixture",{season, round:roundCode,id:f.gameNo}) : undefined,
    })) });
  }
  return { title:"Team League", subtitle:round ? join(fmtRange(round.시작일자,round.종료일자),round.경기장소) : undefined,
    filters,sections,actions,refresh:round?.진행상황 === "진행중" ? 90 : undefined };
}

export async function fixture(q: Params): Promise<Page> {
  const ctx = await context(q,true);
  if (!ctx?.round) return { title:"Team fixture",partial:true,sections:[] };
  const { season,round,roundCode,ttl } = ctx;
  const [match,board,roundGames] = await Promise.all([
    getFixtureBouts(roundCode,round.라운드,q.id!,ttl),getTeamBoard(season,ctx.params.leagueCode,roundCode),
    getRoundFixtures(roundCode,round.라운드,ttl),
  ]);
  if (!match) return { title:"Team fixture",sections:[],empty:"No games published for this fixture." };
  const game = roundGames.find(g => g.gameNo === q.id);
  const standings = board.standings.map(normalizeTeam);
  const names = getPlayerNameIndex();
  const clubs = [match.homeName,match.awayName].map((n,i) => {
    const code = (i ? game?.away : game?.home)?.clubCode;
    return standings.find(t => t.code === code) ?? matchTeamByNameOrLogo(standings,n,i ? match.awayLogo : match.homeLogo);
  });
  const players = board.players.map(normalizeTeamPlayer).map(p => resolveOfficialTeamPlayer(p,names))
    .filter(p => p.code).map(p => ({ code:p.code,name:p.name,nameEn:p.nameEn,team:p.teamCode,rawKo:p.raw.이름 || p.raw.외국이름 }));
  const roster = clubs.map(club => players.filter(p => p.team === club?.code));
  const player = (n:string,i:number) => {
    const found = matchRosterPlayer(n,roster[i]) ?? matchRosterPlayer(n,players);
    return { title:found?.name || resolveKoreanName(n,names), player:pba(found?.code || resolvePlayerCode(n)) };
  };
  const hero = [match.homeName,match.awayName].map((n,i) => ({
    name:clubs[i]?.name || n, score:str(i ? match.awaySets : match.homeSets), winner:(i ? game?.away : game?.home)?.won,
    note:"AVG " + avg(i ? match.awayAverage : match.homeAverage),
    photo:eventArtUrl(i ? match.awayLogo : match.homeLogo,128),
  }));
  const opts = match.bouts.map(b => opt(b.setNo,"Game " + b.setNo));
  const chosen = pick(opts,q.set);
  const bout = match.bouts.find(b => str(b.setNo) === chosen?.value);
  const sections: Section[] = [{ title:"Games", rows:match.bouts.map(b => ({
    title:join("Game " + b.setNo,b.format?.replace(/^GP(9|11|15)$/, "Race to $1")),at:kst(b.playedAt),
    sides:b.sides.map((s,i) => ({ name:s.names.map(n => player(n,i).title).join(" / ") || "TBD",score:str(s.points),
      winner:s.won, note:join("AVG " + avg(s.average),"HR " + metric(s.highRun), metric(s.innings) + " inn") })),
    to:link("fixture",{season,round:roundCode,id:q.id,set:b.setNo}),
  })) }];
  if (bout) {
    const innings = await getBoutInnings(bout.tgCode);
    sections.push({ title:"Game " + bout.setNo + " · Players",rows:bout.sides.flatMap((s,i) =>
      s.names.map(n => ({...player(n,i),subtitle:hero[i]?.name}))) });
    if (innings) sections.push({ title:"Game " + bout.setNo + " · Innings",kind:"innings",labels:hero.map(p=>p.name),
      rows:innings.rows.map(r => ({ ...comp(str(r.inning),r.sides[0]?.total,r.sides[1]?.total),
        note:r.sides.map(s=>s ? "+" + s.score : "–").join("  /  ") })) });
  }
  return { title:"Team fixture",subtitle:join("Round " + round.라운드,game?.playedAt ? game.playedAt + " KST" : ""),hero,sections,
    filters:chosen ? [filter("set","Innings",chosen.value,opts)] : [],
    actions:[{title:"All fixtures",to:link("teams",{view:"fixtures",season,round:roundCode})}],
    refresh:round.진행상황 === "진행중" && !game?.played ? 30 : undefined };
}
