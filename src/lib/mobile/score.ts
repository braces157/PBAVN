import { getScorecard, getSetInnings, IN_PLAY } from "@/lib/pba/scoreboard";
import { analyseSet, compareTotals, isShootout, isSingleGamePointsMatch, summariseMatch } from "@/lib/match";
import { getPlayerNameIndex, resolveKoreanName, resolveMatchPlayerCodes } from "@/lib/pba/service";
import { hasFinalResult } from "@/lib/umb/match-status";
import { getUmbLiveFeed, getUmbMatchRecord, getUmbTournamentMatches } from "@/lib/umb/service";
import { soopStreamUrl, soopVodUrl, isMatchFinished, isMatchLive } from "@/components/domain/umb/umb-format";
import { getLiveFeed } from "@/lib/pba/live";
import { avg, comp, filter, join, link, opt, pba, pick, str, umb, type Link, type Page, type Params, type Row, type Section } from "./presentation";

export async function score(q: Params): Promise<Page> {
  const live = q.live === "1";
  const ttl = live ? IN_PLAY : undefined;
  const card = await getScorecard(q.id!, ttl);
  const sets = card.sets.map(s => analyseSet(s, null));
  if (!sets.length) return { title: "Scorecard", sections: [], empty: "No sets have been published yet." };
  const summary = summariseMatch(sets);
  const points = isSingleGamePointsMatch(sets);
  const names = getPlayerNameIndex();
  const setLabel = (set: typeof sets[number]) => isShootout(set) ? "Shootout" : "Set " + set.setNo;
  const setOptions = sets.map(s => opt(s.setNo, setLabel(s)));
  const chosen = pick(setOptions, q.set ?? setOptions.at(-1)?.value);
  const raw = card.sets.find(s => str(s.setNo) === chosen.value)!;
  // A draw carries the actual member codes. A terminal-only link may only have initials.
  const entrants = [q.a,q.b].map(code => pba(code) ? code : undefined);
  const [innings,codes] = await Promise.all([
    getSetInnings(raw.pcgmCode, ttl),
    entrants.every(Boolean) ? entrants : resolveMatchPlayerCodes(sets[0].sides.map(s => s.name)),
  ]);
  const totals = compareTotals(card.totals);
  const result = totals.find(r => r.label === "Result");
  const scores = points ? summary.totalPoints : summary.setsWon;
  const winner = summary.shootoutWinner ?? (result
    ? ["left", "right"].indexOf(result.better)
    : scores.findIndex((score, i) => score > scores[1 - i]));
  const people = sets[0].sides.map((s,i) => ({
    name: resolveKoreanName(s.name, names) || "Player " + (i + 1), player: pba(entrants[i] || codes[i]),
    score: str(scores[i]), winner: !live && winner === i,
    note: "AVG " + avg(summary.average[i]),
  }));
  const labels = people.map(p => p.name);
  const set = analyseSet(raw, innings);
  const sections: Section[] = [
    { title: points ? "Race to " + sets[0].target : "Set scores", rows: sets.map(s => ({
      title: setLabel(s), subtitle: s.target ? "Race to " + s.target : undefined,
      sides: s.sides.map((p,i) => ({ name: labels[i] || p.name, winner: p.won, score: str(p.points),
        note: join(p.innings + " inn", "AVG " + avg(p.average), p.highRun != null ? "HR " + p.highRun : "", p.broke ? "Break" : "") })),
      to: link("score", { id: q.id, live: q.live, a:entrants[0], b:entrants[1], set: s.setNo }),
    })) },
    { title: "Match totals", kind: "compare", labels, rows: [
      comp("Points", summary.totalPoints[0], summary.totalPoints[1]),
      comp("Innings", summary.totalInnings[0], summary.totalInnings[1]),
      comp("Average", avg(summary.average[0]), avg(summary.average[1])),
      ...totals.filter(r => !/^(point|inning|set)s?$|^(average|avg|set score|sets won)$/i.test(r.label))
        .map(r => comp(r.label, r.left, r.right)),
    ] },
  ];
  const [a,b] = set.sides;
  if (a && b && set.hasTurns) {
    sections.push({ title: chosen.label + " breakdown", kind: "compare", labels, rows: [
      comp("1-point shots",a.ones,b.ones),comp("2-point shots",a.twos,b.twos),
      comp("Scoring visits",a.scoringTurns,b.scoringTurns),comp("Empty visits",a.emptyTurns,b.emptyTurns),
      comp("Best streak",a.bestStreak,b.bestStreak),
    ] });
  }
  sections.push({ title: chosen.label + " · Innings", kind: "innings", labels,
    caption: "Cumulative score after each visit",
    rows: innings.rows.map(r => ({ ...comp(str(r.inning), r.sides[0]?.total,r.sides[1]?.total),
      note: r.sides.map(s => s ? "+" + (s.onePoint + 2*s.twoPoint) : "–").join("  /  ") })) });
  const [first,second] = people.map(p => p.player?.slice(4));
  const date = summary.playedOn?.replace(/^(\d{2})-(\d{2})$/,(_,month,day) =>
    Number(day) + " " + new Intl.DateTimeFormat("en-GB",{month:"short",timeZone:"UTC"}).format(Date.UTC(2000,Number(month)-1,1)));
  return { title: "Scorecard", subtitle: join(points ? "Points" : "Sets won", date, live ? "Live" : ""),
    actions:first && second && first !== second ? [{title:"Head to head",to:link("compare",{a:first,b:second})}] : [],
    hero: people, sections, filters: [filter("set","Innings",chosen.value,setOptions)], refresh: live ? 15 : undefined };
}

export async function worldScore(q: Params): Promise<Page> {
  const no = Number(q.id);
  const [result, event] = await Promise.all([
    getUmbMatchRecord(no,{ shortCache: true }),
    q.game ? getUmbTournamentMatches(Number(q.game)) : null,
  ]);
  const m = event?.matches.find(row => row.matchNo === no);
  const record = result.record;
  const people = record?.players?.length ? record.players : m?.players ?? [];
  const hasResult = hasFinalResult(people);
  const finished = hasResult || (!!m && isMatchFinished(m));
  const live = !finished && (Boolean(m && isMatchLive(m)) || Boolean(!m && record?.sets.some(s => s.innings.length)));
  const actions: Link[] = [];
  if (m) {
    const stream = !finished && m.broadNo ? soopStreamUrl(m.liveId, m.broadNo) : null;
    const vod = soopVodUrl(m.replayNo);
    const highlights = soopVodUrl(m.highlightNo);
    if (stream) actions.push({ title: "Watch live", to: stream });
    if (vod) actions.push({ title: "Replay", to: vod });
    if (highlights) actions.push({ title: "Highlights", to: highlights });
    actions.push({ title: "Tournament", to: link("world-event", { id: m.gameNo }) });
  }
  const hero = people.map(p => ({ name: p.nameEn || p.nick || p.nameKo || "TBD",
    player: umb(p.playerNo), photo: p.photoUrl, nation: p.nationality || m?.players.find(s => s.playerNo === p.playerNo)?.nationality, winner: p.result === "WIN",
    score: live || finished ? str(p.score) : "", note: p.brokeFirst ? "Break" : undefined }));
  const labels = hero.map(p => p.name);
  const [a,b] = people;
  const sections: Section[] = [];
  if (a && b && (live || finished)) sections.push({ title: "Match statistics", labels, kind: "compare", rows: [
    comp("Average",avg(a.average),avg(b.average)),comp("High run",a.highRun1,b.highRun1),
    comp("Second high run",a.highRun2,b.highRun2),comp("Innings",a.innings,b.innings),
    ...(a.extScore || b.extScore ? [comp("Shootout",a.extScore,b.extScore)] : []),
  ] });
  for (const s of record?.sets ?? []) {
    sections.push({ title: "Set " + s.setNo + " · Innings", labels, kind: "innings",
      rows: s.innings.map(r => ({ ...comp(str(r.inning),r.players[0]?.sumScore,r.players[1]?.sumScore),
        note: r.players.map(p => p ? "+" + p.addScore : "–").join("  /  ") })) });
  }
  if (m) sections.push({ title: "Session", rows: [{ title: m.stageName || "Match", at: m.kickoffIso,
    subtitle: join(m.groupName,m.tableNo ? "Table " + m.tableNo : "", finished ? "Finished" : m.status) }] });
  return { title: event?.tournament?.titleEn || record?.gameTitle || "UMB match", hero, sections, actions,
    partial: !result.reachable && !m, refresh: live ? 15 : undefined };
}

export async function broadcasts(): Promise<Page> {
  const [tour, world] = await Promise.all([getLiveFeed(),getUmbLiveFeed({ includeSchedule: false })]);
  const rows: Row[] = tour.matches.filter(m => m.watchUrl?.startsWith("https://")).map(m => ({
    title: m.sides.map(s => s.name).join(" vs "), subtitle: join(m.competition, m.circuit), to: m.watchUrl!,
  }));
  const streams: Row[] = world.streams.map(s => ({
    title: s.title || "SOOP", subtitle: join(s.tableNo ? "Table " + s.tableNo : "", s.viewers + " viewers"),
    to: soopStreamUrl(s.liveId, s.broadNo) ?? undefined,
  }));
  return { title: "Watch live", refresh: 30, partial: !tour.reachable || !world.reachable,
    actions: [{ title: "PBA TV", to: "https://www.youtube.com/channel/UCuXTHFVxa6tPC_jmqwpyOUA" },
      { title: "SOOP", to: "https://billiards.sooplive.com/" },{ title: "SBS Sports", to: "https://www.sbs.co.kr" },
      { title: "Billiards TV", to: "https://www.pbatour.org/en/index" }],
    sections: [{ title: "PBA tables", rows }, { title: "UMB streams", rows: streams }],
    empty: "No live broadcasts listed right now." };
}
