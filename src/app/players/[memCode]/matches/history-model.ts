import type { TourMatch } from "@/lib/pba/match-search";

export type ResultFilter = "all" | "win" | "loss" | "so";

export function parseResultFilter(raw: string | undefined): ResultFilter {
  if (raw === "win" || raw === "loss" || raw === "so") return raw;
  return "all";
}

export function isShootoutMatch(match: TourMatch, memCode: string): boolean {
  const own = match.sides.find((s) => s.memCode === memCode);
  const opp = match.sides.find((s) => s.memCode !== memCode);
  return (
    own?.sets !== null &&
    own?.sets !== undefined &&
    opp?.sets !== null &&
    opp?.sets !== undefined &&
    own.sets === opp.sets &&
    own.sets === 2
  );
}
function furthestStageLabel(groupMatches: TourMatch[], memCode: string): { label: string; isChampion: boolean } | null {
  const first = groupMatches[0];
  if (!first) return null;
  const own = first.sides.find((s) => s.memCode === memCode);
  const round = (first.round ?? "").trim();
  if (/^final$/i.test(round) && own?.won) {
    return { label: "Champion", isChampion: true };
  }
  if (/^final$/i.test(round)) return { label: "Runner-up", isChampion: false };
  if (/semi/i.test(round)) return { label: "Semi-final", isChampion: false };
  if (/quarter/i.test(round)) return { label: "Quarter-final", isChampion: false };
  return round ? { label: round, isChampion: false } : null;
}
export function groupHistory(allMatches: TourMatch[], memCode: string, resultFilter: ResultFilter) {
  // Matches arrive newest first. A hidden final still determines the finish.
  const tours = new Map<string, TourMatch[]>();
  for (const match of allMatches) {
    const tour = tours.get(match.tourCode);
    if (tour) tour.push(match);
    else tours.set(match.tourCode, [match]);
  }

  let visibleCount = 0;
  const groups = Array.from(tours, ([code, tour]) => {
    const stage = furthestStageLabel(tour, memCode);
    const matches = tour.filter((match) => {
      if (resultFilter === "all") return true;
      if (resultFilter === "so") return isShootoutMatch(match, memCode);
      const won = match.sides.find((side) => side.memCode === memCode)?.won;
      return resultFilter === "win" ? won : !won;
    });
    visibleCount += matches.length;
    return { code, title: tour[0].tourTitle, startDate: tour[0].tourStartDate ?? "", stage, matches };
  }).filter((group) => group.matches.length > 0);

  return { groups, visibleCount, allGroupsCount: tours.size };
}
