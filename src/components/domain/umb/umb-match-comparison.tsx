import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/primitives";
import { BALL_DOTS, PLAYER_TONES, type StatCompareRow } from "./umb-match-presentation";

export function MatchComparison({ name1, name2, compareRows, isActive }: {
  name1: string;
  name2: string;
  compareRows: StatCompareRow[];
  isActive?: boolean;
}) {
  const live = isActive !== undefined;
  return (
    <Card className="overflow-hidden" aria-label={live ? "Live match comparison stats" : "Match comparison stats"}>
      {live ? (
        <header className="border-b border-border bg-secondary/40 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">Live Comparison</h2>
            {isActive && (
              <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                Auto-sync
              </span>
            )}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[12px] font-semibold">
            <span className={cn("inline-flex min-w-0 items-center gap-1.5", PLAYER_TONES[0])}>
              <span className="size-2 shrink-0 rounded-full border border-zinc-600/80 bg-white dark:border-white/40" aria-hidden="true" />
              <span className="truncate">{name1}</span>
            </span>
            <span className={cn("inline-flex min-w-0 items-center gap-1.5", PLAYER_TONES[1])}>
              <span className="truncate">{name2}</span>
              <span className="size-2 shrink-0 rounded-full border border-yellow-600/70 bg-yellow-400" aria-hidden="true" />
            </span>
          </div>
        </header>
      ) : (
        <header className="border-b border-border bg-secondary/40 px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">Match Comparison</h2>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[12px] font-semibold">
            <span className={cn("inline-flex min-w-0 items-center gap-1.5", PLAYER_TONES[0])}>
              <span className={cn("size-2 shrink-0 rounded-full", BALL_DOTS[0])} aria-hidden="true" />
              <span className="truncate">{name1}</span>
            </span>
            <span className={cn("inline-flex min-w-0 items-center gap-1.5", PLAYER_TONES[1])}>
              <span className="truncate">{name2}</span>
              <span className={cn("size-2 shrink-0 rounded-full", BALL_DOTS[1])} aria-hidden="true" />
            </span>
          </div>
        </header>
      )}

      <dl className="divide-y divide-border/60">
        {compareRows.map((row) => {
          const total = row.leftVal + row.rightVal;
          const leftPct = total > 0 ? Math.round((row.leftVal / total) * 100) : 50;
          const rightPct = 100 - leftPct;
          return (
            <div key={row.label} className="space-y-1.5 px-4 py-3">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <dd
                  className={cn(
                    "font-mono tabular-nums",
                    row.better === "left"
                      ? "font-bold text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {row.left}
                </dd>
                <dt className="text-[12px] font-medium text-muted-foreground">{row.label}</dt>
                <dd
                  className={cn(
                    "font-mono tabular-nums",
                    row.better === "right"
                      ? "font-bold text-yellow-700 dark:text-yellow-400"
                      : "text-muted-foreground",
                  )}
                >
                  {row.right}
                </dd>
              </div>
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className={live ? "h-full bg-zinc-900 transition-all duration-300 dark:bg-zinc-200" : "h-full bg-zinc-900 dark:bg-zinc-200"}
                  style={{ width: `${leftPct}%` }}
                />
                <div
                  className={live ? "h-full bg-yellow-500 transition-all duration-300 dark:bg-yellow-400" : "h-full bg-yellow-500 dark:bg-yellow-400"}
                  style={{ width: `${rightPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </dl>
    </Card>
  );
}
