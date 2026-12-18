import { asset, isRealAsset } from "@/lib/pba/http";
import { photoUrl } from "@/lib/photo";
import { cleanPlayerName, pick } from "@/lib/format";
import type { RawRankingRow } from "@/lib/pba/types";
import { RankingGrid, type Standing, type RankingCutline } from "./ranking-grid";

export type { RankingCutline };

/** Table rows show a 28px avatar, so 96px covers a 3x display without shipping the 640px original. */
function rankingPhoto(row: RawRankingRow): string | null {
  return photoUrl(row.ImgURL, 96) ?? (isRealAsset(row.ImgURL) ? asset(row.ImgURL) : null);
}

export function RankingTable({
  rows, ...props
}: Omit<React.ComponentProps<typeof RankingGrid>, "rows"> & { rows: RawRankingRow[] }) {
  // Send each fact once. The client builds the search text, links and sort keys.
  const standings: Standing[] = rows.map(row => [
    row.MemCode,
    row.Rank,
    cleanPlayerName(pick(row.PlayerNameEN, row.PlayerNameKO)),
    row.PlayerNameKO,
    row.NationCode,
    rankingPhoto(row),
    row.Prize,
    row.RankingPoint,
  ]);
  return <RankingGrid rows={standings} {...props} />;
}
