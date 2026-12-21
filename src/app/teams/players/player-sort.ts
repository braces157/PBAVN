import type { TeamPlayer } from "@/lib/normalize";

const SORT_ACCESSORS: Record<SortKey, (player: TeamPlayer) => number> = {
  average: (p) => p.average,
  winRate: (p) => p.winRate,
  highRun: (p) => p.highRun,
  points: (p) => p.pointsFor,
  matches: (p) => p.sets,
  bank: (p) => p.bankShotRate,
};

type SortKey = "average" | "winRate" | "highRun" | "points" | "matches" | "bank";

export function resolvePlayerSort(sort?: string) {
  const sortKey = sort && Object.hasOwn(SORT_ACCESSORS, sort) ? (sort as SortKey) : "average";
  return { sortKey, accessor: SORT_ACCESSORS[sortKey] };
}
