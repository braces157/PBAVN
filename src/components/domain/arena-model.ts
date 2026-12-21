import { formatPlayerName } from "../../lib/format.ts";
import type { UpcomingLite } from "@/app/api/upcoming/route";
import type { LiveMatch } from "@/lib/pba/live";
import { leagueShort } from "../../lib/normalize/leagues.ts";

export interface LiveArenaUpcomingItem {
  key: string;
  clock: string;
  round: string;
  circuit: string;
  eventTitle: string;
  home: string;
  away: string;
  href: string;
}

type DetailTicks = { freshTick: number; retryTick: number };

export function needsFreshDetail(previous: DetailTicks, next: DetailTicks) {
  return previous.freshTick !== next.freshTick || previous.retryTick !== next.retryTick;
}

type SeenMatch = Pick<LiveMatch, "pstCode" | "sides" | "competition">;

function samePair(item: LiveArenaUpcomingItem, live: SeenMatch) {
  const pair = (a: string, b: string) => [a.trim().toLowerCase(), b.trim().toLowerCase()].sort().join("::");
  const [a, b] = live.sides;
  return a?.name && b?.name && pair(a.name, b.name) === pair(item.home, item.away);
}

export function stillUpcoming(items: LiveArenaUpcomingItem[], seen: SeenMatch[]) {
  return items.filter(item => {
    if (/[?&]live=1(?:&|$)/.test(item.href)) return false;
    const code = /^\/matches\/([^/?#]+)/.exec(item.href)?.[1];
    return !seen.some(live => {
      if (code && live.pstCode) return code === encodeURIComponent(live.pstCode);
      if (Boolean(live.competition) !== (item.circuit === "TLG")) return false;
      return samePair(item, live);
    });
  });
}

export function upcomingQueue(matches: UpcomingLite[], today: string, seen: SeenMatch[]) {
  const items = matches
    .filter(m => m.day === "today" && m.iso === today && m.sides.length >= 2)
    .map((m, index) => ({
      key: `${m.href}:${index}`,
      clock: m.clock,
      round: m.round || "Scheduled",
      circuit: m.circuit ? leagueShort(m.circuit) : "PBA",
      eventTitle: m.eventTitle || "PBA Tour",
      home: m.sides[0].name,
      away: m.sides[1].name,
      href: m.href,
    }));
  return stillUpcoming(items, seen).slice(0, 12);
}

export function displaySideName(name: string | null | undefined, isTeam: boolean, fallback: string): string {
  const raw = (name ?? "").trim();
  if (!raw) return fallback;
  return isTeam ? raw : formatPlayerName(raw);
}

export function formatBoutPlayers(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .split(",")
    .map((part) => formatPlayerName(part.trim()))
    .filter(Boolean)
    .join(", ");
}

export const WHITE_BALL_DOT = "inline-block size-2.5 shrink-0 rounded-full border border-zinc-600/80 bg-white shadow-xs dark:border-white/40";
export const RED_BALL_DOT = "inline-block size-2.5 shrink-0 rounded-full bg-red-600 ring-1 ring-red-500/30 dark:bg-red-500";
