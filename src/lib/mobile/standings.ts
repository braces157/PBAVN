import { getAwards, getPeriodStats, getRanking, getRankingTours, getSeasonLeaders, getTourHistory, getWelcomeTopRanking } from "@/lib/pba/api";
import { getPlayerNameIndex, resolveKoreanName, resolvePlayerCode, resolveTourLabels } from "@/lib/pba/service";
import { getUmbRankings } from "@/lib/umb/service";
import { normalizeCountryToIso2 } from "@/lib/umb/player-bridge";
import { normalizePeriodStat, PERIOD_CATEGORIES, periodCategory, rankPeriod, seasonWindow, tourSeasonWindow, formatPeriodValue } from "@/lib/period";
import { LEADER_CATEGORIES } from "@/lib/normalize";
import { cleanPlayerName, num } from "@/lib/format";
import { type Page, type Params, type Row, type Section, avg, cash, clean, filter, join, leagues, metric, opt, pba, pct, pick, seasonFor, str, umb } from "./presentation";

export async function rankings(q: Params): Promise<Page> {
  const circuits = [...leagues, opt("UMB", "UMB World")];
  const league = pick(circuits, q.league).value;
  const filters = [filter("league", "Competition", league, circuits, ["tour"])];
  if (league === "UMB") {
    const data = await getUmbRankings();
    return {
      title: "World rankings", subtitle: data.editionLabel, filters, partial: !data.reachable,
      actions: data.pdfUrl ? [{ title: "Official PDF", to: data.pdfUrl }] : [],
      sections: [{ title: "WorldPlayers", kind: "rank", rows: data.rows.map(r => ({
        rank: r.pos, title: r.name, subtitle: r.federation, player: umb(r.playerNo), photo: r.photoUrl,
        nation: normalizeCountryToIso2(r.federation), value: metric(r.points), detail: "points",
      })) }],
    };
  }
  const { season, seasonFilter } = await seasonFor(q);
  const kind = q.kind === "point" ? "point" : "prize";
  const args = { leagueCode: league, season };
  const tours = await getRankingTours(args);
  const events = [opt("0", "Full season"), ...tours.map(t => opt(t.TourCode, clean(t.TourTitleEn || t.TourTitle)))];
  const tourCode = pick(events, q.tour).value;
  filters.push(seasonFilter, filter("kind", "Metric", kind, [opt("prize", "Prize money"), opt("point", "Ranking points")]));
  if (events.length > 1) filters.push(filter("tour", "Event", tourCode, events));
  const rows = await getRanking({ ...args, tourCode, kind });
  const cut = tourCode !== "0" ? null : league === "PBA2" ? [20, "Division 1 promotion"] as const
    : (league === "LPBA1" || league === "PBA1") && kind === "prize" ? [32, "World Championship qualification"] as const
    : league === "PBA1" && kind === "point" ? [60, "Tour card retention"] as const : null;
  const list: Row[] = rows.map((r, i) => ({
    title: cleanPlayerName(r.PlayerNameEN || r.PlayerNameKO), nation: r.NationCode, player: pba(r.MemCode),
    rank: num(r.Rank) || i + 1, subtitle: r.NationCode,
    value: kind === "point" ? metric(r.RankingPoint) : cash(r.Prize),
  }));
  const below = cut && list.findIndex(r => r.rank! > cut[0]);
  if (cut && below && below > 0) list[below - 1].note = "Top " + cut[0] + " · " + cut[1];
  return { title: "Rankings", filters, sections: [{ title: kind === "point" ? "Ranking points" : "Prize money",
    kind: "rank", caption: cut ? "Top " + cut[0] + " · " + cut[1] : undefined, rows: list }] };
}

export async function records(q: Params): Promise<Page> {
  const { season, seasonFilter } = await seasonFor(q);
  const league = pick(leagues, q.league).value;
  const views = [opt("leaders", "Season leaders"), opt("period", "Stat rankings"), opt("honour", "Champions"),
    opt("awards", "Awards")];
  const view = pick(views, q.view).value;
  const filters = [filter("league", "Competition", league, leagues), seasonFilter, filter("view", "View", view, views)];
  const names = getPlayerNameIndex();
  const sections: Section[] = [];
  if (view === "leaders") {
    const data = await getSeasonLeaders({ seasonCode: season, pbaType: league });
    for (const category of LEADER_CATEGORIES) {
      const rows = data.filter(r => r.Category === category.key && num(r.Value) > 0).sort((a,b) => a.Rank - b.Rank);
      sections.push({ title: category.label, kind: "rank", rows: rows.map(r => ({
        rank: r.Rank, title: r.MemNameEn || resolveKoreanName(r.MemName, names), player: pba(r.MemCode),
        nation: r.NationCode, subtitle: r.NationCode,
        value: category.unit === "avg" ? avg(r.Value) : category.unit === "pct" ? pct(r.Value) : metric(r.Value),
      })) });
    }
  } else if (view === "period") {
    const category = periodCategory(q.stat);
    filters.push(filter("stat", "Statistic", category.key, PERIOD_CATEGORIES.map(c => opt(c.key, c.label))));
    const dates = tourSeasonWindow(await getTourHistory(), season) ?? seasonWindow(season);
    const raw = await getPeriodStats({ ...dates, pbaType: league });
    const ranked = rankPeriod(raw.map(normalizePeriodStat), category, raw.length);
    sections.push({ title: category.label, kind: "rank", caption: category.hint, rows: ranked.map((p,i) => ({
      rank: i + 1, title: p.name, player: pba(p.memCode), subtitle: join(p.matches + " matches", p.wins + " wins"),
      value: formatPeriodValue(category.unit, category.value(p)),
    })) });
  } else if (view === "honour") {
    const tours = (await getTourHistory()).filter(t =>
      (t.PBA타입 === league || t.PBA타입 + "1" === league) && t.우승자)
      .sort((a,b) => b.투어시작일자.localeCompare(a.투어시작일자));
    const labels = resolveTourLabels(tours.map(t => ({ title: t.투어명, champion: t.우승자, code: t.투어코드 })));
    for (const year of new Set([season, ...tours.map(t => str(t.시즌코드))])) {
      sections.push({ title: year + " champions", rows: tours.flatMap((t,i) => str(t.시즌코드) !== year ? [] : [{
        title: labels[i].champion, player: pba(labels[i].championCode), subtitle: labels[i].title, note: t.투어종료일자,
      }]) });
    }
  } else if (league === "PBA1" || league === "LPBA1") {
    const [welcome, awards] = await Promise.all([getWelcomeTopRanking({ season, leagueCode: league }),
      getAwards({ category: "퍼펙트큐", season: "2022-" + Math.max(2026, new Date().getFullYear() + 1) })]);
    sections.push({ title: "Welcome Top Ranking", kind: "rank", rows: welcome.map(r => ({
      rank: r.Rank, title: clean(r.NameFullEn || r.NameFull), nation: r.NationCode, player: pba(r.MemCode),
      subtitle: join(r.GameType, r.Round), value: avg(r.Average), detail: r.HighRun ? "HR " + r.HighRun : undefined,
    })) });
    const women = league === "LPBA1";
    sections.push({ title: "Perfect Q", rows: awards.flatMap(r => {
      const winner = cleanPlayerName(women ? r.LPBA_NAME : r.PBA_NAME);
      return !winner || winner === "—" ? [] : [{ title: resolveKoreanName(winner, names),
        player: pba(resolvePlayerCode(winner)), subtitle: join(r.SEASON, r.RALLY_NAME),
        note: join(women ? r.LPBA_DESCRIPTION : r.PBA_DESCRIPTION, women ? r.LPBA_DES2 : r.PBA_DES2) }];
    }) });
  }
  return { title: "Records", filters, sections };
}
