import { asset, isRealAsset } from "../pba/http.ts";
import { playerPhotoPath } from "../photo.ts";
import { cleanPlayerName, hasHangul, int, num, isPlaceholder, romanizeKoreanName } from "../format.ts";
import type { RawPlayer, RawPlayerStat } from "../pba/types.ts";

export function pickCleanPlayerName(en?: string | null, ko?: string | null): string {
  const ce = cleanPlayerName(en);
  if (ce && ce !== "—" && !isPlaceholder(ce)) return ce;
  const ck = cleanPlayerName(ko);
  return ck && ck !== "—" && !isPlaceholder(ck) ? ck : "";
}

export interface Player {
  code: string;
  name: string;
  nameKo: string;
  shortName: string;
  nation: string;
  gender: string;
  birth: string | null;
  league: string;
  photo: string | null;
  photoLarge: string | null;
  /** Raw upstream path, for `/api/photo`. Photos render from the big copy, not this one. */
  photoPath: string | null;
  average: number;
  highRun: number;
  bankShotRate: number;
  wins: number;
  losses: number;
  draws: number;
  prize: number;
  prizeRank: number;
  points: number;
  pointsRank: number;
}

export function normalizePlayer(raw: RawPlayer): Player {
  const pickedName = pickCleanPlayerName(raw.PlayerNameEN, raw.PlayerNameKO);
  const pickedShort = pickCleanPlayerName(raw.PlayerNameENShort, raw.PlayerNameKOShort);
  return {
    code: raw.MemCode,
    name: hasHangul(pickedName) ? romanizeKoreanName(pickedName) : pickedName || "—",
    nameKo: raw.PlayerNameKO,
    shortName: hasHangul(pickedShort) ? romanizeKoreanName(pickedShort) : pickedShort || "—",
    nation: raw.NationCode || "—",
    gender: raw.Gender === "F" ? "F" : "M",
    birth: raw.BirthDay ? String(raw.BirthDay).slice(0, 10) : null,
    league: raw.LeagueCode,
    photo: isRealAsset(raw.ImgURL) ? asset(raw.ImgURL) : null,
    photoLarge: isRealAsset(raw.ImgURLBig) ? asset(raw.ImgURLBig) : null,
    photoPath: playerPhotoPath(raw.ImgURLBig) ?? playerPhotoPath(raw.ImgURL),
    average: num(raw.Average),
    highRun: int(raw.HR),
    bankShotRate: num(raw.BankShotRate),
    wins: int(raw.Win),
    losses: int(raw.Lose),
    draws: int(raw.Draw),
    prize: num(raw.Prize),
    prizeRank: int(raw.PrizeRank),
    points: num(raw.RankingPoint),
    pointsRank: int(raw.RankingPointRank),
  };
}

export function winRate(p: { wins: number; losses: number; draws?: number }): number {
  const total = p.wins + p.losses + (p.draws ?? 0);
  if (!total) return 0;
  return (p.wins / total) * 100;
}

export interface PlayerStatLine {
  matches: number;
  wins: number;
  losses: number;
  winRate: number;
  setWins: number;
  setLosses: number;
  innings: number;
  points: number;
  average: number;
  highRun: number;
  onePoint: number;
  twoPoint: number;
  bankShots: number;
  bankShotRate: number;
  longRunCount: number;
  longRunRate: number;
  firstShotRate: number;
  attackMade: number;
  attackTried: number;
  attackRate: number;
  shootoutRate: number;
  ranks: {
    average: number;
    highRun: number;
    winRate: number;
    bankShotRate: number;
    longRunRate: number;
    firstShotRate: number;
    attackRate: number;
    points: number;
    prize: number;
    rankingPoints: number;
    shootoutRate: number;
  };
}

const EMPTY_STAT: PlayerStatLine = {
  matches: 0,
  wins: 0,
  losses: 0,
  winRate: 0,
  setWins: 0,
  setLosses: 0,
  innings: 0,
  points: 0,
  average: 0,
  highRun: 0,
  onePoint: 0,
  twoPoint: 0,
  bankShots: 0,
  bankShotRate: 0,
  longRunCount: 0,
  longRunRate: 0,
  firstShotRate: 0,
  attackMade: 0,
  attackTried: 0,
  attackRate: 0,
  shootoutRate: 0,
  ranks: {
    average: 0,
    highRun: 0,
    winRate: 0,
    bankShotRate: 0,
    longRunRate: 0,
    firstShotRate: 0,
    attackRate: 0,
    points: 0,
    prize: 0,
    rankingPoints: 0,
    shootoutRate: 0,
  },
};

export function normalizePlayerStat(raw: RawPlayerStat | null | undefined): PlayerStatLine {
  if (!raw) return EMPTY_STAT;
  return {
    matches: int(raw.경기수),
    wins: int(raw.승리수),
    losses: int(raw.패배수),
    winRate: num(raw.승률),
    setWins: int(raw.세트승리수),
    setLosses: int(raw.세트패배수),
    innings: int(raw.이닝수),
    points: int(raw.점수),
    average: num(raw.에버리지),
    highRun: int(raw.하이런),
    onePoint: int(raw.원포인트),
    twoPoint: int(raw.투포인트),
    bankShots: int(raw.뱅크샷),
    bankShotRate: num(raw.뱅크샷비율),
    longRunCount: int(raw.장타수),
    longRunRate: num(raw.장타율),
    firstShotRate: num(raw.초구성공률),
    attackMade: int(raw.공격성공수),
    attackTried: int(raw.공격시도수),
    attackRate: num(raw.공격성공률),
    shootoutRate: num(raw.승부치기승률),
    ranks: {
      average: int(raw.에버리지순위),
      highRun: int(raw.하이런순위),
      // The service answers 1 for 승률순위 and 승부치기승률순위 for every player
      // (verified Nov 2026 from 0% to 89% win rates), so both are dropped rather
      // than shown as a circuit lead nobody holds. 0 renders as "no rank".
      winRate: 0,
      bankShotRate: int(raw.뱅크샷비율순위),
      longRunRate: int(raw.장타율순위),
      firstShotRate: int(raw.초구성공률순위),
      attackRate: int(raw.공격성공률순위),
      points: int(raw.총점순위),
      prize: int(raw.상금순위),
      rankingPoints: int(raw.랭킹포인트순위),
      shootoutRate: 0,
    },
  };
}

export function hasStatData(line: PlayerStatLine): boolean {
  return line.matches > 0 || line.wins > 0 || line.innings > 0;
}

/** The 26 `Category` values the season-leader feed reports. */
export const LEADER_CATEGORIES: { key: string; label: string; unit: "avg" | "int" | "pct" }[] = [
  { key: "에버리지", label: "Average", unit: "avg" },
  { key: "하이런", label: "High run", unit: "int" },
  { key: "최다승", label: "Most wins", unit: "int" },
  { key: "우승횟수", label: "Most titles", unit: "int" },
  { key: "공격성공률", label: "Attack success", unit: "pct" },
  { key: "초구성공률", label: "First-shot success", unit: "pct" },
  { key: "장타율", label: "Long-run rate", unit: "pct" },
  { key: "뱅크샷비율", label: "Bank-shot rate", unit: "pct" },
  { key: "뱅크샷", label: "Bank shots made", unit: "int" },
  { key: "기대득점", label: "Expected pts / inn", unit: "avg" },
  { key: "퍼펙트큐", label: "Perfect cues", unit: "int" },
  { key: "점수", label: "Points", unit: "int" },
  { key: "세트승", label: "Sets won", unit: "int" },
  { key: "승부치기승", label: "Shootout wins", unit: "int" },
];
