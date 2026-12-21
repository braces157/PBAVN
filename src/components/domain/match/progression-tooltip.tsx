import { cn } from "@/components/ui/primitives";
import { SERIES_VISUALS } from "./progression-legend";
import { ShotChips } from "./shot-chips";
import type { InningInspection } from "./use-inning-inspection";
import { WIDTH, type ProgressionModel } from "./progression-model";

export function ProgressionTooltip({ model, inspection }: {
  model: ProgressionModel;
  inspection: InningInspection;
}) {
  const { x, series, totalInnings } = model;
  const { inspected, inspectedDetails } = inspection;
  if (inspected === null || !inspectedDetails) return null;
  const inspectedXPct = (x(inspected) / WIDTH) * 100;
  const tooltipOnLeft = inspectedXPct > 55;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1.5 z-20 hidden w-max min-w-[208px] max-w-[280px] rounded-lg border border-border bg-card/95 px-3 py-2 shadow-lg ring-1 ring-black/5 backdrop-blur-md sm:block dark:ring-white/10"
      style={
        tooltipOnLeft
          ? { right: `calc(${(100 - inspectedXPct).toFixed(2)}% + 12px)` }
          : { left: `calc(${inspectedXPct.toFixed(2)}% + 12px)` }
      }
    >
      <div className="mb-1.5 flex items-center justify-between gap-3 border-b border-border/70 pb-1">
        <span className="mono text-[11px] font-bold text-foreground">
          Inning {inspected}
        </span>
        <span className="mono text-[10px] text-muted-foreground">
          {inspected} / {totalInnings}
        </span>
      </div>
      <div className="space-y-2">
        {series.map((line, index) => {
          const visual = SERIES_VISUALS[index] ?? SERIES_VISUALS[0];
          const detail = inspectedDetails[index];
          return (
            <div key={`tip-${line.name}-${index}`} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <span
                    className={cn("inline-block size-2 shrink-0 rounded-full", visual.ballDot)}
                  />
                  <span className={cn("truncate font-semibold", line.tone ?? visual.text)}>
                    {line.name}
                  </span>
                </span>
                <span className="mono inline-flex shrink-0 items-center gap-1.5 tabular-nums">
                  <span className="text-[10px] text-muted-foreground">
                    {detail.prev}→{detail.val}
                  </span>
                  <span
                    className={
                      detail.run > 0
                        ? "font-bold text-foreground"
                        : "text-muted-foreground"
                    }
                  >
                    +{detail.run}
                  </span>
                </span>
              </div>
              <div className="pl-3.5">
                <ShotChips detail={detail} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
