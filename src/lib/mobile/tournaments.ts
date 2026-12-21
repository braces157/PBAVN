import { calendarEvent, calendarForSeason, previousActiveDay } from "@/lib/pba/calendar";
import { getRanking, getTournamentDetail } from "@/lib/pba/api";
import { getEventMatches, type BracketMatch } from "@/lib/pba/bracket";
import { getDayBoard } from "@/lib/pba/matches-on-day";
import { getPlayerNameIndex, resolveKoreanName } from "@/lib/pba/service";
import type { TourMatch } from "@/lib/pba/match-search";
import { getUmbScheduleData, getUmbTournaments } from "@/lib/umb/service";
import type { UmbMatch } from "@/lib/umb/types";
import { describeUmbStage, isMatchFinished, isMatchLive } from "@/components/domain/umb/umb-format";
import { leagueName, normalizeEvent } from "@/lib/normalize";
import { cleanPlayerName, fmtDate, fmtRange, isoDay, kstDay, parseIsoDay } from "@/lib/format";
import { avg, cash, facts, filter, join, kst, leagues, link, metric, opt, pba, pick, seasonFor, str, umb, type Page, type Params, type Row, type Section } from "./presentation";

const matchMeta = (average: number | null, highRun: number | null) =>
  join(average != null && "AVG " + avg(average) || "", highRun != null && "HR " + highRun || "");

export function bracketRow(m: BracketMatch | TourMatch): Row {
  const live = "live" in m && m.live;
  const history = "tourTitle" in m;
  const played = m.sides.some(s => s.won || s.sets != null);
  const names = getPlayerNameIndex();
  return {
    title: join(m.round, "table" in m && m.table ? "Table " + m.table : "", live ? "Live" : ""),
    subtitle: history ? m.tourTitle : undefined,
    at: kst(m.scheduledAt),
    note: !kst(m.scheduledAt) ? join(history && m.tourStartDate ? "Event started " + fmtDate(m.tourStartDate) : "",
      m.scheduledAt ? m.scheduledAt + " KST" : "") : undefined,
    sides: m.sides.map(s => ({
      name: resolveKoreanName(s.name, names) || "TBD", player: pba(s.memCode),
      score: played ? str(s.sets) : "", winner: s.won, note: matchMeta(s.average, s.highRun),
    })),
    to: /^\d+$/.test(m.pstCode) ? link("score", { id: m.pstCode, live: live ? 1 : undefined,
      a:m.sides[0]?.memCode,b:m.sides[1]?.memCode }) : undefined,
  };
}

function worldStage(name: string) {
  const stage = describeUmbStage("",name);
  const labels: Record<string,string> = { SF:"Semi-final", QF:"Quarter-final", "FINAL-16":"Round of 16", L32:"Round of 32" };
  return labels[stage.key] ?? stage.label;
}

export function worldRow(m: UmbMatch): Row {
  const finished = isMatchFinished(m);
  const live = isMatchLive(m);
  return {
    title: join(worldStage(m.stageName), m.groupName && m.stageType !== "FINALS" ? "Group " + m.groupName : "",
      m.tableNo > 0 ? "Table " + m.tableNo : "", live ? "Live" : ""),
    at: m.kickoffIso,
    note: !m.kickoffIso ? m.datetime : undefined,
    sides: m.players.map(p => ({
      name: p.nameEn || p.nick || p.nameKo || "TBD", nation: p.nationality, player: umb(p.playerNo),
      score: finished || live ? str(p.score) + (p.extScore ? " (" + p.extScore + ")" : "") : "",
      winner: p.result === "WIN", note: finished ? matchMeta(p.average, p.highRun1) : "",
    })),
    to: m.matchNo > 0 ? link("world-score", { id: m.matchNo, game: m.gameNo > 0 ? m.gameNo : undefined }) : undefined,
  };
}

export async function calendar(q: Params): Promise<Page> {
  const options = [opt("all", "All PBA circuits"), ...leagues, opt("TLG", "Team League"), opt("UMB", "UMB World")];
  const league = pick(options, q.league).value;
  const filters = [filter("league", "Competition", league, options, ["season", "day"])];
  if (league === "UMB") {
    const { reachable, tournaments } = await getUmbTournaments();
    const years = [opt("all", "All years"), ...Array.from(new Set(tournaments.map(t => t.startDate.slice(0,4))))
      .filter(s => /^\d{4}$/.test(s)).sort().reverse().map(y => opt(y, y))];
    const year = pick(years, q.season).value;
    filters.push(filter("season", "Year", year, years));
    const selected = tournaments.filter(t => year === "all" || t.startDate.startsWith(year));
    const sections: Section[] = [];
    for (const status of ["PLAYING", "NEXT", "FINISHED"]) {
      const entries = selected.filter(t => status === "NEXT" ? !["PLAYING","FINISHED"].includes(t.status) : t.status === status);
      entries.sort((a,b) => (status === "FINISHED" ? -1 : 1) * a.startDate.localeCompare(b.startDate));
      sections.push({ title: status === "PLAYING" ? "In progress" : status === "NEXT" ? "Coming up" : "Completed",
        rows: entries.map(t => ({ title: t.titleEn || t.titleKo, subtitle: join(t.cityEn, t.countryCode),
          note: fmtRange(t.startDate,t.endDate), photo: t.logoUrl, to: t.gameNo > 0 ? link("world-event", { id: t.gameNo }) : undefined })) });
    }
    return { title: "UMB tournaments", filters, partial: !reachable, sections,
      actions: [{ title:"Player schedule",to:"world-schedule" },{ title:"World rankings",to:"rankings?league=UMB" }] };
  }

  const { season, seasonFilter } = await seasonFor(q);
  filters.push(seasonFilter);
  const events = calendarForSeason(season).filter(e => league === "all" || e.league === league);
  const sections: Section[] = [];
  for (const status of ["live","upcoming","completed"]) {
    const rows = events.filter(e => e.status === status);
    if (status === "completed") rows.reverse();
    sections.push({
      title: status === "live" ? "In progress" : status === "upcoming" ? "Coming up" : "Completed",
      rows: rows.map(e => ({
        title: e.title, subtitle: join(leagueName(e.league), fmtRange(e.start, e.end)),
        note: join(e.venue, e.prizePool), photo: e.logo, to: link("event", { id: e.id }),
      })),
    });
  }
  return { title: "Tournaments", filters, sections };
}

export async function schedule(q: Params): Promise<Page> {
  const leagueEvents = calendarForSeason((await seasonFor(q)).season).filter(e => !q.league || q.league === "all" || e.league === q.league);
  const date = q.day === "latest" ? previousActiveDay(kstDay(), leagueEvents) ?? kstDay() : parseIsoDay(q.day) ? q.day! : kstDay();
  const board = await getDayBoard(date);
  const options = [opt("all", "All PBA circuits"), ...leagues, opt("TLG", "Team League")];
  const league = pick(options, q.league).value;
  const events = board.events.filter(e => league === "all" || e.league === league);
  const matches = board.matches.filter(m => league === "all" || m.event?.league === league);
  const sections = ["live","next","final"].map(state => ({
    title: state === "next" ? "Scheduled" : state === "live" ? "Live now" : "Results",
    rows: matches.filter(m => m.state === state).map((m): Row => {
      const team = m.event?.league === "TLG";
      const href = m.href ? new URL(m.href, "https://local.invalid") : null;
      const id = m.pstCode || href?.pathname.split("/").at(-1);
      const to = id && /^\d+$/.test(id)
        ? team ? link("fixture", { id, season: m.event?.season, round: href?.searchParams.get("round") })
          : link("score", { id, live: state === "live" ? 1 : undefined, a:m.homeMemCode,b:m.awayMemCode })
        : m.event ? link("event", { id: m.event.id }) : undefined;
      return {
        title: join(m.event && leagueName(m.event.league), m.round), subtitle: m.event?.title, at: kst(m.at),
        result:state === "final" && m.event && m.href
          ? {circuit:m.event.league,round:m.round,href:m.href} : undefined,
        sides: [
          { name: m.home, nation: m.homeNation, player: pba(m.homeMemCode), winner: m.homeWon, score: str(m.homeSets),
            average:m.homeAverage, highRun:m.homeHighRun, note: matchMeta(m.homeAverage, m.homeHighRun) },
          { name: m.away, nation: m.awayNation, player: pba(m.awayMemCode), winner: m.awayWon, score: str(m.awaySets),
            average:m.awayAverage, highRun:m.awayHighRun, note: matchMeta(m.awayAverage, m.awayHighRun) },
        ], to,
      };
    }),
  }));
  sections.push({ title: "Events on this day", rows: events.map(e => ({ title: e.title, subtitle: e.venue, to: link("event", { id: e.id }) })) });
  return { title: "Daily schedule", subtitle: "Dates in Korea · Times in your time zone", partial: board.partial,
    filters: [filter("league","Circuit",league,options), filter("day", "Day", date, [])], sections,
    actions: [{ title: "UMB schedule", to: "world-schedule" }], refresh: date === kstDay() ? 90 : undefined };
}

export async function event(q: Params): Promise<Page> {
  const id = q.id!;
  const raw = await getTournamentDetail(id);
  const stored = calendarEvent(id);
  const detail = raw ? normalizeEvent(raw) : null;
  const e = stored ?? detail;
  if (!e) return { title: "Tournament", sections: [], empty: "This tournament could not be found." };
  const matchCode = str(raw?.MATCH_CODE);
  const team = e.league === "TLG";
  const filters = [];
  const actions = [];
  const sections: Section[] = [];
  const season = e.season;
  const start = isoDay(e.start);
  if (start) actions.push({ title: "Daily schedule", to: link("schedule", { day: start, league: e.league }) });
  if (e.guideUrl?.startsWith("https://")) actions.push({ title: "Official guide", to: e.guideUrl });
  if (team) {
    actions.unshift({ title: "Round fixtures", to: link("teams",{ season, round: matchCode, view: "fixtures" }) },
      { title: "Standings", to: link("teams",{ season, round: matchCode }) });
  } else if (/^\d+$/.test(matchCode)) {
    const [matches, rankings] = await Promise.all([
      getEventMatches(matchCode,{ settled: e.status === "completed", league: e.league }),
      getRanking({ kind: "prize", leagueCode: e.league, season, tourCode: matchCode }),
    ]);
    const rounds = [...new Set(matches.map(m => m.bracketSize))].sort((a,b) => a-b);
    const views = [opt("all", "All rounds"), ...rounds.map(r => opt(r, matches.find(m => m.bracketSize === r)!.round))];
    const round = pick(views, q.round).value;
    if (rounds.length) filters.push(filter("round","Draw",round,views));
    for (const r of rounds) {
      if (round !== "all" && str(r) !== round) continue;
      const rows = matches.filter(m => m.bracketSize === r);
      sections.push({ title: rows[0].round, rows: rows.map(bracketRow) });
    }
    actions.push({ title: "Event rankings", to: link("rankings",{ season, league: e.league, tour: matchCode }) });
    sections.push({ title: "Tournament results", kind: "rank", rows: rankings.map((r,i) => ({
      title: cleanPlayerName(r.PlayerNameEN || r.PlayerNameKO), rank: r.Rank || i+1, nation: r.NationCode,
      player: pba(r.MemCode), value: cash(r.Prize), detail: metric(r.RankingPoint) + " pts",
    })) });
  }
  sections.unshift(facts("Event information", {
    Dates: fmtRange(e.start,e.end), Venue: e.venue, Sponsor: e.sponsor, "Prize pool": e.prizePool,
    "Winner’s prize": e.championPrize, "Defending champion": e.defendingChampion, Players: e.entrants.players,
    Teams: e.entrants.teams, Broadcast: detail?.broadcast, Table: detail?.table, Cloth: detail?.cloth, Ball: detail?.ball,
  }));
  return { title: e.title, subtitle: join(leagueName(e.league), e.status), actions, filters, sections };
}

export async function worldEvent(q: Params): Promise<Page> {
  const { reachable, selectedTournament: t, matches, tournaments } = await getUmbScheduleData(
    q.id ? Number(q.id) : undefined, {includeLiveTables:false});
  if (q.id && t?.gameNo !== Number(q.id)) return {title:"UMB event", sections:[], partial:!reachable,
    empty:"This event is unavailable."};
  const days = [opt("all","All days"), ...Array.from(new Set(matches.map(m => m.datetime.slice(0,10))))
    .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().map(d => opt(d, fmtDate(d)))];
  const stages = [opt("all","All stages"), ...Array.from(new Set(matches.map(m => m.stageName).filter(Boolean))).map(s => opt(s,worldStage(s)))];
  const countries = [opt("all","All countries"), ...Array.from(new Set(matches.flatMap(m => m.players.map(p => p.nationality).filter(Boolean)))).sort().map(c => opt(c,c))];
  const day = pick(days,q.day).value;
  const stage = pick(stages,q.stage).value;
  const country = pick(countries,q.country).value;
  const selected = matches.filter(m => (day === "all" || m.datetime.startsWith(day)) && (stage === "all" || m.stageName === stage)
    && (country === "all" || m.players.some(p => p.nationality === country)));
  const sections: Section[] = [];
  const grouped = [...new Set(selected.map(m => m.stageName))];
  if (t?.status === "FINISHED") grouped.reverse();
  for (const name of grouped) {
    sections.push({ title: worldStage(name), rows: selected.filter(m => m.stageName === name).map(worldRow) });
  }
  return { title: t?.titleEn || t?.titleKo || "UMB event", subtitle: t ? join(t.cityEn,t.countryCode,fmtRange(t.startDate,t.endDate)) : undefined,
    venueTimeZone:t?.venueTimeZone,
    partial: !reachable, sections, filters: [
      filter("day","Day",day,days),filter("stage","Stage",stage,stages),filter("country","Country",country,countries),
      ...(t ? [filter("id","Tournament",str(t.gameNo),tournaments.map(event => opt(event.gameNo,event.titleEn || event.titleKo)),["day","stage","country"])] : []),
    ],
    refresh: t?.status === "PLAYING" ? 60 : undefined };
}
