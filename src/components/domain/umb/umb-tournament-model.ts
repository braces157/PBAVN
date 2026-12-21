import type { UmbMatch } from "@/lib/umb/types";
import {
  compareUmbMatchesChrono,
  describeUmbStage,
  isPlayerTbd,
  matchSearchHaystack,
  matchesSearchTokens,
  umbFlagCode,
} from "./umb-format.ts";

export interface StageBucket {
  key: string;
  label: string;
  order: number;
  matches: UmbMatch[];
}

export const PINNED_COUNTRIES = ["VN", "KR"] as const;
const INITIAL_MATCH_LIMIT = 48;

export interface TournamentFilters {
  selectedStage: string;
  country: string;
  query: string;
  vodOnly: boolean;
}

export function buildStages(matches: UmbMatch[]) {
  const map = new Map<string, StageBucket>();
  for (const m of matches) {
    const info = describeUmbStage(m.stageType, m.stageName);
    let bucket = map.get(info.key);
    if (!bucket) {
      bucket = { key: info.key, label: info.label, order: info.order, matches: [] };
      map.set(info.key, bucket);
    }
    bucket.matches.push(m);
  }
  for (const bucket of map.values()) {
    bucket.matches.sort(compareUmbMatchesChrono);
  }
  return [...map.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

export function groupStageMatches(stage: StageBucket) {
  const distinctGroups = new Set(
    stage.matches.map((m) => (m.groupName ?? "").trim()).filter(Boolean),
  );
  const shouldGroup = distinctGroups.size > 1 && stage.order >= 5;
  if (!shouldGroup) {
    return [{ label: null as string | null, matches: stage.matches }];
  }
  const map = new Map<string, UmbMatch[]>();
  for (const m of stage.matches) {
    const key = (m.groupName ?? "").trim() || "Other";
    const list = map.get(key) ?? [];
    list.push(m);
    map.set(key, list);
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "en", { numeric: true }))
    .map(([name, list]) => ({
      label: `Group ${name}`,
      matches: list,
    }));
}

function hasVod(match: UmbMatch) {
  return match.replayNo > 0 || match.highlightNo > 0;
}

export function tournamentOptions(matches: UmbMatch[]) {
  const countryCounts = new Map<string, number>();
  for (const m of matches) {
    const seen = new Set<string>();
    for (const p of m.players) {
      if (isPlayerTbd(p)) continue;
      const iso2 = umbFlagCode(p.nationality);
      if (!iso2 || seen.has(iso2)) continue;
      seen.add(iso2);
      countryCounts.set(iso2, (countryCounts.get(iso2) ?? 0) + 1);
    }
  }
  const secondaryCountries = [...countryCounts]
    .filter(([code]) => !PINNED_COUNTRIES.some((pinned) => pinned === code))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8);
  const vodCount = matches.filter(hasVod).length;
  return { countryCounts, secondaryCountries, vodCount };
}

export function tournamentResults(
  stages: StageBucket[],
  { selectedStage, country, query, vodOnly }: TournamentFilters,
  showAllStages = false,
) {
  const q = query.trim();
  const visibleStages = stages
    .filter((stage) => selectedStage === "ALL" || stage.key === selectedStage)
    .map((stage) => {
      const filtered = stage.matches.filter((m) => {
        if (vodOnly && !hasVod(m)) return false;
        if (country !== "ALL") {
          const hasCountry = m.players.some(
            (p) => !isPlayerTbd(p) && umbFlagCode(p.nationality) === country,
          );
          if (!hasCountry) return false;
        }
        if (q && !matchesSearchTokens(matchSearchHaystack(m), q)) return false;
        return true;
      });
      return { ...stage, matches: filtered };
    })
    .filter((stage) => stage.matches.length > 0);
  const totalShown = visibleStages.reduce((sum, stage) => sum + stage.matches.length, 0);

  // Limit the initial HTML only for an unfiltered tournament.
  const unfiltered = selectedStage === "ALL" && country === "ALL" && !q && !vodOnly;
  if (!unfiltered || showAllStages || totalShown <= INITIAL_MATCH_LIMIT) {
    return { renderedStages: visibleStages, totalShown, renderedCount: totalShown };
  }

  const renderedStages: StageBucket[] = [];
  let remaining = INITIAL_MATCH_LIMIT;
  for (const stage of visibleStages) {
    if (remaining === 0) break;
    const matches = stage.matches.slice(0, remaining);
    renderedStages.push({ ...stage, matches });
    remaining -= matches.length;
  }
  return { renderedStages, totalShown, renderedCount: INITIAL_MATCH_LIMIT };
}
