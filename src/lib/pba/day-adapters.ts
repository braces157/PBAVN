import { cleanPlayerName, clockLabel } from "../format";
import type { DatedMatch } from "./bracket-dated-parse";
import type { CalendarEvent } from "./calendar";
import type { LiveTourCard, UpcomingTourCard } from "./day-cards-parse";
import type { DayMatch, MatchState } from "./matches-on-day";
import { getPlayerNameIndex, resolveKoreanName } from "./player-identity";

/** An unplayed row is live once its own kickoff has passed, otherwise up next. */
function datedState(row: DatedMatch, now: string): MatchState {
  const decided = row.sides.some((side) => side.won);
  if (decided) return "final";
  return row.at && row.at <= now ? "live" : "next";
}

export function datedToDayMatch(
  row: DatedMatch,
  names: string[] | undefined,
  event: CalendarEvent,
  now: string,
): DayMatch {
  const korean = getPlayerNameIndex();
  // The English names arrive per side, in row order; the index is the fallback
  // for a player the English response did not name.
  const [home, away] = row.sides.map(
    (side, index) => names?.[index] ?? resolveKoreanName(side.nameKo, korean),
  );
  const [a, b] = row.sides;
  const state = datedState(row, now);
  return {
    key: `match-${row.pstCode}`,
    pstCode: row.pstCode,
    state,
    home: home ?? "—",
    away: away ?? "—",
    homeMemCode: a?.memCode ?? null,
    awayMemCode: b?.memCode ?? null,
    ...(a?.nation ? { homeNation: a.nation } : {}),
    ...(b?.nation ? { awayNation: b.nation } : {}),
    homeSets: state === "final" ? (a?.sets ?? null) : null,
    awaySets: state === "final" ? (b?.sets ?? null) : null,
    homeWon: state === "final" && Boolean(a?.won),
    awayWon: state === "final" && Boolean(b?.won),
    homeAverage: state === "final" ? (a?.average ?? null) : null,
    awayAverage: state === "final" ? (b?.average ?? null) : null,
    homeHighRun: state === "final" ? (a?.highRun ?? null) : null,
    awayHighRun: state === "final" ? (b?.highRun ?? null) : null,
    at: row.at,
    clock: clockLabel(row.at),
    round: row.round,
    matchNo: row.matchNo,
    href: `/matches/${row.pstCode}`,
    ...(row.isPointsFormat ? { isPointsFormat: true } : {}),
    event,
  };
}

export function liveCardToDayMatch(card: LiveTourCard, event: CalendarEvent, now: string): DayMatch {
  const [a, b] = card.sides;
  return {
    key: `match-${card.pstCode}`,
    pstCode: card.pstCode,
    state: "live",
    home: cleanPlayerName(a?.name) || "—",
    away: cleanPlayerName(b?.name) || "—",
    homeMemCode: a?.memCode ?? null,
    awayMemCode: b?.memCode ?? null,
    ...(a?.nation ? { homeNation: a.nation } : {}),
    ...(b?.nation ? { awayNation: b.nation } : {}),
    homeSets: a?.sets ?? null,
    awaySets: b?.sets ?? null,
    homeWon: false,
    awayWon: false,
    homeAverage: a?.average ?? null,
    awayAverage: b?.average ?? null,
    homeHighRun: a?.highRun ?? null,
    awayHighRun: b?.highRun ?? null,
    at: now,
    clock: null,
    round: card.round || "Live",
    matchNo: card.matchNo,
    href: `/matches/${card.pstCode}?live=1`,
    event,
  };
}

export function upcomingCardToDayMatch(
  card: UpcomingTourCard,
  tourCode: string,
  event: CalendarEvent,
  day: string,
): DayMatch {
  const [a, b] = card.sides;
  const homeMem = a?.memCode ?? null;
  const awayMem = b?.memCode ?? null;
  const homeName = cleanPlayerName(a?.name) || "—";
  const awayName = cleanPlayerName(b?.name) || "—";
  const fixtureParams = new URLSearchParams({
    seq: event.id,
    round: card.round || "Scheduled",
    home: homeName,
    away: awayName,
    day,
    ...(card.clock ? { clock: card.clock } : {}),
    ...(card.matchNo ? { match: card.matchNo } : {}),
    ...(homeMem ? { a: homeMem } : {}),
    ...(awayMem ? { b: awayMem } : {}),
  });
  const href = `/fixtures?${fixtureParams.toString()}`;
  return {
    key: `next-${tourCode}-${card.matchNo}-${homeMem ?? a?.name ?? "a"}-${awayMem ?? b?.name ?? "b"}`,
    pstCode: "",
    state: "next",
    home: homeName,
    away: awayName,
    homeMemCode: homeMem,
    awayMemCode: awayMem,
    ...(a?.nation ? { homeNation: a.nation } : {}),
    ...(b?.nation ? { awayNation: b.nation } : {}),
    homeSets: null,
    awaySets: null,
    homeWon: false,
    awayWon: false,
    homeAverage: null,
    awayAverage: null,
    homeHighRun: null,
    awayHighRun: null,
    at: card.clock ? `${day} ${card.clock}` : null,
    clock: card.clock,
    round: card.round || "Scheduled",
    matchNo: card.matchNo,
    href,
    event,
  };
}
