import { asset, isRealAsset } from "../pba/http.ts";
import {
  cleanDisplayText,
  hasHangul,
  int,
  isoDay,
  kstDay,
  pick,
  isPlaceholder,
  romanizeKoreanName,
  safeHttpUrl,
  toDate,
} from "../format.ts";
import type { RawTournament } from "../pba/types.ts";
import { pickCleanPlayerName } from "./players.ts";

export type EventStatus = "live" | "upcoming" | "completed";

export interface Event {
  id: string;
  title: string;
  league: string;
  season: string;
  start: Date | null;
  end: Date | null;
  venue: string;
  sponsor: string;
  prizePool: string;
  championPrize: string;
  broadcast: string;
  defendingChampion: string;
  table: string;
  ball: string;
  cloth: string;
  entrants: { players: number | null; teams: number | null };
  logo: string | null;
  hasDetail: boolean;
  guideUrl: string | null;
  status: EventStatus;
  raw: RawTournament;
}

export function eventStatus(start: Date | null, end: Date | null, now = new Date()): EventStatus {
  const today = kstDay(now);
  const s = isoDay(start);
  const e = isoDay(end);
  if (s && e) {
    if (today >= s && today <= e) return "live";
    if (today < s) return "upcoming";
    return "completed";
  }
  if (s) return s < today ? "completed" : "upcoming";
  return "upcoming";
}

export function normalizeEvent(raw: RawTournament): Event {
  const start = toDate(raw.MATCH_START_DATE);
  const end = toDate(raw.MATCH_END_DATE);
  const rawChamp = pickCleanPlayerName(raw.PREV_WINNER_NAME_EN, raw.PREV_WINNER_NAME) || "—";
  return {
    id: raw.SEQ,
    title: cleanDisplayText(pick(raw.TITLE_EN, raw.TITLE)) || "—",
    league: raw.LEAGUE_GUBUN,
    season: raw.SEASON_GUBUN,
    start,
    end,
    venue: cleanDisplayText(pick(raw.PLACE_EN, raw.PLACE)) || "—",
    sponsor: cleanDisplayText(pick(raw.SPONSOR_EN, raw.SPONSOR)) || "—",
    prizePool: cleanDisplayText(pick(raw.TOTAL_PRIZE_EN, raw.TOTAL_PRIZE)) || "—",
    championPrize: cleanDisplayText(pick(raw.WINNING_PRIZE_EN, raw.WINNING_PRIZE)) || "—",
    broadcast: cleanDisplayText(pick(raw.BROADCAST_EN, raw.BROADCAST)) || "—",
    defendingChampion: rawChamp === "—" ? "—" : hasHangul(rawChamp) ? romanizeKoreanName(rawChamp) : rawChamp,
    table: cleanDisplayText(pick(raw.TABLE_MODEL, raw.TABLE_MODEL)) || "—",
    ball: cleanDisplayText(pick(raw.BALL_MODEL, raw.BALL_MODEL)) || "—",
    cloth: cleanDisplayText(pick(raw.CLOTH_MODEL, raw.CLOTH_MODEL)) || "—",
    entrants: {
      players: isPlaceholder(raw.JOIN_PLAYER) ? null : int(raw.JOIN_PLAYER),
      teams: isPlaceholder(raw.JOIN_TEAM) ? null : int(raw.JOIN_TEAM),
    },
    logo: isRealAsset(raw.SPONSOR_LOGO_FILE_PATH) ? asset(raw.SPONSOR_LOGO_FILE_PATH) : null,
    hasDetail: raw.DETAIL_BTN_ACTIVE_YN === 1,
    guideUrl: safeHttpUrl(raw.TOURNAMENT_GUIDE_URL_EN || raw.TOURNAMENT_GUIDE_URL),
    status: eventStatus(start, end),
    raw,
  };
}

/** Chronological sort with undated events pushed to the end. */
export function byStart(a: Event, b: Event): number {
  const at = a.start?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const bt = b.start?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return at - bt;
}
