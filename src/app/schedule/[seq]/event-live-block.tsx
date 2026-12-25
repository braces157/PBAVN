import Link from "@/components/ui/link";
import type { LiveMatch } from "@/lib/pba/live";
import { ArrowRight, Radio } from "lucide-react";

export function LiveBlock({ match }: { match: LiveMatch }) {
  return (
    <div className="bg-card px-4 py-3.5">
      <p className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wider text-red-700 dark:text-red-400">
        <Radio className="h-3.5 w-3.5" aria-hidden="true" />
        On table now
      </p>
      <ol className="mt-2 space-y-1">
        {match.sides.map((side, index) => (
          <li key={`${side.name}-${index}`} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-sm font-medium text-foreground">{side.name}</span>
            <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-red-700 dark:text-red-400">{side.points}</span>
          </li>
        ))}
      </ol>
      <p className="mt-1.5 font-mono text-xs tabular-nums text-muted-foreground">
        Set {match.latestSet.setNo}
        {match.latestSet.target !== null ? ` · race to ${match.latestSet.target}` : ""} ·{" "}
        {match.sides[0]?.setsWon ?? 0}–{match.sides[1]?.setsWon ?? 0} in sets
      </p>
      {match.competition || !match.pstCode ? null : (
        <Link
          href={`/matches/${match.pstCode}?live=1`}
          className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-foreground transition-colors hover:text-muted-foreground hover:no-underline"
        >
          Open live card
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
