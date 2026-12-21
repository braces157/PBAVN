import { cache } from "react";
import { byStart, eventStatus, normalizeEvent, type Event } from "../normalize";
import { getSeasons, getTournaments } from "./api";
import type { RawSeason } from "./types";

export const getSeasonList = cache(async (): Promise<RawSeason[]> => {
  const seasons = await getSeasons();
  return seasons.length > 0 ? seasons : [{ SeasonCode: "2026", SeasonTitle: "2026-2027" }];
});

/** Newest season first in the upstream feed, so `[0]` is the live one. */
export const getCurrentSeason = cache(async (): Promise<RawSeason> => {
  const seasons = await getSeasonList();
  return seasons[0];
});

export const getSeasonEvents = cache(async (season: string): Promise<Event[]> => {
  const tournaments = await getTournaments({ season });
  const events = tournaments.map(normalizeEvent).filter((e) => e.title !== "—");
  return events.sort(byStart);
});

export interface EventSnapshot {
  live: Event[];
  upcoming: Event[];
  completed: Event[];
  current: Event | null;
  next: Event | null;
}

export function snapshotEvents(events: Event[], now = new Date()): EventSnapshot {
  const live: Event[] = [];
  const upcoming: Event[] = [];
  const completed: Event[] = [];

  for (const event of events) {
    const status = eventStatus(event.start, event.end, now);
    if (status === "live") live.push(event);
    else if (status === "upcoming") upcoming.push(event);
    else completed.push(event);
  }

  upcoming.sort(byStart);
  completed.sort((a, b) => (b.start?.getTime() ?? 0) - (a.start?.getTime() ?? 0));

  return {
    live,
    upcoming,
    completed,
    current: live[0] ?? upcoming[0] ?? completed[0] ?? null,
    next: upcoming[0] ?? null,
  };
}

export const getSeasonSnapshot = cache(async (season: string): Promise<EventSnapshot> => {
  return snapshotEvents(await getSeasonEvents(season));
});

export function seasonLabel(season: RawSeason | null | undefined): string {
  if (!season) return "—";
  return season.SeasonTitle || season.SeasonCode;
}
