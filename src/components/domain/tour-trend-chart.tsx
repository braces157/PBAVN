"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface TourTrendPoint {
  id: string;
  title: string;
  shortLabel: string;
  avg: number;
  hr: number;
  matches: number;
  prize: string;
}

/**
 * Interactive, responsive tour-by-tour average chart rendered at 1:1 CSS pixels
 * via ResizeObserver so typography stays crisp (>=11px) on 390px mobile and
 * fills the full card width on 1440px desktop without letterboxing.
 */
export function TourTrendChart({
  points,
  seasonAverage,
}: {
  points: TourTrendPoint[];
  seasonAverage?: number | null;
}) {
  const validPoints = points.filter((p) => p.avg > 0);
  const gradId = useId();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [chartWidth, setChartWidth] = useState(640);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setChartWidth(next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (validPoints.length < 2) return null;

  const height = 172;
  const padLeft = 42;
  const padRight = chartWidth < 420 ? 18 : 26;
  const padTop = 22;
  const padBottom = 26;
  const innerW = Math.max(120, chartWidth - padLeft - padRight);
  const innerH = height - padTop - padBottom;

  const values = validPoints.map((p) => p.avg);
  const peak = Math.max(...values);
  const peakIdx = values.indexOf(peak);
  const mean =
    seasonAverage && seasonAverage > 0
      ? seasonAverage
      : values.reduce((sum, v) => sum + v, 0) / values.length;

  const rawMin = Math.min(...values, mean);
  const rawMax = Math.max(...values, mean);
  const margin = Math.max((rawMax - rawMin) * 0.22, 0.14);
  const minVal = Math.max(0, rawMin - margin);
  const maxVal = rawMax + margin;
  const span = Math.max(maxVal - minVal, 0.25);

  const xAt = (i: number) =>
    padLeft + (validPoints.length === 1 ? innerW / 2 : (i / (validPoints.length - 1)) * innerW);
  const yAt = (v: number) => padTop + innerH - ((v - minVal) / span) * innerH;

  const polyline = validPoints.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.avg).toFixed(1)}`).join(" ");
  const area = `${xAt(0).toFixed(1)},${(padTop + innerH).toFixed(1)} ${polyline} ${xAt(validPoints.length - 1).toFixed(1)},${(padTop + innerH).toFixed(1)}`;
  const meanY = yAt(mean);

  const midVal = (minVal + maxVal) / 2;
  const yTicks = [maxVal, midVal, minVal];

  const stepPx = innerW / Math.max(1, validPoints.length - 1);
  const denseX = stepPx < 54;
  const showDotValues = stepPx >= 52;

  const activePoint = activeIdx !== null ? validPoints[activeIdx] ?? null : null;
  const activeDelta = activePoint ? activePoint.avg - mean : 0;

  return (
    <div className="border-b border-border bg-secondary/20 px-4 py-3.5">
      <div className="mb-2 flex min-h-[2.25rem] flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        {activePoint ? (
          <>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="truncate font-semibold text-foreground">{activePoint.title}</span>
              <span className="font-mono text-xs font-bold tabular-nums text-foreground">
                AVG {activePoint.avg.toFixed(3)}
              </span>
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                  activeDelta >= 0
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300",
                )}
              >
                {activeDelta >= 0 ? "+" : ""}
                {activeDelta.toFixed(3)} vs avg
              </span>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-x-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
              {activePoint.hr > 0 && <span>HR {activePoint.hr}</span>}
              {activePoint.matches > 0 && (
                <span>
                  {activePoint.matches} {activePoint.matches === 1 ? "match" : "matches"}
                </span>
              )}
              {activePoint.prize && activePoint.prize !== "—" && (
                <span className="font-semibold text-foreground">{activePoint.prize}</span>
              )}
            </div>
          </>
        ) : (
          <>
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Average trend by tour
            </span>
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              Season AVG <strong className="text-foreground">{mean.toFixed(3)}</strong> · Peak{" "}
              <strong className="text-foreground">{peak.toFixed(3)}</strong>
            </span>
          </>
        )}
      </div>

      <div
        ref={wrapRef}
        className="relative w-full select-none"
        onMouseLeave={() => setActiveIdx(null)}
      >
        <svg
          width="100%"
          height={height}
          viewBox={`0 0 ${chartWidth} ${height}`}
          className="block overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--pba)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--pba)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((tick, idx) => {
            const y = yAt(tick);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  x2={chartWidth - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--border)"
                  strokeWidth="1"
                  strokeOpacity={idx === 2 ? "0.9" : "0.55"}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="11"
                  className="fill-muted-foreground font-mono"
                >
                  {tick.toFixed(2)}
                </text>
              </g>
            );
          })}

          <line
            x1={padLeft}
            x2={chartWidth - padRight}
            y1={meanY}
            y2={meanY}
            stroke="var(--pba)"
            strokeOpacity="0.55"
            strokeDasharray="4 3"
            strokeWidth="1.25"
          />
          <g transform={`translate(${chartWidth - padRight - 2}, ${Math.max(padTop + 10, meanY - 5)})`}>
            <text
              x={0}
              y={0}
              textAnchor="end"
              fontSize="10.5"
              className="fill-[var(--pba)] font-mono font-semibold"
            >
              AVG {mean.toFixed(2)}
            </text>
          </g>

          <polygon points={area} fill={`url(#${gradId})`} />
          <polyline
            points={polyline}
            fill="none"
            stroke="var(--pba)"
            strokeWidth="2.25"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {activeIdx !== null && validPoints[activeIdx] && (
            <line
              x1={xAt(activeIdx)}
              x2={xAt(activeIdx)}
              y1={padTop}
              y2={padTop + innerH}
              stroke="var(--foreground)"
              strokeOpacity="0.22"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

          {validPoints.map((p, i) => {
            const cx = xAt(i);
            const cy = yAt(p.avg);
            const isActive = activeIdx === i;
            const aboveMean = p.avg >= mean;
            const showXLabel =
              isActive ||
              !denseX ||
              i === 0 ||
              i === validPoints.length - 1 ||
              i % 2 === 0;
            const showValLabel = isActive || (showDotValues ? true : i === peakIdx);

            const rawLeft = i === 0 ? padLeft : (xAt(i - 1) + cx) / 2;
            const rawRight =
              i === validPoints.length - 1 ? chartWidth - padRight : (cx + xAt(i + 1)) / 2;
            const colW = Math.max(40, rawRight - rawLeft);
            const colLeft = Math.max(0, Math.min(chartWidth - colW, cx - colW / 2));

            return (
              <g
                key={p.id}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(i)}
                onClick={() => setActiveIdx(i)}
              >
                <rect
                  x={colLeft}
                  y={padTop - 8}
                  width={colW}
                  height={innerH + padBottom + 8}
                  fill="transparent"
                />

                {isActive && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="8"
                    fill={aboveMean ? "var(--win)" : "var(--pba)"}
                    fillOpacity="0.18"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? "5" : "3.75"}
                  fill="var(--card)"
                  stroke={aboveMean ? "var(--win)" : "var(--pba)"}
                  strokeWidth={isActive ? "2.5" : "2"}
                />

                {showValLabel && (
                  <text
                    x={cx}
                    y={Math.max(12, cy - 10)}
                    textAnchor="middle"
                    fontSize="11"
                    className={cn(
                      "font-mono font-semibold",
                      isActive ? "fill-foreground" : "fill-foreground/90",
                    )}
                  >
                    {p.avg.toFixed(2)}
                  </text>
                )}

                {showXLabel && (
                  <text
                    x={cx}
                    y={height - 6}
                    textAnchor={
                      i === 0 ? "start" : i === validPoints.length - 1 ? "end" : "middle"
                    }
                    fontSize="11"
                    className={cn(
                      "font-mono",
                      isActive ? "fill-foreground font-semibold" : "fill-muted-foreground",
                    )}
                  >
                    {p.shortLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div
        role="group"
        aria-label={`Tour average trend across ${validPoints.length} events, season average ${mean.toFixed(3)}, peak ${peak.toFixed(3)}`}
        className="mt-2 flex flex-wrap items-center gap-1.5"
      >
        {validPoints.map((p, i) => {
          const isActive = activeIdx === i;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveIdx(i)}
              onFocus={() => setActiveIdx(i)}
              onKeyDown={(event) => { if (event.key === "Escape") setActiveIdx(null); }}
              className={cn(
                "inline-flex min-h-[28px] cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-foreground hover:bg-accent",
              )}
            >
              <span>{p.shortLabel}</span>
              <span className={isActive ? "text-background/85" : "text-muted-foreground"}>
                {p.avg.toFixed(2)}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        Select or hover any event to inspect average, high run, and prize.
      </p>
    </div>
  );
}
