import { normalizeNationCode } from "../../lib/flag.ts";
import type { MatchState } from "@/lib/pba/matches-on-day";

export interface TodayMatchEventSummary {
  id: string;
  title: string;
  league: string;
}

export interface TodayMatchItem {
  key: string;
  state: MatchState;
  home: string;
  away: string;
  homeAliases?: string[];
  awayAliases?: string[];
  homeMemCode: string | null;
  awayMemCode: string | null;
  homeNation?: string | null;
  awayNation?: string | null;
  homeSets: number | null;
  awaySets: number | null;
  homeWon: boolean;
  awayWon: boolean;
  homeAverage: number | null;
  awayAverage: number | null;
  homeHighRun: number | null;
  awayHighRun: number | null;
  clock: string | null;
  round: string;
  href: string | null;
  isPointsFormat?: boolean;
  eventId: string | null;
}

export interface TodayMatchesBoard {
  day: string;
  partial: boolean;
  events: TodayMatchEventSummary[];
  matches: TodayMatchItem[];
}

const COUNTRY_NAME: Record<string, string> = {
  VN: "Vietnam",
  KR: "Korea",
  ES: "Spain",
  TR: "Turkey",
  BE: "Belgium",
  NL: "Netherlands",
  JP: "Japan",
  CO: "Colombia",
  GR: "Greece",
  KH: "Cambodia",
  FR: "France",
  DE: "Germany",
  IT: "Italy",
  EG: "Egypt",
  AT: "Austria",
  PT: "Portugal",
  US: "USA",
  DK: "Denmark",
  SE: "Sweden",
  MX: "Mexico",
  CN: "China",
  EC: "Ecuador",
  PE: "Peru",
  GB: "Great Britain",
  TW: "Chinese Taipei",
  BR: "Brazil",
  AR: "Argentina",
  CH: "Switzerland",
  PL: "Poland",
  CZ: "Czechia",
  RO: "Romania",
  HU: "Hungary",
  TH: "Thailand",
  MY: "Malaysia",
  PH: "Philippines",
  AU: "Australia",
  CA: "Canada",
};

const isoByNation = new Map(Object.keys(COUNTRY_NAME).map(iso => [normalizeNationCode(iso), iso]));

export function toIso2(code: string | null | undefined): string | null {
  const nation = normalizeNationCode(code);
  if (!nation) return null;
  return isoByNation.get(nation) ?? (/^[A-Z]{2}$/.test(nation) ? nation : null);
}

export function countryLabel(iso2: string): string {
  return COUNTRY_NAME[iso2] ?? iso2;
}

export function countryCounts(matches: TodayMatchItem[]) {
  const counts = new Map<string, number>();
  for (const match of matches) {
    const seen = new Set<string>();
    const h = toIso2(match.homeNation);
    const a = toIso2(match.awayNation);
    if (h) seen.add(h);
    if (a) seen.add(a);
    for (const code of seen) {
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }
  const pinned = ["VN", "KR"];
  return [...counts.entries()].sort(([codeA, countA], [codeB, countB]) => {
    const pinA = pinned.indexOf(codeA);
    const pinB = pinned.indexOf(codeB);
    if (pinA !== -1 || pinB !== -1) {
      if (pinA === -1) return 1;
      if (pinB === -1) return -1;
      return pinA - pinB;
    }
    if (countB !== countA) return countB - countA;
    return codeA.localeCompare(codeB);
  });
}

export function groupTodayMatches(matches: TodayMatchItem[], events: TodayMatchEventSummary[]) {
  const byId = new Map(events.map(event => [event.id, event]));
  const groups = new Map<string, { key: string; event: TodayMatchEventSummary | null; matches: TodayMatchItem[] }>();
  for (const match of matches) {
    const key = match.eventId ?? "other";
    const group = groups.get(key);
    if (group) group.matches.push(match);
    else groups.set(key, { key, event: byId.get(key) ?? null, matches: [match] });
  }
  return [...groups.values()];
}
