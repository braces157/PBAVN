import type { getPlayerProfile } from "@/lib/pba/profile";
import { translateKoreanTourTitle } from "@/lib/pba/service";
import { hasStatData, leagueByCode, normalizePlayer, normalizePlayerStat, winRate } from "@/lib/normalize";
import { cleanDisplayText, wonCompact } from "@/lib/format";
import type { TourTrendPoint } from "@/components/domain/tour-trend-chart";

type Profile = NonNullable<Awaited<ReturnType<typeof getPlayerProfile>>>;

export function profileModel(memCode: string, profile: Profile) {
  const { raw, seasons, requestedSeason, seasonCode, seasonStat, tourStats, computedRanks, careerRank } = profile;
  const currentSeason = seasons[0];
  const player = normalizePlayer(raw);
  const league = leagueByCode(player.league);

  const baseLine = normalizePlayerStat(seasonStat);
  const hasData = hasStatData(baseLine);

  const line = computedRanks
    ? {
        ...baseLine,
        ranks: {
          ...baseLine.ranks,
          winRate: baseLine.ranks.winRate || computedRanks.winRate,
          points: baseLine.ranks.points || computedRanks.points,
          shootoutRate: baseLine.ranks.shootoutRate || computedRanks.shootoutRate,
        },
      }
    : baseLine;
  const careerMatches = player.wins + player.losses;
  const careerEvents = careerRank ? Number(careerRank.참가횟수) || 0 : 0;
  const rate = winRate(player);
  const age = (() => {
    if (!player.birth) return null;
    const born = new Date(player.birth);
    if (Number.isNaN(born.getTime())) return null;
    const now = new Date();
    const years = now.getFullYear() - born.getFullYear();
    const beforeBirthday =
      now.getMonth() < born.getMonth() ||
      (now.getMonth() === born.getMonth() && now.getDate() < born.getDate());
    return beforeBirthday ? years - 1 : years;
  })();

  const seasonTitle = seasons.find((s) => s.SeasonCode === seasonCode)?.SeasonTitle ?? seasonCode;
  const currentSeasonTitle = currentSeason.SeasonTitle || currentSeason.SeasonCode;
  const autoFallbackFrom =
    !requestedSeason && seasonCode !== currentSeason.SeasonCode ? currentSeasonTitle : null;
  const lastName = player.name.trim().split(/\s+/).slice(-1)[0] ?? player.name;
  const matchesHref = `/players/${encodeURIComponent(player.code)}/matches?season=${encodeURIComponent(seasonCode)}`;

  const trendPoints: TourTrendPoint[] = [...tourStats]
    .reverse()
    .map((tour, idx) => {
      const stat = normalizePlayerStat(tour);
      const title = translateKoreanTourTitle(tour.TourTitleEn || tour.TourTitle) || `Tour ${idx + 1}`;
      return {
        id: `${tour.TourCode ?? idx}-${idx}`,
        title,
        shortLabel: shortTourLabel(title, idx + 1),
        avg: stat.average,
        hr: stat.highRun,
        matches: stat.matches,
        prize: wonCompact(tour.상금),
      };
    });

  return {
    ...profile,
    memCode, player, league, hasData, line, careerMatches, careerEvents, rate, age,
    seasonTitle, autoFallbackFrom, lastName, matchesHref, trendPoints,
  };
}

export type ProfileModel = ReturnType<typeof profileModel>;

function shortTourLabel(title: string, fallbackIndex: number): string {
  const clean = cleanDisplayText(title);
  if (!clean) return `T${fallbackIndex}`;
  if (/world\s*championship/i.test(clean)) return "World";
  const dreamMatch = /dream(?:\s+tour)?\s+(?:(\d+)(?:st|nd|rd|th)|(opening)|(final))/i.exec(clean);
  if (dreamMatch) {
    if (dreamMatch[2]) return "Dream 1";
    if (dreamMatch[3]) return "Dream F";
    if (dreamMatch[1]) return `Dream ${dreamMatch[1]}`;
  }
  const chalMatch = /challeng?e(?:\s+tour)?\s+(?:(\d+)(?:st|nd|rd|th)|(opening)|(final))/i.exec(clean);
  if (chalMatch) {
    if (chalMatch[2]) return "Chl 1";
    if (chalMatch[3]) return "Chl F";
    if (chalMatch[1]) return `Chl ${chalMatch[1]}`;
  }
  const stripped = clean
    .replace(/Recreation area for Nationals\s*/i, "")
    .replace(/Eco-Friendly Building Materials\s*/i, "")
    .replace(/The Mishik Artisan Ramen\s*/i, "")
    .replace(/\b(LPBA|PBA)\b/gi, "")
    .replace(/\b(World\s+)?Championsh?i?p?s?\b/gi, "")
    .replace(/\b(Charity|Opening|Tour|Hangawi|VÉRITÉ HOMME|Savings Bank|Financial Capital|Resort|rent-a-car)\b/gi, "")
    .replace(/\b20\d{2}(-\d{2,4})?\b/g, "")
    .replace(/\b\d{2}-\d{2}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/nh\s*nonghyup|nhcard/i.test(stripped)) return "NH Card";
  if (/crown\s*haitai/i.test(stripped)) return "Crown";
  if (/hana\s*card/i.test(stripped)) return "Hana";
  if (/woori/i.test(stripped)) return "Woori";
  if (/welcome/i.test(stripped)) return "Welcome";
  if (/high1/i.test(stripped)) return "High1";
  if (/huons/i.test(stripped)) return "Huons";
  if (/harim/i.test(stripped)) return "Harim";
  if (/blueone/i.test(stripped)) return "BlueOne";
  if (/hanoi/i.test(stripped)) return "Hanoi";
  if (/^sk\b/i.test(stripped)) return "SK";
  if (/^sy\b/i.test(stripped)) return "SY";
  if (/^ts\b/i.test(stripped)) return "TS";
  const firstWord = stripped.split(/\s+/)[0] ?? "";
  if (firstWord.length >= 2) {
    return firstWord.length > 9 ? `${firstWord.slice(0, 8)}…` : firstWord;
  }
  return `T${fallbackIndex}`;
}
