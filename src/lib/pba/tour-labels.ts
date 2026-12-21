import { cleanDisplayText, hasHangul } from "../format";
import { getPlayerNameIndex, resolveKoreanName, resolvePlayerCode } from "./player-identity";
import tourTitles from "./data/tour-titles.json";

const VENUES: Record<string, string> = {
  "고양 킨텍스 PBA 스타디움": "Goyang Kintex PBA Stadium",
  "포항종합운동장 실내체육관": "Pohang Indoor Gymnasium",
  "화성종합경기타운 실내체육관": "Hwaseong Indoor Gymnasium",
  "광명시민체육관": "Gwangmyeong Citizens Gymnasium",
  "제주 한라체육관": "Jeju Halla Gymnasium",
  "고양체육관": "Goyang Gymnasium",
};

const SPONSORS: Record<string, string> = {
  웰컴저축은행: "Welcome Savings Bank",
  신한금융투자: "Shinhan Financial Investment",
  하나카드: "Hana Card",
  NH농협카드: "NH Nonghyup Card",
  우리금융캐피탈: "Woori Financial Capital",
  "SK렌터카": "SK rent-a-car",
  하이원리조트: "High1 Resort",
  에스와이: "SY",
  크라운해태: "Crown Haitai",
  휴온스: "Huons",
  하림: "Harim",
  제비스코: "JEVISCO",
  삼다수: "Jeju Samdasoo",
  블루원리조트: "Blueone Resort",
  고리나: "Gorina",
  "프로당구협회(PBA)": "Professional Billiards Association",
};

export function englishVenue(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "—";
  if (VENUES[raw]) return VENUES[raw];
  // Partial matches cover venues published with a suffix ("… 실내체육관 A").
  const partial = Object.keys(VENUES).find((key) => raw.includes(key));
  return partial ? VENUES[partial] : raw;
}

export function englishSponsor(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "—";
  const exact = SPONSORS[raw];
  if (exact) return exact;
  const partial = Object.keys(SPONSORS).find((key) => raw.includes(key));
  return partial ? SPONSORS[partial] : raw;
}

/** `2026-2027` + Korean league title -> a stable English league name. */
export function teamLeagueTitle(seasonName: string): string {
  return `PBA Team League ${seasonName}`;
}

export function englishRoundStatus(status: string | null | undefined): string {
  const s = (status ?? "").trim();
  if (s === "진행중") return "In progress";
  if (s === "종료") return "Completed";
  if (s === "예정" || s === "진행예정") return "Upcoming";
  return s || "—";
}

export function translateKoreanTourTitle(rawTitle: string | null | undefined): string {
  const cleaned = cleanDisplayText(rawTitle);
  if (!cleaned) return "";
  if (!hasHangul(cleaned)) return cleaned;

  let out = cleaned;
  for (const [ko, en] of Object.entries(SPONSORS)) {
    out = out.replaceAll(ko, en);
  }
  out = out
    .replace(/제(\d+)차\s*투어/g, "Tour $1")
    .replace(/제(\d+)차/g, "No.$1")
    .replace(/월드\s*챔피언십/g, "World Championship")
    .replace(/챔피언십/g, "Championship")
    .replace(/개막전/g, "Opening Tour")
    .replace(/파이널/g, "Final")
    .replace(/드림투어/g, "PBA Dream Tour")
    .replace(/챌린지투어/g, "PBA Challenge Tour")
    .replace(/투어/g, "Tour")
    .replace(/채리티/g, "Charity")
    .replace(/한가위/g, "Hangawi")
    .replace(/하노이\s*오픈/g, "Hanoi Open")
    .replace(/팀리그/g, "Team League")
    .replace(/포스트시즌/g, "Postseason")
    .replace(/\s+/g, " ")
    .trim();
  return out;
}

export interface TourTitleEntry {
  titleEn: string;
  titleKo: string;
  seq: string;
}

/** Tour code → English title. */
let tourTitleIndex: Map<string, TourTitleEntry> | null = null;

export function getTourTitleIndex(): Map<string, TourTitleEntry> {
  // The artefacts are static, so the map is built once per process. This used to
  // rebuild per call, and the champion columns call it per row.
  if (!tourTitleIndex) {
    const index = new Map<string, TourTitleEntry>();
    for (const [key, title] of Object.entries(tourTitles as Record<string, string>)) {
      if (title) index.set(key, { titleEn: title, titleKo: title, seq: key });
    }
    tourTitleIndex = index;
  }
  return tourTitleIndex;
}

/** Resolve a tour row's Korean title and champion into English where possible. */
export function resolveTourLabels(rows: {
  title: string;
  champion: string;
  code: string | number;
}[]): { title: string; champion: string; championCode: string | null }[] {
  const titles = getTourTitleIndex();
  const names = getPlayerNameIndex();
  return rows.map((row) => {
    const entry = titles.get(String(row.code));
    const title = cleanDisplayText(entry?.titleEn) || translateKoreanTourTitle(row.title);
    const champion = resolveKoreanName(row.champion, names);
    const championCode = resolvePlayerCode(row.champion) ?? resolvePlayerCode(champion);
    return {
      title,
      champion,
      championCode,
    };
  });
}
