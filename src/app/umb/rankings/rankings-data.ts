import { packUmbPhotoUrl, umbFlagCode } from "@/components/domain/umb/umb-format";
import type { UmbRankingTuple, UmbRankingsSummary } from "@/components/domain/umb/umb-rankings-view";
import { matchPbaPlayerCode } from "@/lib/umb/player-bridge";
import type { UmbRankingRow } from "@/lib/umb/types";

/** The rankings table's wire format, shared by the page and `/api/umb/rankings`. */
export function compactRankings(rows: UmbRankingRow[]): UmbRankingTuple[] {
  return rows.map((row) => {
    const playerNo = row.playerNo ?? null;
    const photo = packUmbPhotoUrl(row.photoUrl);
    const pba = matchPbaPlayerCode({ nameEn: row.name });
    if (pba !== null) return [row.pos, row.name, row.federation, row.points, playerNo, photo, pba];
    if (photo !== null) return [row.pos, row.name, row.federation, row.points, playerNo, photo];
    if (playerNo !== null) return [row.pos, row.name, row.federation, row.points, playerNo];
    return [row.pos, row.name, row.federation, row.points];
  });
}

/** Counts for the filter controls, which must cover every row, not just the ones sent. */
export function summarizeRankings(rows: UmbRankingTuple[]): UmbRankingsSummary {
  const counts = new Map<string, number>();
  let crossover = 0;
  for (const row of rows) {
    const code = umbFlagCode(row[2]) || row[2].toUpperCase();
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
    if (row[6]) crossover++;
  }
  const federations = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return { total: rows.length, crossover, federations };
}
