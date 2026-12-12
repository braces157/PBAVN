import type { Metadata } from "next";
import Link from "next/link";
import {
  getActiveTeamSeason,
  getCurrentSeason,
  getLeaders,
  getPlayerNameIndex,
  getRankingBoard,
  resolveKoreanName,
} from "@/lib/pba/service";
import { getPressList, getTeamStandings } from "@/lib/pba/api";
import { getDayBoard, type DayMatch } from "@/lib/pba/matches-on-day";
import { getLiveFeed, type LiveMatch } from "@/lib/pba/live";
import {
  getRoundFixtures,
  FIXTURES_ARCHIVE_TTL,
  FIXTURES_IN_PLAY_TTL,
  type TeamFixture,
} from "@/lib/pba/team-matches";
import { calendarEvents, type CalendarEvent } from "@/lib/pba/calendar";
import {
  LEADER_CATEGORIES,
  leagueShort,
  normalizeArticle,
  normalizeTeam,
} from "@/lib/normalize";
import {
  cleanPlayerName,
  fmtDate,
  fmtRange,
  formatPlayerName,
  grouped,
  hasHangul,
  isoDay,
  kstDay,
  parseIsoDay,
  shiftIsoDay,
  splitPlayerName,
  wonCompact,
} from "@/lib/format";
import { normalizeNationCode } from "@/lib/flag";
import { eventArtUrl } from "@/lib/event-art";
import { photoUrl } from "@/lib/photo";
import { SafeImage } from "@/components/ui/safe-image";
import { clubBadge } from "@/components/ui/media";
import { matchTeamByNameOrLogo } from "@/lib/team-links";
import { dedupeSummaryHeadline, splitNewsHeadline } from "@/lib/news";
import { translateArticleSummaries } from "@/lib/translate";
import { HomeArenaHub } from "@/components/domain/home-arena-hub";
import { HomeRankingsCard } from "@/components/domain/home-rankings-card";
import {
  HomeSeasonLeadersCard,
  type SeasonLeaderCategory,
  type SeasonLeaderEntry,
} from "@/components/domain/home-season-leaders-card";
import { Scale, Trophy, Users } from "lucide-react";
import type {
  HomeCircuit,
  HomeDaySlice,
  HomeFixtureRow,
  HomeLeadStory,
  HomeLiveCard,
  HomeRankItem,
} from "@/components/domain/home-types";
import type { RawTop5Row } from "@/lib/pba/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "PBA Hub — Matches, Live Arena & Standings" },
  description:
    "Live 3-cushion carom scores, PBA and LPBA tournament schedules, match cards, prize rankings and Team League standings.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "PBA Hub — Matches, Live Arena & Standings",
    description:
      "Live 3-cushion carom scores, PBA and LPBA tournament schedules, match cards, prize rankings and Team League standings.",
    type: "website",
  },
};

function shortDayLabel(iso: string | null | undefined): string {
  const d = parseIsoDay(iso);
  if (!d) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function shortTourTitle(title: string): string {
  return title
    .replace(/\b20\d{2}[-–](?:20)?\d{2}\b/g, "")
    .replace(/\b\d{2}[-–]\d{2}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function shortClubName(name: string): string {
  const n = name.trim();
  if (/woori/i.test(n)) return "Woori WON";
  if (/crown\s*haitai/i.test(n)) return "Crown Haitai";
  if (/sk\s*rent/i.test(n)) return "SK Rent-a-Car";
  if (/nh\s*nonghyup/i.test(n)) return "NH Nonghyup";
  if (/hana\s*card/i.test(n)) return "Hana Card";
  if (/welcome/i.test(n)) return "Welcome";
  if (/huons/i.test(n)) return "Huons";
  if (/high1/i.test(n)) return "High1";
  if (/sy\b/i.test(n)) return "SY Builders";
  if (/harim/i.test(n)) return "Harim";
  return n
    .replace(/\s+Direct\s+Car\s+Insurance$/i, "")
    .replace(/\s+Direct$/i, "")
    .replace(/\s+Savings\s+Bank$/i, "")
    .replace(/\s+Financial\s+Capital$/i, "")
    .replace(/\s+Card$/i, "")
    .replace(/\s+Resort$/i, "")
    .replace(/\s+Bazaars?$/i, "")
    .replace(/\s+Winners$/i, "")
    .replace(/\s+Angels$/i, "")
    .replace(/\s+Alphas$/i, "")
    .replace(/\s+Pigeons$/i, "")
    .replace(/\s+Laon$/i, "")
    .replace(/\s+Legends?$/i, "")
    .replace(/\s+Phoenix$/i, "")
    .replace(/\s+Wonder\s+Woman$/i, "")
    .trim();
}

function mapCircuit(league: string | null | undefined): HomeCircuit {
  const u = (league ?? "").toUpperCase();
  if (u.startsWith("LPBA")) return "LPBA";
  if (u === "TLG" || u.includes("TEAM")) return "TEAM";
  if (u === "PBA2" || u === "PBA3" || u.includes("DREAM")) return "DREAM";
  return "PBA";
}

function leagueAccent(league: string): string {
  const c = mapCircuit(league);
  if (c === "LPBA") return "var(--lpba)";
  if (c === "TEAM") return "var(--ink-2)";
  if (c === "DREAM") return "var(--gold)";
  return "var(--pba)";
}

export default async function HomePage() {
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

  const nationByKey = new Map<string, string>();
  const codeByName = new Map<string, string>();
  const photoByKey = new Map<string, string>();
  const rawPhotoByKey = new Map<string, string>();
  const fullNameByCode = new Map<string, string>();
  for (const row of [...pbaPointsRank, ...lpbaPointsRank]) {
    const cleanEn = cleanPlayerName(row.PlayerNameEN);
    const cleanShort = cleanPlayerName(row.PlayerNameENShort);
    const formattedEn = formatPlayerName(row.PlayerNameEN);
    const rawPortrait =
      (row.ImgURLBig && photoUrl(row.ImgURLBig, 128) ? row.ImgURLBig : null) ??
      (row.ImgURL && photoUrl(row.ImgURL, 128) ? row.ImgURL : null);
    const portrait = rawPortrait ? photoUrl(rawPortrait, 128) : null;
    const normNation = normalizeNationCode(row.NationCode);
    if (normNation) {
      if (row.MemCode) nationByKey.set(row.MemCode, normNation);
      if (cleanEn) nationByKey.set(cleanEn.toLowerCase(), normNation);
      if (cleanShort) nationByKey.set(cleanShort.toLowerCase(), normNation);
    }
    if (portrait && rawPortrait) {
      if (row.MemCode) {
        photoByKey.set(row.MemCode, portrait);
        rawPhotoByKey.set(row.MemCode, rawPortrait);
      }
      if (cleanEn) {
        photoByKey.set(cleanEn.toLowerCase(), portrait);
        rawPhotoByKey.set(cleanEn.toLowerCase(), rawPortrait);
      }
      if (cleanShort) {
        photoByKey.set(cleanShort.toLowerCase(), portrait);
        rawPhotoByKey.set(cleanShort.toLowerCase(), rawPortrait);
      }
    }
    if (row.MemCode) {
      if (formattedEn) fullNameByCode.set(row.MemCode, formattedEn);
      if (cleanEn) codeByName.set(cleanEn.toLowerCase(), row.MemCode);
      if (cleanShort) codeByName.set(cleanShort.toLowerCase(), row.MemCode);
    }
  }

  const nationFor = (code: string | null | undefined, name: string | null | undefined) => {
    if (code && nationByKey.has(code)) return nationByKey.get(code) ?? null;
    if (name) return nationByKey.get(name.trim().toLowerCase()) ?? null;
    return null;
  };
  const photoFor = (
    code: string | null | undefined,
    name: string | null | undefined,
    width?: number,
  ) => {
    if (width) {
      const raw =
        (code ? rawPhotoByKey.get(code) : undefined) ??
        (name ? rawPhotoByKey.get(name.trim().toLowerCase()) : undefined);
      if (raw) return photoUrl(raw, width);
    }
    if (code && photoByKey.has(code)) return photoByKey.get(code) ?? null;
    if (name) return photoByKey.get(name.trim().toLowerCase()) ?? null;
    return null;
  };
  const codeFor = (name: string | null | undefined) =>
    name ? codeByName.get(name.trim().toLowerCase()) ?? null : null;
  const fullNameFor = (code: string | null | undefined, fallback: string) => {
    if (code && fullNameByCode.has(code)) return fullNameByCode.get(code)!;
    return formatPlayerName(fallback);
  };

  const dayMatchToRow = (m: DayMatch): HomeFixtureRow => {
    const c = mapCircuit(m.event?.league);
    const homeMemCode = m.homeMemCode ?? codeFor(m.home);
    const awayMemCode = m.awayMemCode ?? codeFor(m.away);
    return {
      key: m.key,
      state: m.state,
      circuit: c,
      circuitLabel: leagueShort(m.event?.league ?? "") || c,
      eventTitle: m.event?.title ?? "Tour Match",
      round: m.round || "Tour",
      clock: m.clock ?? (m.state === "final" ? "FT" : "TBA"),
      matchNo: m.matchNo,
      href: m.href ?? "/schedule",
      pstCode: m.pstCode,
      home: c === "TEAM" ? shortClubName(m.home) : fullNameFor(homeMemCode, m.home),
      away: c === "TEAM" ? shortClubName(m.away) : fullNameFor(awayMemCode, m.away),
      homeMemCode,
      awayMemCode,
      homeNation: c === "TEAM" ? "KOR" : nationFor(homeMemCode, m.home),
      awayNation: c === "TEAM" ? "KOR" : nationFor(awayMemCode, m.away),
      homeScore: m.homeSets,
      awayScore: m.awaySets,
      ...(m.isPointsFormat ? { isPointsFormat: true } : {}),
      homeWon: m.homeWon,
      awayWon: m.awayWon,
      homeAvg: m.homeAverage,
      homeHr: m.homeHighRun,
    };
  };

  const liveRound = teamSeason?.liveRound ?? null;
  const fixtureToRow = (fix: TeamFixture, idx: number): HomeFixtureRow => {
    const href =
      fix.gameNo && liveRound && teamSeason
        ? `/teams/matches/${fix.gameNo}?season=${teamSeason.season.시즌코드}&round=${liveRound.라운드코드}`
        : "/teams/matches";
    const clock = fix.playedAt?.slice(11, 16) || "FT";
    return {
      key: `team-${fix.gameNo ?? idx}-${fix.home.name}-${fix.away.name}`,
      state: fix.played ? "final" : "next",
      circuit: "TEAM",
      circuitLabel: "TEAM",
      eventTitle: liveRound ? `Team League · Round ${liveRound.라운드}` : "Team League",
      round: liveRound ? `Round ${liveRound.라운드}` : "Team",
      clock: fix.played ? "FT" : clock,
      matchNo: fix.gameNo ?? String(idx + 1),
      href,
      pstCode: "",
      home: shortClubName(fix.home.name),
      away: shortClubName(fix.away.name),
      homeMemCode: null,
      awayMemCode: null,
      homeNation: "KOR",
      awayNation: "KOR",
      homeScore: fix.home.sets,
      awayScore: fix.away.sets,
      homeWon: fix.home.won,
      awayWon: fix.away.won,
      homeAvg: fix.home.average,
      homeHr: fix.home.highRun,
    };
  };

  const todayLiveByPst = new Map(
    todayBoard.matches.filter((m) => m.pstCode).map((m) => [m.pstCode, m]),
  );

  const initialLive: HomeLiveCard[] = feed.matches.map((m: LiveMatch, idx: number) => {
    const enriched = m.pstCode ? todayLiveByPst.get(m.pstCode) : undefined;
    const isTeam = Boolean(m.competition);
    const s0 = m.sides[0];
    const s1 = m.sides[1];
    const s0Code = s0?.memCode ?? codeFor(s0?.name);
    const s1Code = s1?.memCode ?? codeFor(s1?.name);
    const s0Name = (s0?.name ?? "").trim().toLowerCase();
    const s1Name = (s1?.name ?? "").trim().toLowerCase();
    const eHomeName = (enriched?.home ?? "").trim().toLowerCase();
    const eAwayName = (enriched?.away ?? "").trim().toLowerCase();
    const enrichedSwapped = Boolean(
      enriched &&
        ((s0Code && enriched.awayMemCode && s0Code === enriched.awayMemCode) ||
          (s1Code && enriched.homeMemCode && s1Code === enriched.homeMemCode) ||
          (s0Name && eAwayName && s0Name === eAwayName && s0Name !== eHomeName) ||
          (s1Name && eHomeName && s1Name === eHomeName && s1Name !== eAwayName)),
    );
    return {
      key: m.key,
      pstCode: m.pstCode,
      watchUrl: m.watchUrl,
      circuit: isTeam
        ? "TEAM"
        : enriched?.event?.league
          ? mapCircuit(enriched.event.league)
          : m.latestSet.target === 11
            ? "LPBA"
            : "PBA",
      tableLabel: isTeam ? m.venue || "Team Arena" : `Table ${idx + 1}`,
      roundLabel: isTeam
        ? "Team League"
        : enriched?.round || (m.latestSet.setNo > 0 ? `Set ${m.latestSet.setNo}` : "In Play"),
      latestSetNo: m.latestSet.setNo,
      raceTarget: m.latestSet.target,
      completedSets: m.completedSets,
      isTeam,
      activeSide: m.activeSide ?? null,
      sides: m.sides.map((s, si) => {
        const useHome = enrichedSwapped ? si === 1 : si === 0;
        const useAway = enrichedSwapped ? si === 0 : si === 1;
        const eCode = useHome ? enriched?.homeMemCode : useAway ? enriched?.awayMemCode : null;
        const resolvedCode = s.memCode ?? codeFor(s.name) ?? eCode ?? null;
        return {
          name: isTeam ? shortClubName(s.name) : fullNameFor(resolvedCode, s.name),
          memCode: resolvedCode,
          nation: isTeam ? "KOR" : normalizeNationCode(s.nation) ?? nationFor(resolvedCode, s.name),
          photo: isTeam ? null : s.photo ?? photoFor(resolvedCode, s.name, 160),
          ...(isTeam && s.logo ? { logo: s.logo } : {}),
          setsWon: m.fixtureScore ? m.fixtureScore[si] ?? s.setsWon : s.setsWon,
          points: s.points,
          innings: s.innings,
          average:
            s.average ?? (useHome ? enriched?.homeAverage : useAway ? enriched?.awayAverage : null) ?? null,
          highRun:
            s.highRun ?? (useHome ? enriched?.homeHighRun : useAway ? enriched?.awayHighRun : null) ?? null,
          ...(s.currentRun != null && s.currentRun > 0 ? { currentRun: s.currentRun } : {}),
        };
      }),
    };
  });

  const days: HomeDaySlice[] = [
    {
      key: "yesterday",
      label: `Yesterday · ${shortDayLabel(yesterday)}`,
      shortLabel: "Yesterday",
      iso: yesterday,
      partial: yesterdayBoard.partial,
      rows: yesterdayBoard.matches.map(dayMatchToRow),
    },
    {
      key: "today",
      label: `Today · ${shortDayLabel(today)}`,
      shortLabel: "Today",
      iso: today,
      partial: todayBoard.partial,
      rows: todayBoard.matches.map(dayMatchToRow),
    },
    {
      key: "tomorrow",
      label: `Tomorrow · ${shortDayLabel(tomorrow)}`,
      shortLabel: "Tomorrow",
      iso: tomorrow,
      partial: tomorrowBoard.partial,
      rows: tomorrowBoard.matches.map(dayMatchToRow),
    },
  ];

  const teamFallback = [...roundFixtures].reverse().slice(0, 10).map(fixtureToRow);

  const ribbonEvents: CalendarEvent[] = [];
  const seenEv = new Set<string>();
  for (const ev of [...liveEvents, ...upcomingEvents, ...completedEvents]) {
    if (seenEv.has(ev.id)) continue;
    seenEv.add(ev.id);
    ribbonEvents.push(ev);
    if (ribbonEvents.length >= 5) break;
  }

  const pbaRankItems: HomeRankItem[] = pbaPointsRank.slice(0, 8).map((r, idx) => ({
    rank: r.Rank,
    code: r.MemCode,
    name: formatPlayerName(r.PlayerNameEN || r.PlayerNameKO),
    nation: normalizeNationCode(r.NationCode),
    photo: r.ImgURL ? photoUrl(r.ImgURL, idx === 0 ? 320 : 128) : null,
    circuit: "PBA",
    value: grouped(r.RankingPoint),
  }));
  const lpbaRankItems: HomeRankItem[] = lpbaPointsRank.slice(0, 8).map((r, idx) => ({
    rank: r.Rank,
    code: r.MemCode,
    name: formatPlayerName(r.PlayerNameEN || r.PlayerNameKO),
    nation: normalizeNationCode(r.NationCode),
    photo: r.ImgURL ? photoUrl(r.ImgURL, idx === 0 ? 320 : 128) : null,
    circuit: "LPBA",
    value: grouped(r.RankingPoint),
  }));
  const prizeRankItems: HomeRankItem[] = (prizeRank ?? []).slice(0, 8).map((r, idx) => ({
    rank: r.Rank,
    code: r.MemCode,
    name: formatPlayerName(r.PlayerNameEN || r.PlayerNameKO),
    nation: normalizeNationCode(r.NationCode),
    photo: r.ImgURL ? photoUrl(r.ImgURL, idx === 0 ? 320 : 128) : null,
    circuit: "PBA",
    value: wonCompact(r.Prize),
  }));

  const nameIndex = getPlayerNameIndex();
  const resolveLeaderName = (row: RawTop5Row) => {
    if (row.MemCode && fullNameByCode.has(row.MemCode)) {
      return fullNameByCode.get(row.MemCode)!;
    }
    const koKey = cleanPlayerName(row.MemName);
    if (koKey && nameIndex.has(koKey)) {
      return formatPlayerName(nameIndex.get(koKey)!);
    }
    const en = cleanPlayerName(row.MemNameEn);
    if (en && !/^[A-Z]{2,3}\s+/.test(en) && !hasHangul(en)) {
      return formatPlayerName(en);
    }
    if (koKey && hasHangul(koKey)) {
      return formatPlayerName(resolveKoreanName(koKey, nameIndex));
    }
    return formatPlayerName(en || koKey);
  };

  const standingMap = new Map(standings.map((s) => [s.code, s]));
  const clubLogoFor = (code?: string | null, name?: string | null): string | null => {
    const direct = code ? standingMap.get(code.toUpperCase())?.logo : null;
    if (direct) return direct;
    return name ? matchTeamByNameOrLogo(standings, name, null)?.logo ?? null : null;
  };

  const toLeadStory = (art: (typeof articles)[number]): HomeLeadStory => {
    const split = splitNewsHeadline(art.title, art.summary);
    const rawExcerpt = art.summary && !hasHangul(art.summary) ? art.summary : "";
    const excerpt = dedupeSummaryHeadline(rawExcerpt, split.headline);
    return {
      seq: art.seq,
      title: split.headline,
      summary: excerpt,
      photo: art.image ? (eventArtUrl(art.image, 960) ?? art.image) : null,
      dateLabel: fmtDate(art.date),
      viewsLabel: art.views ? `${grouped(art.views)} views` : "",
    };
  };

  // Prefer photo stories published within the last 5 days (KST), capped at 5 slides;
  // fall back to the latest 5 photo stories during quiet off-weeks.
  const fiveDaysAgo = shiftIsoDay(today, -5);
  const photoArticles = articles.filter((a) => Boolean(a.image));
  const heroPool = photoArticles.length > 0 ? photoArticles : articles;
  const recentFiveDays = heroPool.filter((a) => {
    const day = isoDay(a.date);
    return Boolean(day && day >= fiveDaysAgo);
  });
  const heroArticles = (recentFiveDays.length >= 2 ? recentFiveDays : heroPool).slice(0, 5);
  const leadArticle = heroArticles[0] ?? articles[0] ?? null;
  const remainingArticles = leadArticle
    ? articles.filter((a) => a.seq !== leadArticle.seq)
    : articles;
  const leadStories: HomeLeadStory[] = heroArticles.map(toLeadStory);

  const LEADER_LABELS: Record<string, { tab: string; label: string; hint: string }> = {
    에버리지: { tab: "Avg", label: "Highest average", hint: "Pts per inning" },
    하이런: { tab: "High run", label: "Best high run", hint: "Consecutive pts" },
    최다승: { tab: "Wins", label: "Most wins", hint: "Season match wins" },
    공격성공률: { tab: "Attack", label: "Attack rate", hint: "Scoring innings %" },
  };

  const formatLeaderValue = (value: number, unit: "avg" | "int" | "pct") => {
    if (unit === "avg") return value.toFixed(3);
    if (unit === "pct") return `${value.toFixed(1)}%`;
    return grouped(value);
  };

  const leaderScaleFor = (
    key: string,
    unit: "avg" | "int" | "pct",
    best: number,
  ): { scaleMax: number; scaleLabels: [string, string, string] } => {
    if (unit === "pct") {
      return { scaleMax: 100, scaleLabels: ["0%", "50%", "100%"] };
    }
    if (unit === "avg") {
      const max = Math.max(2, Math.ceil((best || 1.5) * 2) / 2);
      return {
        scaleMax: max,
        scaleLabels: ["0", (max / 2).toFixed(1), `${max.toFixed(1)} avg`],
      };
    }
    if (key === "하이런") {
      const max = Math.max(15, Math.ceil((best || 15) / 5) * 5);
      return {
        scaleMax: max,
        scaleLabels:
          max === 15
            ? ["0", "8", "15 set"]
            : ["0", String(Math.round(max / 2)), `${max} pts`],
      };
    }
    const max = Math.max(10, Math.ceil((best || 10) / 10) * 10);
    return { scaleMax: max, scaleLabels: ["0", String(max / 2), `${max} W`] };
  };

  const seasonLeaderCategories: SeasonLeaderCategory[] = LEADER_CATEGORIES.filter(
    (cat) => cat.key in LEADER_LABELS,
  )
    .map((category) => {
      const top3 = leaders
        .filter((row) => row.Category === category.key && Number(row.Value) > 0)
        .sort((a, b) => a.Rank - b.Rank)
        .slice(0, 3)
        .map((row: RawTop5Row): SeasonLeaderEntry => {
          const name = resolveLeaderName(row);
          const parts = splitPlayerName(name);
          const num = Number(row.Value);
          return {
            rank: row.Rank,
            code: row.MemCode,
            name,
            given: parts.given,
            surname: parts.surname,
            nation: normalizeNationCode(row.NationCode),
            photo:
              photoFor(row.MemCode, name, 320) ?? (row.ImgUrl ? photoUrl(row.ImgUrl, 320) : null),
            thumb: photoFor(row.MemCode, name) ?? (row.ImgUrl ? photoUrl(row.ImgUrl, 96) : null),
            value: formatLeaderValue(num, category.unit),
            num,
          };
        });
      const best = top3[0]?.num ?? 0;
      const { scaleMax, scaleLabels } = leaderScaleFor(category.key, category.unit, best);
      return {
        key: category.key,
        tab: LEADER_LABELS[category.key].tab,
        label: LEADER_LABELS[category.key].label,
        hint: LEADER_LABELS[category.key].hint,
        unit: category.unit,
        scaleMax,
        scaleLabels,
        leaders: top3,
      };
    })
    .filter((c) => c.leaders.length > 0);

  const leftRailSlot = (
    <>
      <section aria-label="Active tournaments and circuits">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Tournaments</h2>
          <Link
            href="/tournaments"
            className="group/link inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            All stops
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/link:translate-x-0.5"
            >
              →
            </span>
          </Link>
        </div>

        {ribbonEvents.length > 0 && (
          <ul className="divide-y divide-border/80">
            {ribbonEvents.slice(0, 4).map((ev) => (
              <li key={ev.id}>
                <Link
                  href={`/schedule/${ev.id}`}
                  className="group -mx-0.5 flex items-start gap-2.5 rounded-md px-1.5 py-2.5 text-foreground transition-colors duration-150 hover:bg-accent/60 hover:text-foreground"
                >
                  <span
                    className="mt-1.5 size-1.5 shrink-0 rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-125"
                    style={{ backgroundColor: leagueAccent(ev.league) }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-[13px] font-medium leading-snug text-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[1.5px]">
                      {shortTourTitle(ev.title)}
                    </div>
                    <div className="mono mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground/80">
                        {leagueShort(ev.league) || mapCircuit(ev.league)}
                      </span>
                      <span aria-hidden="true">·</span>
                      {fmtRange(ev.start, ev.end)}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-border pt-3">
          {[
            { href: "/tournaments?league=PBA1", label: "PBA Tour", icon: Trophy },
            { href: "/tournaments?league=LPBA1", label: "LPBA Tour", icon: Trophy },
            { href: "/teams", label: "Team League", icon: Users },
            { href: "/compare", label: "Compare", icon: Scale },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-1.5 rounded-md border border-border/80 bg-secondary/40 px-2.5 py-1.5 text-[11.5px] font-medium text-muted-foreground transition-[background-color,border-color,color,transform] duration-150 hover:border-foreground/20 hover:bg-accent hover:text-foreground active:scale-[0.98]"
              >
                <Icon className="size-3 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {seasonLeaderCategories.length > 0 && (
        <section aria-label="Season stat leaders" className="border-t border-border pt-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">Season Leaders</h2>
            <Link
              href="/records"
              className="group/link inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
            >
              All
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/link:translate-x-0.5"
              >
                →
              </span>
            </Link>
          </div>
          <HomeSeasonLeadersCard categories={seasonLeaderCategories} />
        </section>
      )}

      <section aria-label="Team League standings" className="border-t border-border pt-4">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            {teamSeason && liveRound?.라운드 ? `Team League · R${liveRound.라운드}` : "Team League"}
          </h2>
          <Link
            href="/teams"
            className="group/link inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            Table
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/link:translate-x-0.5"
            >
              →
            </span>
          </Link>
        </div>

        {standings.length > 0 ? (
          <>
            <div className="mb-1 grid grid-cols-[16px_minmax(0,1fr)_36px_26px] items-center gap-2 px-1 text-[10.5px] font-medium uppercase tracking-wide text-muted-foreground">
              <span className="text-center">#</span>
              <span>Club</span>
              <span className="text-right">W-L</span>
              <span className="text-right">Pts</span>
            </div>
            <ul className="divide-y divide-border/80">
            {standings.slice(0, 6).map((team, idx) => {
              const logo = clubLogoFor(team.code, team.name);
              const badge = clubBadge(team.name, idx);
              const clubLabel = shortClubName(team.shortName || team.name);
              return (
                <li
                  key={team.code}
                  className="group/team -mx-0.5 grid grid-cols-[16px_minmax(0,1fr)_36px_26px] items-center gap-2 rounded-md px-1.5 py-2 transition-colors duration-150 hover:bg-accent/60"
                >
                  <span
                    className={`mono text-center text-[11px] ${
                      team.rank <= 3
                        ? "font-semibold text-foreground"
                        : "font-medium text-muted-foreground"
                    }`}
                  >
                    {team.rank}
                  </span>
                  <Link
                    href={`/teams/${encodeURIComponent(team.code)}`}
                    className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-foreground hover:text-foreground"
                  >
                    {logo ? (
                      <SafeImage
                        src={photoUrl(logo, 96) ?? logo}
                        alt=""
                        className="size-5 shrink-0 rounded bg-white object-contain p-0.5 ring-1 ring-border transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/team:scale-105"
                        fallback={
                          <span className={`cr ${badge.cls}`} aria-hidden="true">
                            {badge.code}
                          </span>
                        }
                      />
                    ) : (
                      <span className={`cr ${badge.cls}`} aria-hidden="true">
                        {badge.code}
                      </span>
                    )}
                    <span className="truncate transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/team:translate-x-[1.5px]">
                      {clubLabel}
                    </span>
                  </Link>
                  <span className="mono text-right text-[11px] text-muted-foreground">
                    {team.wins}-{team.losses}
                  </span>
                  <span className="mono text-right text-xs font-semibold text-foreground">
                    {team.points}
                  </span>
                </li>
              );
            })}
            </ul>
          </>
        ) : (
          <p className="py-4 text-xs text-muted-foreground">Standings unavailable.</p>
        )}
      </section>
    </>
  );

  // When in standby (no live tables), the center hero carousel cycles through `heroArticles` —
  // deduplicate all hero stories from the right-rail Latest News card whenever enough articles exist.
  const heroSeqs = new Set(heroArticles.map((a) => a.seq));
  const nonHeroArticles = articles.filter((a) => !heroSeqs.has(a.seq));
  const standbyPool =
    nonHeroArticles.length >= 4
      ? nonHeroArticles
      : [...nonHeroArticles, ...remainingArticles.filter((a) => !nonHeroArticles.some((n) => n.seq === a.seq))];
  const railLeadArticle =
    initialLive.length === 0 && standbyPool.length > 0 ? standbyPool[0] : leadArticle;
  const railLeadPhoto = railLeadArticle?.image
    ? (eventArtUrl(railLeadArticle.image, 768) ?? railLeadArticle.image)
    : null;
  const railLeadSplit = railLeadArticle ? splitNewsHeadline(railLeadArticle.title) : null;
  const railListArticles =
    initialLive.length === 0
      ? standbyPool.filter((a) => a.seq !== railLeadArticle?.seq)
      : articles.filter((a) => a.seq !== railLeadArticle?.seq);

  const rightRailSlot = (
    <>
      <HomeRankingsCard pba={pbaRankItems} lpba={lpbaRankItems} prize={prizeRankItems} />

      <section aria-label="PBA Newsroom" className="border-t border-border pt-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Latest News</h2>
          <Link
            href="/news"
            className="group/link inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            All news
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/link:translate-x-0.5"
            >
              →
            </span>
          </Link>
        </div>

        {railLeadArticle && (
          <Link
            href={`/news/${railLeadArticle.seq}`}
            className="group block pb-3.5 text-foreground hover:text-foreground"
          >
            <div className="aspect-[16/10] w-full overflow-hidden rounded-lg bg-zinc-950 ring-1 ring-white/5 transition-shadow duration-300 group-hover:ring-white/20">
              {railLeadPhoto ? (
                <SafeImage
                  src={railLeadPhoto}
                  alt={railLeadArticle.title}
                  className="h-full w-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                  fallback={
                    <div className="flex h-full w-full items-center justify-center bg-zinc-950 text-xs font-medium text-zinc-400">
                      PBA Newsroom
                    </div>
                  }
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-zinc-950 text-xs font-medium text-zinc-400">
                  PBA Newsroom
                </div>
              )}
            </div>
            <div className="pt-2.5">
              <div className="mono text-[11px] text-muted-foreground">
                {railLeadSplit?.kicker || "Featured"} · {fmtDate(railLeadArticle.date)}
              </div>
              <h3 className="mt-1 line-clamp-3 text-[14.5px] font-semibold leading-snug text-foreground underline decoration-transparent decoration-[1.5px] underline-offset-4 transition-[text-decoration-color] duration-200 group-hover:decoration-foreground/45">
                {railLeadSplit?.headline ?? railLeadArticle.title}
              </h3>
            </div>
          </Link>
        )}

        <div className="divide-y divide-border/80 border-t border-border/80">
          {railListArticles.slice(0, 3).map((art) => {
            const thumb = art.image ? (eventArtUrl(art.image, 256) ?? art.image) : null;
            const split = splitNewsHeadline(art.title);
            return (
              <Link
                key={art.seq}
                href={`/news/${art.seq}`}
                className="group -mx-1.5 flex items-start gap-3 rounded-lg px-1.5 py-2.5 text-foreground transition-colors duration-150 hover:bg-accent/55 hover:text-foreground"
              >
                <div className="relative h-[54px] w-[78px] shrink-0 overflow-hidden rounded-md bg-zinc-950 ring-1 ring-white/5">
                  {thumb ? (
                    <SafeImage
                      src={thumb}
                      alt=""
                      className="h-full w-full object-cover object-top transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
                      fallback={
                        <div className="flex h-full w-full items-center justify-center bg-zinc-950 text-[10px] font-semibold text-zinc-400">
                          PBA
                        </div>
                      }
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-zinc-950 text-[10px] font-semibold text-zinc-400">
                      PBA
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-3 text-[12.5px] font-medium leading-snug text-foreground underline decoration-transparent decoration-1 underline-offset-3 transition-[text-decoration-color] duration-200 group-hover:decoration-foreground/45">
                    {split.headline}
                  </h3>
                  <p className="mono mt-1 text-[11px] text-muted-foreground">
                    {fmtDate(art.date)}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </>
  );

  return (
    <HomeArenaHub
      initialLive={initialLive}
      initialFeedReachable={feed.reachable}
      initialFetchedAt={feed.fetchedAt}
      days={days}
      teamFallback={teamFallback}
      leadStories={leadStories}
      leftRailSlot={leftRailSlot}
      rightRailSlot={rightRailSlot}
    />
  );
}
