import type { RawPlayerStat } from "@/lib/pba/types";
import { normalizePlayerStat } from "@/lib/normalize";

interface Point {
  label: string;
  avg: number;
  hr: number;
}

/**
 * Compact inline SVG trend line showing a player's tour-by-tour average across
 * a season, with a dashed reference line for the season mean.
 */
export function TourTrendChart({
  tours,
  seasonAverage,
}: {
  tours: RawPlayerStat[];
  seasonAverage?: number | null;
}) {
  const points: Point[] = tours
    .map((t, idx) => {
      const n = normalizePlayerStat(t);
      return {
        label: `T${tours.length - idx}`,
        avg: n.average,
        hr: n.highRun,
      };
    })
    .filter((p) => p.avg > 0)
    .reverse();

  if (points.length < 2) return null;

  const width = 560;
  const height = 112;
  const padX = 28;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const values = points.map((p) => p.avg);
  const mean =
    seasonAverage && seasonAverage > 0
      ? seasonAverage
      : values.reduce((a, b) => a + b, 0) / values.length;
  const minVal = Math.max(0, Math.min(...values, mean) - 0.18);
  const maxVal = Math.max(...values, mean) + 0.18;
  const span = Math.max(maxVal - minVal, 0.25);

  const xAt = (i: number) => padX + (i / (points.length - 1)) * innerW;
  const yAt = (v: number) => padY + innerH - ((v - minVal) / span) * innerH;

  const polyline = points.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.avg).toFixed(1)}`).join(" ");
  const area = `${padX},${padY + innerH} ${polyline} ${xAt(points.length - 1).toFixed(1)},${padY + innerH}`;
  const meanY = yAt(mean);

  return (
    <div className="border-b border-border bg-secondary/20 px-4 py-3">
      <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
        <span className="font-mono font-medium uppercase tracking-wider">Average trend by tour</span>
        <span className="mono">
          Season AVG <strong className="text-foreground">{mean.toFixed(3)}</strong> · Peak{" "}
          <strong className="text-foreground">{Math.max(...values).toFixed(3)}</strong>
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[104px] w-full overflow-visible"
        role="img"
        aria-label={`Tour average trend across ${points.length} events, season average ${mean.toFixed(3)}`}
      >
        <defs>
          <linearGradient id="tour-avg-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--pba)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--pba)" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        <line
          x1={padX}
          x2={width - padX}
          y1={meanY}
          y2={meanY}
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <polygon points={area} fill="url(#tour-avg-fill)" />
        <polyline
          points={polyline}
          fill="none"
          stroke="var(--pba)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((p, i) => {
          const cx = xAt(i);
          const cy = yAt(p.avg);
          return (
            <g key={p.label}>
              <circle cx={cx} cy={cy} r="3.5" fill="var(--card)" stroke="var(--pba)" strokeWidth="2">
                <title>{`${p.label}: AVG ${p.avg.toFixed(3)}${p.hr > 0 ? ` · HR ${p.hr}` : ""}`}</title>
              </circle>
              <text
                x={cx}
                y={cy - 8}
                textAnchor="middle"
                fontSize="9.5"
                className="fill-foreground font-mono font-semibold"
              >
                {p.avg.toFixed(2)}
              </text>
              <text
                x={cx}
                y={height - 2}
                textAnchor="middle"
                fontSize="9"
                className="fill-muted-foreground font-mono"
              >
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
