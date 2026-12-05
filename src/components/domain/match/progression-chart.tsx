"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { cn } from "@/components/ui/primitives";

const WIDTH = 600;
const HEIGHT = 160;
const PAD = { left: 8, right: 12, top: 14, bottom: 10 };

const STROKE_DASH: (string | undefined)[] = [undefined, "5 3", "2 3", "8 3 2 3"];

interface SeriesVisual {
  stroke: string;
  marker: string;
  ballDot: string;
  text: string;
}

const SERIES_VISUALS: SeriesVisual[] = [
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

export interface ProgressionSeries {
  name: string;
  values: number[];
  /** Optional points scored per inning (used for `+run` tooltip & high-run markers). */
  runs?: number[];
  /** Optional 2-point bank shots per inning (used for `2P` badge & gold markers). */
  twoPoints?: number[];
  tone?: string;
}

function diamondPoints(cx: number, cy: number, r: number): string {
  return `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`;
}

export function ProgressionChart({
  series,
  target,
  innings,
}: {
  series: ProgressionSeries[];
  target: number | null;
  innings: number;
}) {
  const [activeInning, setActiveInning] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const values = useMemo(() => series.flatMap((line) => line.values), [series]);
  const totalInnings = Math.max(innings, ...series.map((s) => s.values.length));

  const ceiling = Math.max(target ?? 0, ...values, 1);
  const innerWidth = WIDTH - PAD.left - PAD.right;
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;

  const x = useCallback(
    (inning: number) => PAD.left + (inning / Math.max(totalInnings, 1)) * innerWidth,
    [innerWidth, totalInnings],
  );
  const y = useCallback(
    (score: number) => PAD.top + innerHeight - (Math.min(Math.max(score, 0), ceiling) / ceiling) * innerHeight,
    [ceiling, innerHeight],
  );

  // Step chart: stay flat until inning `i`, then step vertically to the cumulative score in inning `i`.
  const stepPath = useCallback(
    (line: number[]): string => {
      if (line.length === 0) return "";
      let d = `M ${x(0).toFixed(1)} ${y(0).toFixed(1)}`;
      let prevY = y(0);
      for (let index = 0; index < line.length; index += 1) {
        const xi = x(index + 1);
        const yi = y(line[index]);
        d += ` L ${xi.toFixed(1)} ${prevY.toFixed(1)} L ${xi.toFixed(1)} ${yi.toFixed(1)}`;
        prevY = yi;
      }
      return d;
    },
    [x, y],
  );

  const inningFromClientX = useCallback(
    (clientX: number): number => {
      const svg = svgRef.current;
      if (!svg) return 1;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return 1;
      const relX = ((clientX - rect.left) / rect.width) * WIDTH;
      const raw = Math.round(((relX - PAD.left) / innerWidth) * totalInnings);
      return Math.max(1, Math.min(totalInnings, raw));
    },
    [innerWidth, totalInnings],
  );

  const handlePointer = useCallback(
    (clientX: number) => {
      setActiveInning(inningFromClientX(clientX));
    },
    [inningFromClientX],
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setActiveInning((cur) => (cur === null ? 1 : Math.min(totalInnings, cur + 1)));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setActiveInning((cur) => (cur === null ? totalInnings : Math.max(1, cur - 1)));
      } else if (event.key === "Home") {
        event.preventDefault();
        setActiveInning(1);
      } else if (event.key === "End") {
        event.preventDefault();
        setActiveInning(totalInnings);
      } else if (event.key === "Escape") {
        setActiveInning(null);
      }
    },
    [totalInnings],
  );

  if (totalInnings < 1 || values.length === 0) return null;

  const ticks = [
    ...new Set(
      totalInnings <= 4
        ? Array.from({ length: totalInnings }, (_, i) => i + 1)
        : [1, Math.round(totalInnings / 3), Math.round((totalInnings * 2) / 3), totalInnings],
    ),
  ]
    .filter((tick) => tick >= 1 && tick <= totalInnings)
    .sort((a, b) => a - b);

  const summary = series.map((line) => `${line.name} ${line.values.at(-1) ?? 0}`).join(", ");
  const hasBankShots = series.some((s) => s.twoPoints?.some((n) => n > 0));
  const midTick = Math.round(ceiling / 2);
  const showDistinctTarget = target !== null && target > 0 && target !== ceiling;
  const targetTopPct = target !== null ? (y(target) / HEIGHT) * 100 : 0;

  const inspected = activeInning !== null ? activeInning : null;
  const inspectedIdx = inspected !== null ? inspected - 1 : null;

  return (
    <figure className="mt-1 rounded-lg border border-border bg-secondary/35 p-3">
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
            const val =
              inspectedIdx !== null
                ? (line.values[inspectedIdx] ?? line.values.at(-1) ?? 0)
                : (line.values.at(-1) ?? 0);
            const run =
              inspectedIdx !== null
                ? line.runs
                  ? (line.runs[inspectedIdx] ?? 0)
                  : inspectedIdx === 0
                    ? val
                    : Math.max(0, val - (line.values[inspectedIdx - 1] ?? 0))
                : null;
            const banks = inspectedIdx !== null ? (line.twoPoints?.[inspectedIdx] ?? 0) : 0;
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

      {/* Plot container: crisp HTML Y-axis (>=11px on mobile) + interactive SVG step chart */}
      <div className="flex items-stretch gap-2">
        <div
          aria-hidden="true"
          className="mono flex w-7 shrink-0 flex-col justify-between py-2 text-right text-[11px] leading-none tabular-nums text-muted-foreground select-none"
        >
          <span>{ceiling}</span>
          {midTick > 0 && midTick < ceiling && <span>{midTick}</span>}
          <span>0</span>
        </div>

        <div
          role="group"
          tabIndex={0}
          aria-label={`Score progression by inning. ${summary}. Use left and right arrow keys to inspect each inning.`}
          onFocus={() => setActiveInning((cur) => cur ?? totalInnings)}
          onBlur={() => setActiveInning(null)}
          onKeyDown={handleKeyDown}
          onPointerMove={(e) => handlePointer(e.clientX)}
          onClick={(e) => handlePointer(e.clientX)}
          onPointerLeave={() => setActiveInning(null)}
          className="relative min-w-0 flex-1 cursor-crosshair rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {showDistinctTarget && (
            <span
              aria-hidden="true"
              className="mono pointer-events-none absolute right-1.5 z-10 -translate-y-1/2 rounded bg-card/90 px-1 text-[10.5px] font-semibold text-amber-800 ring-1 ring-amber-500/30 dark:text-amber-300"
              style={{ top: `${targetTopPct}%` }}
            >
              Target {target}
            </span>
          )}

          <svg
            ref={svgRef}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="block h-auto w-full select-none"
            role="img"
            aria-label={`Score by inning. ${summary}.`}
          >
            {[0, 0.5, 1].map((fraction) => (
              <line
                key={fraction}
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y(ceiling * fraction)}
                y2={y(ceiling * fraction)}
                stroke="currentColor"
                className="text-border"
                strokeWidth={1}
                strokeDasharray={fraction === 0 ? undefined : "3 5"}
              />
            ))}

            {/* Explicit dashed Target reference line (stays visible even when a 2P bank overshoots target) */}
            {target !== null && target > 0 && (
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y(target)}
                y2={y(target)}
                strokeWidth={1.25}
                strokeDasharray="6 4"
                className="stroke-amber-600/65 dark:stroke-amber-400/65"
              />
            )}

            {/* Vertical hover/focus crosshair */}
            {inspected !== null && (
              <line
                x1={x(inspected)}
                x2={x(inspected)}
                y1={PAD.top - 4}
                y2={HEIGHT - PAD.bottom}
                stroke="currentColor"
                className="text-foreground/35"
                strokeWidth={1.25}
                strokeDasharray="2 2"
              />
            )}

            {/* Step paths: solid White Ball (P1) vs dashed Red Ball (P2) */}
            {series.map((line, index) => {
              const visual = SERIES_VISUALS[index] ?? SERIES_VISUALS[0];
              return (
                <path
                  key={`${line.name}-${index}`}
                  d={stepPath(line.values)}
                  fill="none"
                  strokeWidth={2.25}
                  strokeLinejoin="round"
                  strokeDasharray={STROKE_DASH[index]}
                  className={visual.stroke}
                />
              );
            })}

            {/* Vertex markers for 2P bank shots (gold) & high runs (5+) */}
            {series.map((line, sIdx) => {
              const visual = SERIES_VISUALS[sIdx] ?? SERIES_VISUALS[0];
              return line.values.map((val, idx) => {
                const banks = line.twoPoints?.[idx] ?? 0;
                const run = line.runs?.[idx] ?? 0;
                if (banks <= 0 && run < 5) return null;
                const cx = x(idx + 1);
                const cy = y(val);
                const markerClass =
                  banks > 0
                    ? "fill-amber-500 stroke-zinc-900 dark:fill-amber-400 dark:stroke-zinc-950"
                    : visual.marker;
                return sIdx === 1 ? (
                  <polygon
                    key={`m-${sIdx}-${idx}`}
                    points={diamondPoints(cx, cy, 4)}
                    strokeWidth={1.35}
                    className={markerClass}
                  />
                ) : (
                  <circle
                    key={`m-${sIdx}-${idx}`}
                    cx={cx}
                    cy={cy}
                    r={3.6}
                    strokeWidth={1.5}
                    className={markerClass}
                  />
                );
              });
            })}

            {/* Endpoints (circle White Ball for P1, diamond Red Ball for P2) */}
            {series.map((line, index) => {
              if (line.values.length === 0) return null;
              const visual = SERIES_VISUALS[index] ?? SERIES_VISUALS[0];
              const cx = x(line.values.length);
              const cy = y(line.values.at(-1) ?? 0);
              return index === 1 ? (
                <polygon
                  key={`${line.name}-${index}-end`}
                  points={diamondPoints(cx, cy, 4.4)}
                  strokeWidth={1.35}
                  className={visual.marker}
                />
              ) : (
                <circle
                  key={`${line.name}-${index}-end`}
                  cx={cx}
                  cy={cy}
                  r={4}
                  strokeWidth={1.65}
                  className={visual.marker}
                />
              );
            })}

            {/* Highlighted crosshair markers on inspected inning */}
            {inspected !== null &&
              inspectedIdx !== null &&
              series.map((line, index) => {
                const visual = SERIES_VISUALS[index] ?? SERIES_VISUALS[0];
                const val = line.values[inspectedIdx] ?? line.values.at(-1) ?? 0;
                const cx = x(inspected);
                const cy = y(val);
                return index === 1 ? (
                  <polygon
                    key={`active-${index}`}
                    points={diamondPoints(cx, cy, 5.6)}
                    strokeWidth={1.75}
                    className={visual.marker}
                  />
                ) : (
                  <circle
                    key={`active-${index}`}
                    cx={cx}
                    cy={cy}
                    r={5}
                    strokeWidth={2}
                    className={visual.marker}
                  />
                );
              })}
          </svg>

          {/* Crisp HTML X-axis inning ticks (>=11px on mobile) */}
          <div
            aria-hidden="true"
            className="mono relative mt-1 h-4 text-[11px] leading-none tabular-nums text-muted-foreground select-none"
          >
            {ticks.map((tick) => {
              const pct = (x(tick) / WIDTH) * 100;
              return (
                <span
                  key={tick}
                  className="absolute top-0 -translate-x-1/2"
                  style={{ left: `${pct}%` }}
                >
                  {tick}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Colorblind-safe HTML legend (White Ball solid+circle vs Red Ball dashed+diamond) */}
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
    </figure>
  );
}
