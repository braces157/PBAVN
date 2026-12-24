import { inferDrawSize } from "@/lib/bracket-tree";
import { fullPlayerName } from "@/lib/pba/player-cards";
import type { BracketMatch } from "@/lib/pba/bracket";
import { getPlayerNameIndex, resolveKoreanName, resolvePlayerAliases, resolvePlayerCode } from "@/lib/pba/service";
import type { TeamFixture } from "@/lib/pba/team-matches";
import { calendarEvents, type CalendarEvent } from "@/lib/pba/calendar";
import { normalizeEvent } from "@/lib/normalize";
import type { RawTournamentDetail } from "@/lib/pba/types";
import {
  cleanDisplayText,
  cleanPlayerName,
  clockLabel,
  dayCount,
  dayKeys,
  grouped,
  hasHangul,
  isPlaceholder,
  kstDay,
  romanizeKoreanName,
  stampDay,
} from "@/lib/format";
import type { CompletedChampion, NextFixture } from "@/components/domain/now-next";
import type { EventData } from "./load-event";

export function detailCalendarEntry(detail: RawTournamentDetail, seq: string): CalendarEvent {
  const { raw: _raw, ...event } = normalizeEvent(detail);
  return { ...event, id: seq, top: detail.TOP_YN === 1 };
}

export function eventModel(data: EventData) {
  const { seq, entry, detail, isTeamLeague, matchCode, teamEvent, matches, feed } = data;
  const liveMatch =
    feed?.matches.find((match) =>
      isTeamLeague
        ? Boolean(match.competition)
        : !match.competition && (!match.circuit || match.circuit === entry.league),
    ) ?? null;

  const sisterLeague = entry.league === "PBA1" ? "LPBA1" : entry.league === "LPBA1" ? "PBA1" : null;
  const sisterEvent =
    sisterLeague && entry.start && entry.end
      ? calendarEvents().find(
          (candidate) =>
            candidate.league === sisterLeague &&
            candidate.season === entry.season &&
            candidate.start &&
            candidate.end &&
            candidate.start <= entry.end! &&
            candidate.end >= entry.start!,
        ) ?? null
      : null;

  const fixtures = teamEvent?.fixtures ?? [];
  const livePstCodes = Array.from(
    new Set([
      ...(feed?.matches ?? []).map((m) => m.pstCode).filter(Boolean),
      ...matches.filter((m) => m.live && m.pstCode).map((m) => m.pstCode),
    ]),
  );
  const days = dayCount(entry.start, entry.end);
  const keys = dayKeys(entry.start, entry.end);
  const today = kstDay();

  const next = nextUp({
    fixtures,
    matches,
    eventSeq: seq,
    seasonCode: teamEvent?.seasonCode,
    round: teamEvent ? String(teamEvent.round.라운드코드) : undefined,
  });
  const facts = buildFacts(detail);

  let completedChampion: CompletedChampion | null = null;
  if (entry.status === "completed") {
    if (isTeamLeague) {
      const leader = teamEvent?.standings[0];
      if (leader && teamEvent) {
        completedChampion = {
          name: leader.name,
          href: `/teams/${encodeURIComponent(leader.code)}?season=${encodeURIComponent(teamEvent.seasonCode)}&round=${encodeURIComponent(String(teamEvent.round.라운드코드))}`,
          meta: `${leader.wins}W–${leader.losses}L · ${leader.points} pts`,
          logo: leader.logo,
          eyebrow: `Round ${teamEvent.round.라운드} winner`,
        };
      }
    } else {
      const finalMatch = matches.find((m) => m.bracketSize === 2);
      const winner = finalMatch?.sides.find((s) => s.won) ?? null;
      if (winner) {
        const cleanWinner = cleanPlayerName(winner.name);
        const code = winner.memCode || resolvePlayerCode(winner.name) || resolvePlayerCode(cleanWinner);
        const runnerUp = finalMatch?.sides.find((s) => !s.won) ?? null;
        const scorePart =
          winner.sets !== null && runnerUp?.sets !== null && runnerUp?.sets !== undefined
            ? `${winner.sets}–${runnerUp.sets} in sets`
            : null;
        const avgPart = winner.average !== null ? `Final AVG ${winner.average.toFixed(3)}` : null;
        completedChampion = {
          name: fullPlayerName(code) ?? cleanWinner,
          href: code ? `/players/${encodeURIComponent(code)}` : null,
          meta: [scorePart, avgPart].filter(Boolean).join(" · ") || null,
          eyebrow: "Tournament champion",
        };
      }
    }
  }

  const drawSize = matches.length > 0 ? inferDrawSize(matches, entry.league, entry.entrants.players) : 0;
  const completedDrawLabel = isTeamLeague
    ? teamEvent
      ? `${teamEvent.standings.length} clubs · Round ${teamEvent.round.라운드}`
      : entry.entrants.teams
        ? `${entry.entrants.teams} clubs`
        : "Team League round"
    : [
        drawSize ? `${drawSize}-player knockout` : null,
        entry.entrants.players ? `${grouped(entry.entrants.players)} entrants` : null,
      ]
        .filter(Boolean)
        .join(" · ") || "Official tour stop";

  const standingsHref =
    isTeamLeague && (teamEvent?.standings.length ?? 0) > 0
      ? `/schedule/${seq}?tab=standings`
      : !isTeamLeague && matchCode
        ? `/schedule/${seq}?tab=standings`
        : null;

  const bracketPlayerAliases: Record<string, string[]> = {};
  if (!isTeamLeague && matches.length > 0) {
    for (const match of matches) {
      for (const side of match.sides) {
        if (!side.name) continue;
        const key = side.memCode || side.name.trim().toLowerCase();
        if (bracketPlayerAliases[key]) continue;
        const aliases = resolvePlayerAliases(side.memCode, side.name);
        if (aliases.length > 0) bracketPlayerAliases[key] = aliases;
      }
    }
  }

  return {
    liveMatch, sisterEvent, fixtures, livePstCodes, days, keys, today, next, facts,
    completedChampion, completedDrawLabel, standingsHref, bracketPlayerAliases,
  };
}

function buildFacts(detail: EventData["detail"]) {
  if (!detail) return [];
  const nameIndex = getPlayerNameIndex();
  const rawWinner = cleanDisplayText(detail.PREV_WINNER_NAME_EN || detail.PREV_WINNER_NAME);
  const winner =
    rawWinner && !isPlaceholder(rawWinner)
      ? hasHangul(rawWinner)
        ? resolveKoreanName(rawWinner, nameIndex) || romanizeKoreanName(rawWinner)
        : rawWinner
      : "";
  return [
    { label: "Table", value: cleanDisplayText(detail.TABLE_MODEL) },
    { label: "Ball", value: cleanDisplayText(detail.BALL_MODEL) },
    { label: "Cloth", value: cleanDisplayText(detail.CLOTH_MODEL) },
    { label: "Broadcast", value: cleanDisplayText(detail.BROADCAST_EN || detail.BROADCAST) },
    { label: "Champion prize", value: cleanDisplayText(detail.WINNING_PRIZE_EN || detail.WINNING_PRIZE) },
    { label: "Defending champion", value: winner },
  ].filter((row) => row.value && !isPlaceholder(row.value));
}

function nextUp({
  fixtures,
  matches,
  eventSeq,
  seasonCode,
  round,
}: {
  fixtures: TeamFixture[];
  matches: BracketMatch[];
  eventSeq: string;
  seasonCode?: string;
  round?: string;
}): NextFixture | null {
  const pending = fixtures
    .filter((fixture) => !fixture.played)
    .sort((a, b) => (a.playedAt ?? "9999").localeCompare(b.playedAt ?? "9999"));
  const fixture = pending[0];
  if (fixture) {
    const query = new URLSearchParams({
      ...(seasonCode ? { season: seasonCode } : {}),
      ...(round ? { round } : {}),
    }).toString();
    return {
      home: fixture.home.name,
      away: fixture.away.name,
      at: fixture.playedAt,
      label: distanceLabel(fixture.playedAt),
      href: fixture.gameNo
        ? `/teams/matches/${fixture.gameNo}${query ? `?${query}` : ""}`
        : null,
    };
  }

  const pendingDrawn = matches
    .filter(
      (match) =>
        !match.live &&
        !match.pstCode &&
        match.sides.every((side) => side.sets === null || side.sets === undefined),
    )
    .sort((a, b) => (a.scheduledAt ?? "9999").localeCompare(b.scheduledAt ?? "9999"));
  if (pendingDrawn.length === 0) return null;
  const nowKst = kstNowStamp();
  const drawn =
    pendingDrawn.find((match) => match.scheduledAt && match.scheduledAt >= nowKst) ?? pendingDrawn[0];
  const homeCode = drawn.sides[0]?.memCode;
  const awayCode = drawn.sides[1]?.memCode;
  const homeName = drawn.sides[0]?.name ?? "TBD";
  const awayName = drawn.sides[1]?.name ?? "TBD";
  const fixtureParams = new URLSearchParams({
    seq: eventSeq,
    round: drawn.round,
    home: homeName,
    away: awayName,
    ...(drawn.matchNo ? { match: drawn.matchNo } : {}),
    ...(drawn.scheduledAt ? { at: drawn.scheduledAt } : {}),
    ...(drawn.table ? { table: drawn.table } : {}),
    ...(homeCode ? { a: homeCode } : {}),
    ...(awayCode ? { b: awayCode } : {}),
  });
  return {
    home: homeName,
    away: awayName,
    at: drawn.scheduledAt,
    label: distanceLabel(drawn.scheduledAt),
    href: `/fixtures?${fixtureParams.toString()}`,
    compareHref:
      homeCode && awayCode
        ? `/compare?a=${encodeURIComponent(homeCode)}&b=${encodeURIComponent(awayCode)}`
        : null,
  };
}

function kstNowStamp(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .formatToParts(new Date())
    .reduce<Record<string, string>>((acc, part) => ((acc[part.type] = part.value), acc), {});
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

function distanceLabel(stamp: string | null): string {
  const clock = clockLabel(stamp);
  const day = stampDay(stamp);
  if (!day) return "Time to be confirmed";
  const today = kstDay();
  if (!today) return clock ?? "Scheduled";
  if (day === today) return clock ? `Today ${clock}` : "Today";
  const diff = Math.round(
    (new Date(`${day}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86_400_000,
  );
  if (diff === 1) return clock ? `Tomorrow ${clock}` : "Tomorrow";
  if (diff < 0) return clock ? `Played ${clock}` : "Played";
  const date = new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
  return clock ? `${date} ${clock}` : date;
}
