import { SERIES_VISUALS, STROKE_DASH } from "./progression-legend";
import { HEIGHT, PAD, WIDTH, type ProgressionModel } from "./progression-model";
import { ProgressionTooltip } from "./progression-tooltip";
import type { InningInspection } from "./use-inning-inspection";

function diamondPoints(cx: number, cy: number, r: number): string {
  return `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`;
}

export function ProgressionPlot({ model, inspection }: {
  model: ProgressionModel;
  inspection: InningInspection;
}) {
  const {
    series, target, totalInnings, ceiling, x, y, stepPath, ticks, summary, midTick,
    showDistinctTarget, targetTopPct, highlightBandWidth,
  } = model;
  const { inspected, inspectedIdx, inspectedDetails, svgRef, setActiveInning, handlePointer, handleKeyDown } = inspection;
  return (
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

        <ProgressionTooltip model={model} inspection={inspection} />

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
  );
}
