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
  /** Optional 1-point shots per inning (derived from `runs - 2 * twoPoints` when omitted). */
  onePoints?: number[];
  /** Optional 2-point bank shots per inning (used for `2P` badge & gold markers). */
  twoPoints?: number[];
  tone?: string;
}

interface InningShotDetail {
  prev: number;
  val: number;
  run: number;
  ones: number;
  banks: number;
  shots: Array<1 | 2>;
}

const MAX_SHOT_CHIPS = 10;

function getInningShotDetail(line: ProgressionSeries, idx: number): InningShotDetail {
  const val = line.values[idx] ?? line.values.at(-1) ?? 0;
  const prev = idx > 0 ? (line.values[idx - 1] ?? 0) : 0;
  const run = line.runs ? (line.runs[idx] ?? 0) : Math.max(0, val - prev);
  const banks = Math.max(0, line.twoPoints?.[idx] ?? 0);
  const ones =
    line.onePoints !== undefined
      ? Math.max(0, line.onePoints[idx] ?? 0)
      : Math.max(0, run - banks * 2);
  const shots: Array<1 | 2> = [
    ...Array.from<1>({ length: ones }).fill(1),
    ...Array.from<2>({ length: banks }).fill(2),
  ];
  return { prev, val, run, ones, banks, shots };
}

function ShotChips({
  detail,
  compact = false,
}: {
  detail: InningShotDetail;
  compact?: boolean;
}) {
  if (detail.run <= 0) {
    return (
      <span className="mono text-[10px] text-muted-foreground/80">
        No score
      </span>
    );
  }

  const totalShots = detail.shots.length;
  if (totalShots === 0) {
    return (
      <span className="mono text-[10px] font-medium text-muted-foreground">
        +{detail.run} pts
      </span>
    );
  }

  const visible = detail.shots.slice(0, MAX_SHOT_CHIPS);
  const overflow = totalShots - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1">
      {visible.map((pts, i) =>
        pts === 2 ? (
          <span
            key={i}
            className={cn(
              "mono inline-flex items-center justify-center rounded border border-amber-500/45 bg-amber-500/15 font-bold leading-none text-amber-800 dark:text-amber-300",
              compact ? "px-1 py-0.5 text-[9.5px]" : "px-1.5 py-0.5 text-[10px]",
            )}
          >
            2P
          </span>
        ) : (
          <span
            key={i}
            className={cn(
              "mono inline-flex items-center justify-center rounded border border-border bg-secondary/80 font-semibold leading-none text-foreground/90",
              compact ? "px-1 py-0.5 text-[9.5px]" : "px-1.5 py-0.5 text-[10px]",
            )}
          >
            1P
          </span>
        ),
      )}
      {overflow > 0 && (
        <span className="mono text-[10px] font-medium text-muted-foreground">
          +{overflow}
        </span>
      )}
      <span className="mono ml-0.5 text-[10px] text-muted-foreground">
        {totalShots === 1 ? "1 shot" : `${totalShots} shots`}
      </span>
    </div>
  );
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
  const inspectedDetails =
    inspectedIdx !== null ? series.map((line) => getInningShotDetail(line, inspectedIdx)) : null;
  const inspectedXPct = inspected !== null ? (x(inspected) / WIDTH) * 100 : 0;
  const tooltipOnLeft = inspectedXPct > 55;
  const highlightBandWidth = Math.max(14, Math.min(36, innerWidth / Math.max(totalInnings, 1)));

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

          {/* Floating per-inning shot breakdown tooltip on desktop/tablet hover & focus */}
          {inspected !== null && inspectedDetails && (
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

            {/* Vertical hover/focus highlight band & crosshair */}
            {inspected !== null && (
              <>
                <rect
                  x={Math.max(PAD.left, x(inspected) - highlightBandWidth / 2)}
                  y={PAD.top - 4}
                  width={Math.min(
                    highlightBandWidth,
                    WIDTH - PAD.right - Math.max(PAD.left, x(inspected) - highlightBandWidth / 2),
                  )}
                  height={HEIGHT - PAD.bottom - (PAD.top - 4)}
                  rx={3}
                  className="fill-foreground/[0.045] dark:fill-foreground/[0.06]"
                />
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
              </>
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

            {/* Highlighted vertical step & per-shot pips on inspected inning */}
            {inspected !== null &&
              inspectedDetails &&
              series.map((_line, index) => {
                const detail = inspectedDetails[index];
                if (detail.run <= 0 || detail.val <= detail.prev) return null;
                const visual = SERIES_VISUALS[index] ?? SERIES_VISUALS[0];
                const cx = x(inspected);
                const yStart = y(detail.prev);
                const yEnd = y(detail.val);
                let running = detail.prev;
                const showPips = detail.shots.length > 1 && detail.shots.length <= 15;
                return (
                  <g key={`step-shots-${index}`}>
                    <line
                      x1={cx}
                      x2={cx}
                      y1={yStart}
                      y2={yEnd}
                      strokeWidth={3.25}
                      strokeLinecap="round"
                      className={visual.stroke}
                    />
                    {showPips &&
                      detail.shots.slice(0, -1).map((pts, shotIdx) => {
                        running += pts;
                        const py = y(running);
                        return pts === 2 ? (
                          <polygon
                            key={`pip-${index}-${shotIdx}`}
                            points={diamondPoints(cx, py, 3)}
                            strokeWidth={1}
                            className="fill-amber-500 stroke-zinc-900 dark:fill-amber-400 dark:stroke-zinc-950"
                          />
                        ) : (
                          <circle
                            key={`pip-${index}-${shotIdx}`}
                            cx={cx}
                            cy={py}
                            r={2.1}
                            strokeWidth={1}
                            className={visual.marker}
                          />
                        );
                      })}
                  </g>
                );
              })}

            {/* Highlighted crosshair markers on inspected inning */}
            {inspected !== null &&
              inspectedIdx !== null &&
              series.map((line, index) => {
                const visual = SERIES_VISUALS[index] ?? SERIES_VISUALS[0];
                const val = line.values[inspectedIdx] ?? line.values.at(-1) ?? 0;
                const banks = line.twoPoints?.[inspectedIdx] ?? 0;
                const markerClass =
                  banks > 0
                    ? "fill-amber-500 stroke-zinc-900 dark:fill-amber-400 dark:stroke-zinc-950"
                    : visual.marker;
                const cx = x(inspected);
                const cy = y(val);
                return index === 1 ? (
                  <polygon
                    key={`active-${index}`}
                    points={diamondPoints(cx, cy, 5.6)}
                    strokeWidth={1.75}
                    className={markerClass}
                  />
                ) : (
                  <circle
                    key={`active-${index}`}
                    cx={cx}
                    cy={cy}
                    r={5}
                    strokeWidth={2}
                    className={markerClass}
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
