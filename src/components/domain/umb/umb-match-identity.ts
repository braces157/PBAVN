import type { UmbLiveStream, UmbLiveTable } from "@/lib/umb/types";

type Player = { playerNo?: number | null };

function samePlayer(a: Player, b: Player) {
  return (a.playerNo ?? 0) > 0 && a.playerNo === b.playerNo;
}

export function alignPlayers<T extends Player>(seeds: Player[], players: T[]): T[] {
  if (seeds.length < 2 || players.length < 2) return players;
  return samePlayer(seeds[0], players[1]) || samePlayer(seeds[1], players[0])
    ? [players[1], players[0]]
    : players;
}

export function findMatchTable(
  tables: UmbLiveTable[], matchNo: number, tableNo: number, seeds: Player[],
): UmbLiveTable | null {
  const exact = tables.find(t => matchNo > 0 && t.matchNo === matchNo);
  if (exact || tableNo <= 0) return exact ?? null;
  return tables.find(t =>
    (t.matchNo ?? 0) <= 0 && t.tableNo === tableNo &&
    t.players.some(player => seeds.some(seed => samePlayer(seed, player)))
  ) ?? null;
}

export function findMatchStream(
  candidates: UmbLiveStream[],
  matchNo: number,
  tableNo: number,
  liveId: string,
  broadNo: number,
): UmbLiveStream | null {
  const streams = candidates.filter(s => matchNo <= 0 || (s.matchNo ?? 0) <= 0 || s.matchNo === matchNo);
  if (streams.length === 0) return null;
  if (broadNo > 0) {
    const byBroad = streams.find((s) => s.broadNo === broadNo);
    if (byBroad) return byBroad;
  }
  const byMatch =
    streams.find((s) => matchNo > 0 && s.matchNo === matchNo && s.official) ??
    streams.find((s) => matchNo > 0 && s.matchNo === matchNo);
  if (byMatch) return byMatch;
  if (liveId) {
    const lower = liveId.toLowerCase();
    const byId =
      streams.find((s) => s.official && s.liveId.toLowerCase() === lower) ??
      streams.find((s) => s.liveId.toLowerCase() === lower);
    if (byId) return byId;
  }
  if (tableNo > 0) {
    return (
      streams.find((s) => s.official && s.tableNo === tableNo) ??
      streams.find((s) => s.official && s.liveId.toLowerCase() === `afbilliards${tableNo}`) ??
      null
    );
  }
  return null;
}
