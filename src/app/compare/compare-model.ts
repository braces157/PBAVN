import { grouped, shortName, wonCompact } from "@/lib/format";
import type { CompareData } from "./compare-loader";

export function compareModel(data: CompareData) {
  const { q1, q2, seasons, seasonCode, isAllSeasons, playerA, playerB, h2h } = data;
  const seasonTitle = isAllSeasons
    ? "all seasons"
    : seasons.find((s) => s.SeasonCode === seasonCode)?.SeasonTitle ?? seasonCode;
  const statsSeasonTitle = seasons.find((s) => s.SeasonCode === seasonCode)?.SeasonTitle ?? seasonCode;
  const missedSearch = Boolean((q1 && !playerA) || (q2 && !playerB));

  const h2hWinsA = Number(h2h?.player1_wins) || 0;
  const h2hWinsB = Number(h2h?.player2_wins) || 0;
  const h2hMatchesPlayed =
    h2hWinsA + h2hWinsB > 0 ? h2hWinsA + h2hWinsB : Number(h2h?.total_matches) || 0;
  const h2hSetsPlayed =
    (Number(h2h?.player1_set_wins) || 0) + (Number(h2h?.player2_set_wins) || 0);

  const [shortA, shortB] =
    playerA && playerB
      ? (() => {
          const a = shortName(playerA.name);
          const b = shortName(playerB.name);
          return a.toLowerCase() !== b.toLowerCase() ? [a, b] : [playerA.name, playerB.name];
        })()
      : [playerA?.name ?? "—", playerB?.name ?? "—"];

  return {
    ...data,
    seasonTitle, statsSeasonTitle, missedSearch, shortA, shortB,
    h2hWinsA, h2hWinsB, h2hMatchesPlayed, h2hSetsPlayed,
  };
}

export type CompareModel = ReturnType<typeof compareModel>;

export function formatH2H(unit: "avg" | "int" | "pct" | "won", value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (unit === "avg") return n.toFixed(3);
  if (unit === "pct") return `${n.toFixed(1)}%`;
  if (unit === "won") return wonCompact(n);
  return grouped(n);
}
