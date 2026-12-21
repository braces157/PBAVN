import type { LiveBout } from "@/lib/pba/team-live-parse";
import { formatBoutPlayers } from "./arena-model";

export function TeamLiveBouts({
  bouts,
  homeClub,
  awayClub,
}: {
  bouts: LiveBout[];
  homeClub: string;
  awayClub: string;
}) {
  const ordered = [...bouts].sort((a, b) => (a.setNo ?? 99) - (b.setNo ?? 99));
  return (
    <div aria-label="Team League bout schedule and scores">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-2.5 text-xs">
        <span className="font-semibold text-foreground">Fixture Bouts</span>
        <span className="text-muted-foreground">
          {homeClub} vs {awayClub}
        </span>
      </div>
      <ul className="divide-y divide-border">
        {ordered.map((bout, idx) => {
          const left = bout.sides[0];
          const right = bout.sides[1];
          const isFinal = bout.status === "final";
          const targetMatch = bout.format?.match(/^GP(\d+)$/i);
          const formatLabel = targetMatch ? `Race to ${targetMatch[1]}` : bout.format;
          return (
            <li
              key={`${bout.setNo ?? idx}-${left?.name ?? ""}-${right?.name ?? ""}`}
              className="flex flex-col gap-1.5 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-2">
                <span className="mono font-semibold text-foreground">
                  Set {bout.setNo ?? idx + 1}
                </span>
                {formatLabel && (
                  <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                    {formatLabel}
                  </span>
                )}
                <span
                  className={
                    isFinal
                      ? "font-medium text-muted-foreground"
                      : "font-semibold text-amber-700 dark:text-amber-400"
                  }
                >
                  {isFinal ? "FT" : "Queued"}
                </span>
              </div>
              <div className="flex min-w-0 flex-1 items-center justify-between gap-3 sm:max-w-[520px]">
                <span className="min-w-0 flex-1 truncate font-medium text-foreground sm:text-right">
                  {formatBoutPlayers(left?.name) || homeClub}
                </span>
                <span className="mono shrink-0 rounded bg-secondary px-2 py-0.5 font-semibold text-foreground">
                  {left?.points != null && right?.points != null
                    ? `${left.points}–${right.points}`
                    : "vs"}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-foreground text-right sm:text-left">
                  {formatBoutPlayers(right?.name) || awayClub}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
