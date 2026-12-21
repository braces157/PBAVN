import type { CalendarEvent } from "./calendar";
import type { DayMatch } from "./matches-on-day";
import { sportsRows } from "./sports-store";

export const HISTORICAL_DAY_TTL = 86_400;

export interface EventMatches {
  matches: DayMatch[];
  failed: boolean;
}

const PARSED_CACHE_LIMIT = 300;
const parsedCache = new Map<string, { value: unknown; expires: number }>();

export function readParsedCache<T>(key: string): T | undefined {
  const hit = parsedCache.get(key);
  if (!hit) return undefined;
  if (hit.expires <= Date.now()) {
    parsedCache.delete(key);
    return undefined;
  }
  parsedCache.delete(key);
  parsedCache.set(key, hit);
  return hit.value as T;
}

export function writeParsedCache(key: string, value: unknown, ttlSeconds: number): void {
  if (ttlSeconds <= 0) return;
  while (parsedCache.size >= PARSED_CACHE_LIMIT) {
    const oldest = parsedCache.keys().next().value;
    if (oldest === undefined) break;
    parsedCache.delete(oldest);
  }
  parsedCache.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
}

class PartialBoard extends Error {
  constructor(readonly result: EventMatches) {
    super("Incomplete match board");
  }
}

export async function cachedDayEvent(
  event: CalendarEvent,
  day: string,
  load: (fresh: boolean) => Promise<EventMatches>,
): Promise<EventMatches> {
  // Cache the completed day, never the full bracket for a still-running tournament.
  try {
    const rows = await sportsRows("matches", { day, event: event.id }, HISTORICAL_DAY_TTL, async fresh => {
      const result = await load(fresh);
      if (result.failed) throw new PartialBoard(result);
      return result.matches.map(({ event: _event, ...row }) => row);
    });
    return { matches: rows.map(row => ({ ...row, event })), failed: false };
  } catch (error) {
    if (error instanceof PartialBoard) return error.result;
    throw error;
  }
}
