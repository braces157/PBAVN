import Link from "@/components/ui/link";
import type { HomeFixtureRow } from "./home-types";

export function TeamFallback({ teamFallback }: {
  teamFallback: HomeFixtureRow[];
}) {
  return (
    <div className="mt-5 border-t border-border pt-3" aria-label="Current Team League round fixtures">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-foreground">
          Current Team League Round
          <span className="mono ml-1.5 font-normal text-muted-foreground">
            ({teamFallback.length})
          </span>
        </span>
        <Link
          prefetch={false}
          href="/teams/matches"
          className="font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          All round fixtures →
        </Link>
      </div>
      <div className="divide-y divide-border border-y border-border bg-card/60">
        {teamFallback.slice(0, 6).map((row) => {
          const isFinal = row.state === "final";
          return (
            <Link
              key={row.key}
              prefetch={false}
              href={row.href}
              className="group flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors hover:bg-accent/40"
            >
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                {row.home} <span className="text-muted-foreground">vs</span> {row.away}
              </span>
              <span className="mono shrink-0 font-semibold text-foreground">
                {isFinal ? `${row.homeScore ?? 0}–${row.awayScore ?? 0}` : row.clock}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
