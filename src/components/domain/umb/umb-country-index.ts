import type { UmbMatch } from "@/lib/umb/types";
import { isPlayerTbd, umbFlagCode } from "./umb-format.ts";

export const PINNED_COUNTRIES = ["VN", "KR"] as const;

export function hasCountry(match: UmbMatch, country: string): boolean {
  return match.players.some((p) => !isPlayerTbd(p) && umbFlagCode(p.nationality) === country);
}

export function countryIndex(matches: UmbMatch[], limit: number) {
  const counts = new Map<string, number>();
  for (const m of matches) {
    const seen = new Set<string>();
    for (const p of m.players) {
      if (isPlayerTbd(p)) continue;
      const iso2 = umbFlagCode(p.nationality);
      if (!iso2 || seen.has(iso2)) continue;
      seen.add(iso2);
      counts.set(iso2, (counts.get(iso2) ?? 0) + 1);
    }
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const secondaryCountries = sorted
    .filter(([code]) => !PINNED_COUNTRIES.some(pinned => pinned === code))
    .slice(0, limit);
  return { matchCounts: counts, sorted, secondaryCountries };
}
