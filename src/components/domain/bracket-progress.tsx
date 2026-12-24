import { Trophy } from "lucide-react";
import type { BracketTreeData } from "@/lib/bracket-tree";
import type { BracketMatch } from "@/lib/pba/bracket-parse";
import type { PlayerCard } from "@/lib/pba/player-cards";
import { cn } from "@/components/ui/primitives";
import type { ListRound } from "./bracket-view-model";

export function BracketProgress({ tree, matches, players, activeRound, onRound }: {
  tree: BracketTreeData;
  matches: BracketMatch[];
  players: Record<string, PlayerCard>;
  activeRound: ListRound | null;
  onRound: (size: number) => void;
}) {
  const hasPrelimAny = tree.progress.some(
    (step) => step.bracketSize > tree.drawSize && (tree.byRound[step.bracketSize]?.length ?? 0) > 0,
  );
  const decidedMainCount = tree.progress
    .filter((step) => step.bracketSize <= tree.drawSize)
    .reduce((sum, step) => sum + step.playedCount, 0);
  const decidedTotalCount = tree.progress.reduce((sum, step) => sum + step.playedCount, 0);
  const scheduledTotalCount = matches.filter(
    (m) => !m.pstCode && !m.live && m.sides.every((s) => !s.won),
  ).length;
  const finalNode = tree.byRound[2]?.[0] ?? null;
  const champion = finalNode?.decided ? finalNode.sides.find((s) => s.won) ?? null : null;

  return (
    <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
            Tournament Progression
          </span>
          <span className="text-xs text-muted-foreground">
            · {tree.drawSize}-player knockout draw
          </span>
        </div>
        {champion ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
            <Trophy className="size-3.5" aria-hidden="true" />
            Champion: {players[champion.memCode || champion.name.trim().toLowerCase()]?.name ?? champion.name}
          </span>
        ) : (
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {hasPrelimAny
              ? `${decidedTotalCount} matches played${scheduledTotalCount > 0 ? ` · ${scheduledTotalCount} scheduled` : ""}`
              : decidedMainCount === 0 && scheduledTotalCount > 0
                ? `${scheduledTotalCount} scheduled · 0 of ${tree.drawSize - 1} played`
                : `${decidedMainCount} of ${tree.drawSize - 1} matches played${scheduledTotalCount > 0 ? ` · ${scheduledTotalCount} scheduled` : ""}`}
          </span>
        )}
      </div>

      <div className="no-scrollbar flex items-stretch gap-1.5 overflow-x-auto pb-0.5">
        {tree.progress.map((step) => {
          const isPrelim = step.bracketSize > tree.drawSize;
          const roundNodes = tree.byRound[step.bracketSize] ?? [];
          const publishedCount = roundNodes.filter((n) => n.match !== null).length;
          const pct = step.totalSlots > 0 ? Math.round((step.playedCount / step.totalSlots) * 100) : 0;
          const complete = !isPrelim && step.playedCount >= step.totalSlots && step.totalSlots > 0;
          const inProgress = step.playedCount > 0 && !complete;
          const hasScheduledOnly = step.playedCount === 0 && publishedCount > 0;
          const isRoundActive = activeRound === step.bracketSize;
          return (
            <button
              key={step.bracketSize}
              type="button"
              onClick={() => onRound(step.bracketSize)}
              title={`${step.round}${step.formatLabel ? ` · ${step.formatLabel}` : ""} (${
                hasScheduledOnly
                  ? `${publishedCount} scheduled`
                  : isPrelim
                    ? `${step.playedCount} played`
                    : `${step.playedCount}/${step.totalSlots}`
              })`}
              className={cn(
                "flex min-w-[92px] flex-1 cursor-pointer flex-col justify-between rounded-lg border px-2.5 py-2 text-left transition-colors",
                isRoundActive
                  ? "border-foreground bg-secondary text-foreground"
                  : complete
                    ? "border-emerald-500/30 bg-emerald-500/8 text-foreground hover:bg-emerald-500/15"
                    : inProgress || hasScheduledOnly
                      ? "border-blue-500/35 bg-blue-500/8 text-foreground hover:bg-blue-500/15"
                      : "border-border bg-secondary/30 text-muted-foreground hover:bg-secondary/60",
              )}
            >
              <div className="flex items-baseline justify-between gap-1.5">
                <span className="font-mono text-xs font-semibold">{step.shortLabel}</span>
                <span className="mono text-[12px] tabular-nums text-muted-foreground">
                  {hasScheduledOnly
                    ? `${publishedCount} drawn`
                    : isPrelim
                      ? step.playedCount
                      : `${step.playedCount}/${step.totalSlots}`}
                </span>
              </div>
              {step.formatLabel && (
                <span className="mt-0.5 truncate text-[12px] text-muted-foreground">
                  {step.formatLabel}
                </span>
              )}
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-border/80">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    complete ? "bg-emerald-500" : inProgress ? "bg-blue-500" : "bg-transparent",
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
