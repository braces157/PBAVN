"use client";

import {
  ProgressionChart,
  type ProgressionSeries,
} from "@/components/domain/match/progression-chart";

/**
 * Thin client boundary around the shared `<ProgressionChart>` component so
 * `progression-chart.tsx` remains imported exclusively from client modules
 * (avoiding Next.js 15 RSC manifest collisions with sibling client trees).
 */
export function UmbProgressionChart({
  series,
  target,
  innings,
}: {
  series: ProgressionSeries[];
  target: number | null;
  innings: number;
}) {
  return <ProgressionChart series={series} target={target} innings={innings} />;
}
