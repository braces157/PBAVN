import type { UmbLiveFeed, UmbLiveTable } from "@/lib/umb/types";
import { isLiveTableActive } from "./umb-format.ts";

export function liveSignature(tables: UmbLiveTable[]) {
  return tables.filter(isLiveTableActive)
    .map(t => [t.tableNo, t.matchNo ?? 0].join(":"))
    .sort().join(",");
}

export function initialFeedState(feed: UmbLiveFeed, generation = 0) {
  return { feed, generation, emptyPolls: 0, syncSchedule: false };
}

type FeedAction =
  | { generation: number; reset: UmbLiveFeed }
  | { generation: number; payload: Partial<UmbLiveFeed>; full: boolean };

export function reconcileFeed(state: ReturnType<typeof initialFeedState>, action: FeedAction) {
  const { generation } = action;
  if (generation <= state.generation) return state;
  if ("reset" in action) return initialFeedState(action.reset, generation);
  const { payload, full } = action;
  const previous = state.feed;
  if (payload.reachable === false) {
    return initialFeedState({ ...previous, reachable: false }, generation);
  }

  const activeTournament = payload.activeTournament === undefined
    ? previous.activeTournament : payload.activeTournament;
  const changed = activeTournament?.gameNo !== previous.activeTournament?.gameNo;
  const before = liveSignature(previous.tables);
  let tables = payload.tables ?? (changed ? [] : previous.tables);
  const emptyPolls = !full && !changed && before && payload.tables && !liveSignature(tables)
    ? state.emptyPolls + 1 : 0;
  if (emptyPolls === 1) tables = previous.tables;

  // A light poll omits the draw. An explicit [] supersedes the old data.
  const feed: UmbLiveFeed = {
    reachable: payload.reachable ?? previous.reachable,
    fetchedAt: payload.fetchedAt ?? previous.fetchedAt,
    activeTournament,
    tables,
    streams: payload.streams ?? (changed ? [] : previous.streams),
    todayMatches: payload.todayMatches ?? (changed ? [] : previous.todayMatches),
    scheduleMatches: payload.scheduleMatches ?? (changed ? [] : previous.scheduleMatches),
  };
  const syncSchedule = !full && (changed || before !== liveSignature(tables));
  return { feed, generation, emptyPolls, syncSchedule };
}
