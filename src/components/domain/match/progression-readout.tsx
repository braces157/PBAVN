import { cn } from "@/components/ui/primitives";
import { SERIES_VISUALS } from "./progression-legend";
import { ShotChips } from "./shot-chips";
import type { InningInspection } from "./use-inning-inspection";
import type { ProgressionModel } from "./progression-model";

export function ProgressionReadout({ model, inspection }: {
  model: ProgressionModel;
  inspection: InningInspection;
}) {
  const { series, totalInnings, target } = model;
  const { inspected, inspectedDetails } = inspection;
  return (
    <>
      {/* Interactive readout header (fixed structure prevents layout shift on hover/tap/focus) */}
      <div
        className="mb-2 flex min-h-[26px] flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs"
        aria-live="polite"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="mono rounded bg-secondary px-1.5 py-0.5 text-[11px] font-semibold text-foreground">
            {inspected !== null ? `Inn ${inspected}` : `Final · ${totalInnings} inn`}
          </span>
          {series.map((line, index) => {
            const visual = SERIES_VISUALS[index] ?? SERIES_VISUALS[0];
            const detail = inspectedDetails?.[index] ?? null;
            const val = detail ? detail.val : (line.values.at(-1) ?? 0);
            const run = detail ? detail.run : null;
            const banks = detail ? detail.banks : 0;
            return (
              <span key={`${line.name}-${index}`} className="inline-flex items-center gap-1.5">
                <span className={cn("inline-block size-2 shrink-0 rounded-full", visual.ballDot)} aria-hidden="true" />
                <span className={cn("font-semibold", line.tone ?? visual.text)}>{line.name}</span>
                {run !== null ? (
                  <span className="mono inline-flex items-center gap-1 tabular-nums text-foreground">
                    <span className={run > 0 ? "font-semibold" : "text-muted-foreground"}>+{run}</span>
                    {banks > 0 && (
                      <span className="rounded bg-amber-500/15 px-1 py-px text-[10px] font-bold text-amber-800 dark:text-amber-300">
                        {banks > 1 ? `${banks}×2P` : "2P"}
                      </span>
                    )}
                    <span className="text-muted-foreground">({val})</span>
                    {detail && (
                      <span className="sr-only">
                        {detail.run <= 0
                          ? ", no score"
                          : detail.shots.length > 0
                            ? `, ${detail.shots.length} ${detail.shots.length === 1 ? "shot" : "shots"} (${[
                                detail.ones > 0 ? `${detail.ones} one-point` : "",
                                detail.banks > 0 ? `${detail.banks} two-point bank` : "",
                              ]
                                .filter(Boolean)
                                .join(", ")})`
                            : ""}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="mono font-semibold tabular-nums text-foreground">{val}</span>
                )}
              </span>
            );
          })}
        </div>
        {target !== null && target > 0 && (
          <span className="mono shrink-0 text-[11px] font-medium text-muted-foreground">
            Target {target}
          </span>
        )}
      </div>

      {/* Compact mobile shot breakdown strip (shown when tapping an inning on <sm screens) */}
      {inspected !== null && inspectedDetails && (
        <div className="mb-2 flex flex-col gap-1.5 rounded-md border border-border/80 bg-card/85 px-2.5 py-2 sm:hidden">
          {series.map((line, index) => {
            const visual = SERIES_VISUALS[index] ?? SERIES_VISUALS[0];
            const detail = inspectedDetails[index];
            return (
              <div key={`m-shot-${line.name}-${index}`} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <span className="inline-flex items-center gap-1.5 text-[11px]">
                  <span className={cn("inline-block size-1.5 shrink-0 rounded-full", visual.ballDot)} aria-hidden="true" />
                  <span className={cn("font-semibold", line.tone ?? visual.text)}>{line.name}</span>
                  <span className="mono text-[10px] tabular-nums text-muted-foreground">
                    {detail.prev}→{detail.val}
                  </span>
                </span>
                <ShotChips detail={detail} compact />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
