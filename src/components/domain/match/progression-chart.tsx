"use client";

import { useMemo } from "react";
import { progressionModel, type ProgressionSeries } from "./progression-model";
import { useInningInspection } from "./use-inning-inspection";
import { ProgressionReadout } from "./progression-readout";
import { ProgressionPlot } from "./progression-plot";
import { ProgressionLegend } from "./progression-legend";

export type { ProgressionSeries } from "./progression-model";

export function ProgressionChart({
  series,
  target,
  innings,
}: {
  series: ProgressionSeries[];
  target: number | null;
  innings: number;
}) {
  const model = useMemo(() => progressionModel(series, target, innings), [series, target, innings]);
  const inspection = useInningInspection(series, model?.totalInnings ?? 0, target);
  if (!model) return null;

  return (
    <figure className="mt-1 rounded-lg border border-border bg-secondary/35 p-3">
      <ProgressionReadout model={model} inspection={inspection} />
      <ProgressionPlot model={model} inspection={inspection} />
      <ProgressionLegend model={model} />
    </figure>
  );
}
