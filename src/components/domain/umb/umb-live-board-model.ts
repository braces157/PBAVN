import type { UmbLiveFeed, UmbLiveTable } from "@/lib/umb/types";
import { alignPlayers } from "./umb-match-identity.ts";
import { isLiveTableActive, isMatchLive, isMatchFinished } from "./umb-format.ts";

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
  const incomingAt = payload.fetchedAt ? Date.parse(payload.fetchedAt) : Number.NaN;
  const previousAt = previous.fetchedAt ? Date.parse(previous.fetchedAt) : Number.NaN;
  if (Number.isFinite(incomingAt) && Number.isFinite(previousAt) && incomingAt < previousAt) {
    return { ...state, generation, syncSchedule: false };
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

export function liveDraw(feed: UmbLiveFeed) {
  return feed.scheduleMatches.length ? feed.scheduleMatches : feed.todayMatches;
}

export function overlayLiveDraw(
  rawSchedulePool: UmbLiveFeed["scheduleMatches"],
  activeTables: UmbLiveTable[],
) {
  const activeTableByMatchNo = new Map<number, UmbLiveTable>();
  const activeTableByTableNo = new Map<number, UmbLiveTable>();
  for (const t of activeTables) {
    if (t.matchNo && t.matchNo > 0) activeTableByMatchNo.set(t.matchNo, t);
    if (t.tableNo > 0) activeTableByTableNo.set(t.tableNo, t);
  }
  const schedulePool = activeTables.length === 0 ? rawSchedulePool : rawSchedulePool.map((m) => {
    const liveTable = activeTableByMatchNo.get(m.matchNo);
    if (liveTable) {
      const aligned = alignPlayers(m.players, liveTable.players);
      return {
        ...m,
        status: isMatchFinished(m) ? m.status : "PLAYING",
        liveId: liveTable.liveId || m.liveId,
        broadNo: liveTable.broadNo && liveTable.broadNo > 0 ? liveTable.broadNo : m.broadNo,
        players: m.players.map((p, idx) => {
          const tp = aligned[idx];
          if (!tp) return p;
          return {
            ...p,
            score: tp.score,
            innings: liveTable.innings > 0 ? liveTable.innings : p.innings,
            average: tp.average ?? p.average,
            highRun1: Math.max(tp.highRun, p.highRun1),
          };
        }),
      };
    }
    // If a different active match is currently occupying this table, don't let stale schedule data show an older match as Live.
    if (isMatchLive(m) && m.tableNo > 0) {
      const currentOnTable = activeTableByTableNo.get(m.tableNo);
      if (currentOnTable?.matchNo && currentOnTable.matchNo !== m.matchNo) {
        return { ...m, status: "FINISHED" };
      }
    }
    return m;
  });
  return { schedulePool, activeTableByMatchNo };
}
