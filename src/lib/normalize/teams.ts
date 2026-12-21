import { asset, isRealAsset } from "../pba/http.ts";
import { eventArtUrl } from "../event-art.ts";
import { playerPhotoPath } from "../photo.ts";
import { cleanDisplayText, cleanPlayerName, hasHangul, int, num, romanizeKoreanName } from "../format.ts";
import type { RawTeamInfo, RawTeamMatch, RawTeamPlayerStat, RawTeamStat } from "../pba/types.ts";

export interface TeamStanding {
  code: string;
  name: string;
  shortName: string;
  rank: number;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  setWins: number;
  setLosses: number;
  setRatio: number;
  pointsFor: number;
  pointsAgainst: number;
  pointRatio: number;
  matches: number;
  average: number;
  highRun: number;
  logo: string | null;
  raw: RawTeamStat;
}

const CLUB_NAMES_EN: Record<string, string> = {
  T00001: "Shinhan ALPHAS",
  T00002: "Welcome Savings Bank WELCOME PHOENIX",
  T00003: "CROWN HAITAI LAON",
  T00004: "TS Shampoo PURADAK HEROES",
  T00005: "BlueOne ANGELS",
  T00006: "SK rent-a-car DIRECT",
  T00008: "NH Nonghyup Card GREEN FORCE",
  T00010: "Huons Healthcare Legend",
  T00017: "High1 Resort High1 Winners",
  T00020: "Hana Card HanaPay",
  T00021: "SY BUILDERS",
  T00022: "Woori Financial Capital WOORI WON WEEBIES",
  T00029: "Harim YONGGARIS",
  T00030: "Breakers",
};

const TEAM_BASES_EN: Record<string, string> = {
  서울: "Seoul",
  서울특별시: "Seoul",
  경기: "Gyeonggi-do",
  경기도: "Gyeonggi-do",
  고양: "Goyang",
  화성: "Hwaseong",
  수원: "Suwon",
  안산: "Ansan",
  경주: "Gyeongju",
  제주: "Jeju",
  부산: "Busan",
  인천: "Incheon",
};

function cleanTeamName(code: string | null | undefined, rawName: string | null | undefined): string {
  const cleaned = cleanDisplayText(rawName);
  if (cleaned && !hasHangul(cleaned)) return cleaned;
  return (code && CLUB_NAMES_EN[code]) || cleaned || code || "—";
}

function cleanTeamBase(rawBase: string | null | undefined): string {
  const cleaned = cleanDisplayText(rawBase);
  if (!cleaned) return "";
  return TEAM_BASES_EN[cleaned] ?? cleaned;
}

export function normalizeTeam(raw: RawTeamStat): TeamStanding {
  return {
    code: raw.팀코드,
    name: cleanTeamName(raw.팀코드, raw.이름),
    shortName: cleanTeamName(raw.팀코드, raw.팀단축명 || raw.이름),
    rank: int(raw.순위),
    points: int(raw.승점),
    wins: int(raw.승리수),
    draws: int(raw.무승부수),
    losses: int(raw.패배수),
    winRate: num(raw.승률),
    setWins: int(raw.세트승리수),
    setLosses: int(raw.세트패배수),
    setRatio: num(raw.세트득실률),
    pointsFor: int(raw.득점),
    pointsAgainst: int(raw.실점),
    pointRatio: num(raw.점수득실률),
    matches: int(raw.경기수),
    average: num(raw.애버리지),
    highRun: int(raw.하이런),
    logo: isRealAsset(raw.ImgUrl) ? asset(raw.ImgUrl) : null,
    raw,
  };
}

export interface TeamPlayer {
  code: string;
  name: string;
  nameEn: string;
  team: string;
  teamCode: string;
  teamLogo: string | null;
  photo: string | null;
  /** Raw upstream path, for `/api/photo`. */
  photoPath: string | null;
  nation: string;
  gender: string;
  birth: string | null;
  isCaptain: boolean;
  average: number;
  winRate: number;
  setWinRate: number;
  highRun: number;
  bankShots: number;
  bankShotRate: number;
  firstShotRate: number;
  attackRate: number;
  pointsFor: number;
  pointsAgainst: number;
  innings: number;
  matches: number;
  sets: number;
  setWins: number;
  setLosses: number;
  singlesWins: number;
  singlesLosses: number;
  doublesWins: number;
  doublesLosses: number;
  raw: RawTeamPlayerStat;
}

export function normalizeTeamPlayer(raw: RawTeamPlayerStat): TeamPlayer {
  const img = raw.ImgUrl || raw.선수이미지;
  const primary = cleanPlayerName(raw.이름);
  const secondary = cleanPlayerName(raw.외국이름);
  const latin = [primary, secondary].find((v) => v && !hasHangul(v));
  const resolvedName = latin ?? romanizeKoreanName(primary || secondary);
  const sets = int(raw.세트수) || int(raw.세트승리수) + int(raw.세트패배수);

  const rawPhoto = isRealAsset(img) ? asset(img) : null;
  const rawTeamLogo = isRealAsset(raw.팀로고) ? asset(raw.팀로고) : null;

  return {
    code: raw.선수코드,
    name: resolvedName || "—",
    nameEn: resolvedName || "—",
    team: cleanTeamName(raw.팀코드, raw.팀명),
    teamCode: raw.팀코드,
    teamLogo: rawTeamLogo ? (eventArtUrl(rawTeamLogo, 128) ?? rawTeamLogo) : null,
    photo: rawPhoto ? (eventArtUrl(rawPhoto, 256) ?? rawPhoto) : null,
    photoPath: playerPhotoPath(img),
    nation: raw.국가명 || "—",
    gender: raw.성별 === "F" ? "F" : "M",
    birth: raw.생년월일 ? String(raw.생년월일).slice(0, 10) : null,
    isCaptain: raw.리더여부 === "Y",
    average: num(raw.애버리지),
    winRate: num(raw.승률),
    setWinRate: num(raw.세트승률),
    highRun: int(raw.하이런),
    bankShots: int(raw.뱅크샷),
    bankShotRate: num(raw.뱅크샷성공률),
    firstShotRate: num(raw.초구성공률),
    attackRate: num(raw.공격성공률),
    pointsFor: int(raw.득점),
    pointsAgainst: int(raw.실점),
    innings: int(raw.이닝),
    matches: int(raw.경기수) || sets,
    sets,
    setWins: int(raw.세트승리수),
    setLosses: int(raw.세트패배수),
    singlesWins: int(raw.단식승리수),
    singlesLosses: int(raw.단식패배수),
    doublesWins: int(raw.복식승리수),
    doublesLosses: int(raw.복식패배수),
    raw,
  };
}

export interface TeamProfile {
  code: string;
  rosterCode: string;
  name: string;
  shortName: string;
  logo: string | null;
  logoThumb: string | null;
  coach: string;
  base: string;
  sponsor: string;
  description: string;
  raw: RawTeamInfo;
}

/** Coach names arrive with separator junk ("ㆍㆍ", "·") or "미정" for unfilled posts. */
function cleanPersonName(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  if (/^(미정|없음|tbd|tba|n\/a|-|—|0)$/i.test(raw)) return "";
  const stripped = raw
    .replace(/^[ㆍ·.,\-\s|/]+/, "")
    .replace(/[ㆍ·.,\-\s|/]+$/, "")
    .replace(/ㆍ|·/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (stripped.length < 2) return "";
  if (/^(미정|없음)$/.test(stripped)) return "";
  return stripped;
}

export function normalizeTeamProfile(raw: RawTeamInfo): TeamProfile {
  const rawCoach = cleanPersonName(raw.팀감독);
  const coach = rawCoach ? (hasHangul(rawCoach) ? romanizeKoreanName(rawCoach) : cleanPlayerName(rawCoach)) : "";
  return {
    code: raw.팀코드,
    rosterCode: String(raw.리그참여팀코드),
    name: cleanTeamName(raw.팀코드, raw.팀풀네임 || raw.팀단축명),
    shortName: cleanTeamName(raw.팀코드, raw.팀단축명 || raw.팀풀네임),
    logo: isRealAsset(raw.팀로고) ? asset(raw.팀로고) : null,
    logoThumb: isRealAsset(raw.팀로고썸네일) ? asset(raw.팀로고썸네일) : null,
    coach,
    base: cleanTeamBase(raw.팀연고지),
    sponsor: cleanDisplayText(raw.후원사명),
    description: cleanDisplayText(raw.팀설명),
    raw,
  };
}

export interface HeadToHeadCell {
  wins: number;
  losses: number;
  draws: number;
  setWins: number;
  setLosses: number;
  played: number;
}

/**
 * Build a lookup of `teamA|teamB` (with `teamA <= teamB`) -> result.
 *
 * `getTeamWinLoseByTeam` keys sides by numeric `리그참여팀코드` (e.g. `159..168`)
 * and emits two mirrored rows per pair (`A -> B` and `B -> A`) across all seasons.
 * Passing `rosterToClub` filters to the active season block, translates to club
 * codes (`T00002|T00010`), and keeps only one orientation per unordered pair.
 */
export function matchMatrix(
  matches: RawTeamMatch[],
  rosterToClub?: Map<string, string>,
): Map<string, HeadToHeadCell> {
  const matrix = new Map<string, HeadToHeadCell>();
  const seenPairs = new Set<string>();

  for (const match of matches) {
    const raw1 = String(match.참가팀코드1 ?? "").trim();
    const raw2 = String(match.참가팀코드2 ?? "").trim();
    if (!raw1 || !raw2 || raw1 === raw2) continue;

    let code1 = raw1;
    let code2 = raw2;
    if (rosterToClub && rosterToClub.size > 0) {
      const mapped1 = rosterToClub.get(raw1);
      const mapped2 = rosterToClub.get(raw2);
      if (!mapped1 || !mapped2) continue;
      code1 = mapped1;
      code2 = mapped2;
    }

    const key = [code1, code2].sort().join("|");
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);

    const existing = matrix.get(key) ?? { wins: 0, losses: 0, draws: 0, setWins: 0, setLosses: 0, played: 0 };
    const aIsFirst = code1 <= code2;
    existing.wins += aIsFirst ? int(match.승리수) : int(match.패배수);
    existing.losses += aIsFirst ? int(match.패배수) : int(match.승리수);
    existing.draws += int(match.무승부수);
    existing.setWins += aIsFirst ? int(match.세트승) : int(match.세트패);
    existing.setLosses += aIsFirst ? int(match.세트패) : int(match.세트승);
    existing.played += 1;
    matrix.set(key, existing);
  }
  return matrix;
}
