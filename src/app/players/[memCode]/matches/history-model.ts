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

function furthestStageLabel(tour: TourMatch[], memCode: string) {
  const final = tour.find((match) => /^final$/i.test(match.round.trim()));
  if (final) {
    const isChampion = Boolean(final.sides.find((side) => side.memCode === memCode)?.won);
    return { label: isChampion ? "Champion" : "Runner-up", isChampion };
  }
  if (tour.some((match) => /semi/i.test(match.round))) return { label: "Semi-final", isChampion: false };
  if (tour.some((match) => /quarter/i.test(match.round))) return { label: "Quarter-final", isChampion: false };
  const label = tour[0]?.round.trim();
  return label ? { label, isChampion: false } : null;
}

export function groupHistory(allMatches: TourMatch[], memCode: string, resultFilter: ResultFilter) {
  // Preserve feed order and determine the finish before hiding any matches.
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
