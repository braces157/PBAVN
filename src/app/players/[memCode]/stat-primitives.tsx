import { grouped, ordinal, percent } from "@/lib/format";
import { cn } from "@/components/ui/primitives";

function rankTone(rank?: number, field?: number): "top" | "strong" | null {
  if (!rank || rank <= 0) return null;
  if (rank <= 3) return "top";
  if (field && field >= 8 && rank <= field && rank / field <= 0.25) return "strong";
  return null;
}

function RankText({ rank }: { rank?: number }) {
  if (!rank) return null;
  if (rank <= 3) {
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums",
          rank === 1 ? "bg-foreground text-background" : "bg-secondary text-foreground",
        )}
      >
        {ordinal(rank)}
      </span>
    );
  }
  return <span className="font-mono text-[11px] font-medium tabular-nums text-muted-foreground">{ordinal(rank)}</span>;
}

export function HeadlineStat({
  label,
  value,
  rank,
  field,
  accent = false,
}: {
  label: string;
  value: string;
  rank?: number;
  field?: number;
  accent?: boolean;
}) {
  const knownField = rank && field && rank <= field ? field : 0;
  const topShare = knownField && rank ? Math.max(1, Math.ceil((rank / knownField) * 100)) : 0;
  return (
    <div className="border-b border-r border-border/60 px-4 py-4 even:border-r-0 md:border-b-0 md:even:border-r md:last:border-r-0">
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1.5 font-mono text-2xl font-semibold leading-none tabular-nums sm:text-3xl",
          accent ? "text-emerald-700 dark:text-emerald-400" : "text-foreground",
        )}
      >
        {value}
      </p>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
        {rank ? (
          <>
            <RankText rank={rank} />
            <span>{knownField ? `of ${grouped(knownField)}` : "on circuit"}</span>
            {topShare > 0 && topShare <= 25 && (
              <span className="rounded bg-emerald-500/10 px-1 py-px font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                Top {topShare}%
              </span>
            )}
          </>
        ) : (
          <span>—</span>
        )}
      </p>
    </div>
  );
}

export function RecordBar({ label, wins, losses }: { label: string; wins: number; losses: number }) {
  const total = wins + losses;
  const share = total ? (wins / total) * 100 : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="font-mono text-xs font-semibold tabular-nums">
          <span className="text-emerald-700 dark:text-emerald-400">{wins}W</span>
          <span className="mx-1 text-muted-foreground">–</span>
          <span className="text-rose-700 dark:text-rose-400">{losses}L</span>
          <span className="ml-2 text-muted-foreground">{total ? `${share.toFixed(0)}%` : "—"}</span>
        </p>
      </div>
      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

export function RateRow({
  label,
  shortHint,
  hint,
  value,
  rank,
  field,
}: {
  label: string;
  shortHint?: string;
  hint?: string;
  value: number;
  rank?: number;
  field?: number;
}) {
  const width = Math.max(0, Math.min(100, value || 0));
  const tone = rankTone(rank, field);
  return (
    <li className="grid grid-cols-[120px_minmax(0,1fr)_54px_42px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-secondary/40">
      <div className="min-w-0">
        {hint ? (
          <abbr
            title={hint}
            className="block truncate text-[13px] font-medium text-foreground underline-offset-4 decoration-dotted hover:underline"
          >
            {label}
          </abbr>
        ) : (
          <span className="block truncate text-[13px] font-medium text-foreground">{label}</span>
        )}
        {shortHint && (
          <span className="block truncate text-[10.5px] leading-tight text-muted-foreground">
            {shortHint}
          </span>
        )}
      </div>
      <span className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
        <span
          className={cn(
            "block h-full rounded-full",
            tone === "top" ? "bg-amber-500" : tone === "strong" ? "bg-emerald-500" : "bg-foreground/60",
          )}
          style={{ width: `${width}%` }}
        />
      </span>
      <span className="text-right font-mono text-xs font-semibold tabular-nums text-foreground">{percent(value)}</span>
      <span className="text-right">
        <RankText rank={rank} />
      </span>
    </li>
  );
}

export function VolumeCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-lg font-semibold leading-none tabular-nums text-foreground">{value}</p>
    </div>
  );
}

export function PlaceTag({ value }: { value: number | string | null | undefined }) {
  const n = Number(value);
  if (!n) return <p className="mt-1.5 text-xs text-muted-foreground">—</p>;
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
      <RankText rank={n} />
      <span>place</span>
    </p>
  );
}
