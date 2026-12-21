import type { UmbLiveTable, UmbMatch, UmbMatchPlayer, UmbTournament } from "@/lib/umb/types";
import {
  compareUmbMatchesChrono,
  federationLabel,
  formatInstantInTimeZone,
  formatUmbPlayerName,
  isMatchFinished,
  isMatchLive,
  isPlayerTbd,
  matchesSearchTokens,
  parseUmbKickoffDate,
  shiftCalendarDay,
  umbFlagCode,
  umbPlayerLookupKey,
} from "./umb-format.ts";

export function scheduleDays(nowMs: number | null, timeZone?: string) {
  if (nowMs === null) return { today: "", tomorrow: "", yesterday: "" };
  const today = formatInstantInTimeZone(new Date(nowMs), timeZone).isoDay;
  return {
    today,
    tomorrow: shiftCalendarDay(today, 1),
    yesterday: shiftCalendarDay(today, -1),
  };
}

export function matchDaysByNumber(matches: UmbMatch[], timeZone?: string) {
  const days = new Map<number, string>();
  for (const match of matches) {
    const kickoff = parseUmbKickoffDate(match.kickoffIso, match.datetime);
    days.set(match.matchNo, kickoff ? formatInstantInTimeZone(kickoff, timeZone).isoDay : "tba");
  }
  return days;
}

type Draw = {
  selectedTournament: UmbTournament | null;
  matches: UmbMatch[];
};

export function drawForGame<T extends Draw>(gameNo: number | null, draw: T | null) {
  if (!draw || draw.selectedTournament?.gameNo !== gameNo) return null;
  if (draw.matches.some(m => m.gameNo > 0 && m.gameNo !== gameNo)) return null;
  return draw;
}

export interface PlayerScheduleGroup {
  key: string;
  player: UmbMatchPlayer;
  iso2: string;
  pbaCode: string | null;
  hasLive: boolean;
  nextKickoffMs: number;
  matches: Array<{
    match: UmbMatch;
    self: UmbMatchPlayer;
    opponent: UmbMatchPlayer | null;
  }>;
}

export function groupPlayers(
  visibleMatches: UmbMatch[], activeTableByMatchNo: Map<number, UmbLiveTable>,
  country: string, query: string, pbaCodeByPlayerKey: Record<string, string>,
): PlayerScheduleGroup[] {
  const map = new Map<string, PlayerScheduleGroup>();
  const q = query.trim().toLowerCase();

  for (const m of visibleMatches) {
    const kickoffDate = parseUmbKickoffDate(m.kickoffIso, m.datetime);
    const kickoffMs = kickoffDate ? kickoffDate.getTime() : Number.MAX_SAFE_INTEGER;
    const isLiveNow = isMatchLive(m) || activeTableByMatchNo.has(m.matchNo);
    const isFinished = isMatchFinished(m);

    for (let i = 0; i < m.players.length; i += 1) {
      const self = m.players[i];
      if (isPlayerTbd(self)) continue;
      const iso2 = umbFlagCode(self.nationality);

      if (country !== "ALL" && iso2 !== country) continue;

      if (country === "ALL" && q) {
        const selfHay = `${self.nameEn} ${self.nameKo} ${self.nick} ${self.nationality} ${iso2} ${federationLabel(iso2)}`;
        if (!matchesSearchTokens(selfHay, q)) continue;
      }

      const key = umbPlayerLookupKey(self);
      const opponent = m.players[i === 0 ? 1 : 0] ?? null;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          player: self,
          iso2,
          pbaCode: pbaCodeByPlayerKey[key] ?? null,
          hasLive: false,
          nextKickoffMs: Number.MAX_SAFE_INTEGER,
          matches: [],
        };
        map.set(key, group);
      }
      if (isLiveNow) group.hasLive = true;
      if (!isFinished && kickoffMs < group.nextKickoffMs) {
        group.nextKickoffMs = kickoffMs;
      }
      group.matches.push({ match: m, self, opponent });
    }
  }

  for (const g of map.values()) {
    g.matches.sort((a, b) => compareUmbMatchesChrono(a.match, b.match));
  }

  return [...map.values()].sort((a, b) => {
    if (a.hasLive !== b.hasLive) return a.hasLive ? -1 : 1;
    if (a.nextKickoffMs !== b.nextKickoffMs) return a.nextKickoffMs - b.nextKickoffMs;
    return formatUmbPlayerName(a.player).localeCompare(formatUmbPlayerName(b.player));
  });
}

export function summarizeSchedule(
  countryAndSearchMatches: UmbMatch[],
  activeTableByMatchNo: Map<number, UmbLiveTable>,
  country: string,
) {
  let live = 0;
  let upcoming = 0;
  let finished = 0;
  let nextKickoff: Date | null = null;
  const players = new Set<string>();

  for (const m of countryAndSearchMatches) {
    const mLive = isMatchLive(m) || activeTableByMatchNo.has(m.matchNo);
    const mFin = isMatchFinished(m);
    if (mLive) live += 1;
    else if (mFin) finished += 1;
    else {
      upcoming += 1;
      const dt = parseUmbKickoffDate(m.kickoffIso, m.datetime);
      if (dt && (!nextKickoff || dt.getTime() < nextKickoff.getTime())) {
        nextKickoff = dt;
      }
    }
    for (const p of m.players) {
      if (isPlayerTbd(p)) continue;
      if (country !== "ALL" && umbFlagCode(p.nationality) !== country) continue;
      players.add(umbPlayerLookupKey(p));
    }
  }

  return {
    live,
    upcoming,
    finished,
    total: countryAndSearchMatches.length,
    playerCount: players.size,
    nextKickoff,
  };
}
