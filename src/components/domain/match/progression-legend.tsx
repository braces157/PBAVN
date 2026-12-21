import type { ProgressionModel } from "./progression-model";

export const STROKE_DASH: (string | undefined)[] = [undefined, "5 3", "2 3", "8 3 2 3"];

interface SeriesVisual {
  stroke: string;
  marker: string;
  ballDot: string;
  text: string;
}

export const SERIES_VISUALS: SeriesVisual[] = [
  // Player 1 — White cue ball (obsidian in Light mode with white cue-ball fill; luminous white in Dark mode)
  {
    stroke: "stroke-zinc-900 dark:stroke-zinc-100",
    marker: "fill-white stroke-zinc-900 dark:fill-zinc-100 dark:stroke-zinc-950",
    ballDot: "bg-white border border-zinc-600/80 shadow-xs dark:border-white/40",
    text: "text-zinc-900 dark:text-zinc-100",
  },
  // Player 2 — Red ball (deep AA crimson in Light mode; vibrant crimson in Dark mode, dashed + diamond)
  {
    stroke: "stroke-red-600 dark:stroke-red-400",
    marker: "fill-red-600 stroke-white dark:fill-red-400 dark:stroke-zinc-950",
    ballDot: "bg-red-600 ring-1 ring-red-500/30 dark:bg-red-500",
    text: "text-red-700 dark:text-red-400",
  },
  // Rare 3rd/4th sides (survival / doubles)
  {
    stroke: "stroke-sky-700 dark:stroke-sky-400",
    marker: "fill-sky-600 stroke-white dark:fill-sky-400 dark:stroke-zinc-950",
    ballDot: "bg-sky-600 dark:bg-sky-400",
    text: "text-sky-700 dark:text-sky-400",
  },
  {
    stroke: "stroke-amber-700 dark:stroke-amber-400",
    marker: "fill-amber-600 stroke-white dark:fill-amber-400 dark:stroke-zinc-950",
    ballDot: "bg-amber-600 dark:bg-amber-400",
    text: "text-amber-700 dark:text-amber-400",
  },
];

export function ProgressionLegend({ model }: { model: ProgressionModel }) {
  const { series, hasBankShots } = model;
  return (
    <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-border/60 pt-2 text-[11.5px] text-muted-foreground">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {series.map((line, index) => {
          const visual = SERIES_VISUALS[index] ?? SERIES_VISUALS[0];
          return (
            <span key={`${line.name}-${index}`} className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <svg width="24" height="12" viewBox="0 0 24 12" aria-hidden="true">
                <line
                  x1="0"
                  y1="6"
                  x2="24"
                  y2="6"
                  strokeWidth="2.2"
                  strokeDasharray={STROKE_DASH[index]}
                  className={visual.stroke}
                />
                {index === 1 ? (
                  <polygon
                    points="12,2 16,6 12,10 8,6"
                    strokeWidth="1.2"
                    className={visual.marker}
                  />
                ) : (
                  <circle cx="12" cy="6" r="3.4" strokeWidth="1.5" className={visual.marker} />
                )}
              </svg>
              <span className={line.tone ?? visual.text}>{line.name}</span>
            </span>
          );
        })}
      </div>
      <span className="text-[11px] text-muted-foreground">
        {hasBankShots ? "Innings · Gold = 2P bank · Tap/hover to inspect" : "Innings · Tap/hover to inspect"}
      </span>
    </figcaption>
  );
}
