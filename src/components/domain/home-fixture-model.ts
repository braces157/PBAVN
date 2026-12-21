import { normalizeNationCode } from "../../lib/flag.ts";
import { formatPlayerName, formatRoundLabel, isQualifyingRound } from "../../lib/format.ts";
import type { FollowedPlayer } from "@/lib/following";
import type { HomeCircuit, HomeDaySlice, HomeFixtureRow, HomeLiveCard } from "./home-types";
import { matchesPlayer } from "./player-identity-match.ts";

export type CircuitFilter = "ALL" | "PBA" | "LPBA" | "TEAM" | "FOLLOWING";

function roundPriority(round: string): number {
  const r = formatRoundLabel(round).toLowerCase();
  if (r === "final") return 0;
  if (r === "semi-final") return 1;
  if (r === "quarter-final") return 2;
  if (r.includes("16")) return 3;
  if (r.includes("32")) return 4;
  if (r.includes("64")) return 5;
  if (r.includes("128")) return 6;
  if (r.includes("256")) return 7;
  if (r.includes("512")) return 8;
  if (r.includes("team") || r.startsWith("round ")) return 9;
  if (isQualifyingRound(r)) return 20;
  return 10;
}

export function fixtureNation(row: HomeFixtureRow, side: "home" | "away"): string | null {
  const nation = side === "home" ? row.homeNation : row.awayNation;
  return nation ?? (row.circuit === "DREAM" ? "KOR" : null);
}

export function pickDefaultDayKey(days: HomeDaySlice[]): HomeDaySlice["key"] {
  const byKey = new Map(days.map((d) => [d.key, d]));
  if ((byKey.get("today")?.rows.length ?? 0) > 0) return "today";
  if ((byKey.get("tomorrow")?.rows.length ?? 0) > 0) return "tomorrow";
  if ((byKey.get("yesterday")?.rows.length ?? 0) > 0) return "yesterday";
  return "today";
}

export function followsFixture(row: HomeFixtureRow, players: FollowedPlayer[]) {
  return players.some((player) =>
    matchesPlayer(player, { name: row.home, memCode: row.homeMemCode }) ||
    matchesPlayer(player, { name: row.away, memCode: row.awayMemCode }),
  );
}

export function groupFixtures(filteredFixtures: HomeFixtureRow[]) {
  const groups = new Map<
    string,
    {
      key: string;
      circuit: HomeCircuit;
      circuitLabel: string;
      roundLabel: string;
      isQualifying: boolean;
      isPointsFormat: boolean;
      priority: number;
      rows: HomeFixtureRow[];
    }
  >();

  for (const row of filteredFixtures) {
    const roundLabel = formatRoundLabel(row.round);
    const key = `${row.circuitLabel}::${roundLabel}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        circuit: row.circuit,
        circuitLabel: row.circuitLabel,
        roundLabel,
        isQualifying: isQualifyingRound(roundLabel),
        isPointsFormat: Boolean(row.isPointsFormat),
        priority: roundPriority(roundLabel),
        rows: [],
      };
      groups.set(key, group);
    } else if (row.isPointsFormat) {
      group.isPointsFormat = true;
    }
    group.rows.push(row);
  }

  return [...groups.values()].sort((a, b) => a.priority - b.priority || b.rows.length - a.rows.length);
}

const STATE_ORDER = { live: 0, next: 1, final: 2 } as const;

function liveCardToFixtureRow(card: HomeLiveCard): HomeFixtureRow {
  const s0 = card.sides[0];
  const s1 = card.sides[1];
  return {
    key: `live-polled-${card.key}`,
    state: "live",
    circuit: card.circuit,
    circuitLabel: card.circuit,
    round: card.roundLabel,
    clock: "LIVE",
    href: card.pstCode ? `/matches/${encodeURIComponent(card.pstCode)}?live=1` : "/live",
    pstCode: card.pstCode,
    home: formatPlayerName(s0?.name ?? "Player 1"),
    away: formatPlayerName(s1?.name ?? "Player 2"),
    homeMemCode: s0?.memCode ?? null,
    awayMemCode: s1?.memCode ?? null,
    homeNation: normalizeNationCode(s0?.nation),
    awayNation: normalizeNationCode(s1?.nation),
    homeScore: s0?.setsWon ?? s0?.points ?? null,
    awayScore: s1?.setsWon ?? s1?.points ?? null,
    homeLivePoints: s0?.points ?? null,
    awayLivePoints: s1?.points ?? null,
    liveSetNo: card.latestSetNo > 0 ? card.latestSetNo : null,
    homeWon: false,
    awayWon: false,
  };
}

function canUsePair(row: HomeFixtureRow, card: HomeLiveCard): boolean {
  if (row.state === "final" || row.circuit !== card.circuit || (row.pstCode && card.pstCode)) return false;
  const round = card.roundLabel?.trim();
  if (round && !/^(Set \d+|In Play|Team League|Tour)$/i.test(round) &&
      row.round && row.round !== "Tour" &&
      formatRoundLabel(row.round).toLowerCase() !== formatRoundLabel(round).toLowerCase()) return false;

  const [a, b] = card.sides;
  if (!a || !b) return false;
  const compatible = (name: string, code: string | null, side: typeof a) =>
    !!name.trim() && name.trim().toLowerCase() === side.name.trim().toLowerCase() &&
    (!code || !side.memCode || code === side.memCode);
  return (compatible(row.home, row.homeMemCode, a) && compatible(row.away, row.awayMemCode, b)) ||
    (compatible(row.home, row.homeMemCode, b) && compatible(row.away, row.awayMemCode, a));
}

function matchFixtures(rows: HomeFixtureRow[], cards: HomeLiveCard[]) {
  const byCode = new Map(cards.filter(c => c.pstCode).map(c => [c.pstCode, c]));
  const matches = new Map<HomeFixtureRow, HomeLiveCard>();
  for (const row of rows) {
    const card = byCode.get(row.pstCode);
    if (card) matches.set(row, card);
  }

  // Reserve exact matches first. A fallback must be unique in both directions.
  const reserved = new Set(matches.values());
  const candidates = new Map<HomeFixtureRow, HomeLiveCard[]>();
  const counts = new Map<HomeLiveCard, number>();
  for (const row of rows) {
    if (matches.has(row)) continue;
    const options = cards.filter(card => !reserved.has(card) && canUsePair(row, card));
    candidates.set(row, options);
    for (const card of options) counts.set(card, (counts.get(card) ?? 0) + 1);
  }
  for (const [row, options] of candidates) {
    if (options.length === 1 && counts.get(options[0]) === 1) matches.set(row, options[0]);
  }
  return matches;
}

export function reconcileFixtures(fixtures: HomeFixtureRow[], liveCards: HomeLiveCard[], feedReachable: boolean) {
  const matches = matchFixtures(fixtures, liveCards);
  const matched = new Set(matches.values());
  const extraLive = liveCards.filter(card => !matched.has(card)).map(liveCardToFixtureRow);
  const heroKeys = new Set(extraLive.map(row => row.key));
  const updated = fixtures.map((row) => {
    const card = matches.get(row);
    if (card) {
      heroKeys.add(row.key);
      const swapped =
        Boolean(
          (card.sides[0]?.memCode &&
            row.awayMemCode &&
            card.sides[0].memCode === row.awayMemCode) ||
            (card.sides[1]?.memCode &&
              row.homeMemCode &&
              card.sides[1].memCode === row.homeMemCode) ||
            (card.sides[0]?.name.trim().toLowerCase() === row.away.trim().toLowerCase() &&
              card.sides[1]?.name.trim().toLowerCase() === row.home.trim().toLowerCase()),
        );
      const hSide = swapped ? card.sides[1] : card.sides[0];
      const aSide = swapped ? card.sides[0] : card.sides[1];
      return {
        ...row,
        pstCode: card.pstCode || row.pstCode,
        state: "live" as const,
        homeScore: hSide?.setsWon ?? row.homeScore,
        awayScore: aSide?.setsWon ?? row.awayScore,
        homeLivePoints: hSide?.points ?? null,
        awayLivePoints: aSide?.points ?? null,
        liveSetNo: card.latestSetNo > 0 ? card.latestSetNo : null,
        href: card.pstCode ? `/matches/${encodeURIComponent(card.pstCode)}?live=1` : row.href,
      };
    }
    if (row.state === "live" && feedReachable) {
      const hasScores = row.homeScore !== null || row.awayScore !== null;
      return {
        ...row,
        state: hasScores ? ("final" as const) : ("next" as const),
        href: row.href.replace(/\?live=1$/, ""),
      };
    }
    return row;
  });
  const rows = [...extraLive, ...updated].sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
  return { rows, heroKeys };
}
