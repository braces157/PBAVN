import Link from "next/link";
import { ArrowRight, ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HomeLiveCard } from "./home-types";
import { compactStageLabel } from "./featured-model";

export function FeaturedToolbar({ featured, refreshing, onRefresh }: {
  featured: HomeLiveCard;
  refreshing: boolean;
  onRefresh?: () => void;
}) {
  const [fA, fB] = featured.sides;
  const matchHref = featured.pstCode ? `/matches/${featured.pstCode}?live=1` : "/live";
  const circuitText =
    featured.circuit === "LPBA"
      ? "text-pink-400"
      : featured.circuit === "TEAM"
        ? "text-zinc-200"
        : "text-sky-400";
  // Race meter: how close the leading player is to the race target (individual matches only).
  const raceLead = Math.max(fA?.points ?? 0, fB?.points ?? 0);
  const raceProgress =
    featured.raceTarget && !featured.isTeam && (fA?.points != null || fB?.points != null)
      ? Math.min(100, Math.max(4, (raceLead / featured.raceTarget) * 100))
      : null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 pt-2.5 pb-1.5 sm:flex-nowrap sm:px-5 sm:pt-3">
      <div className="flex min-w-0 items-stretch gap-2 sm:gap-2.5">
        {/* On-air bar: the only live signal, no chips */}
        <span
          className="w-[3px] shrink-0 rounded-full bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)] motion-safe:animate-[pulse_2.4s_ease-in-out_infinite]"
          aria-hidden="true"
        />

        <div className="min-w-0 leading-tight">
          <div className="flex min-w-0 items-baseline gap-1.5 sm:gap-2">
            <span className={`shrink-0 text-sm font-black tracking-[-0.01em] ${circuitText}`}>
              {featured.circuit === "LPBA"
                ? "LPBA"
                : featured.circuit === "TEAM"
                  ? "Team League"
                  : "PBA"}
            </span>
            <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-white sm:hidden">
              {compactStageLabel(featured.roundLabel)}
            </span>
            <span className="hidden truncate text-sm font-semibold text-white sm:inline">
              {featured.roundLabel}
            </span>
          </div>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-zinc-300 sm:flex-nowrap sm:text-zinc-400">
            <span className="shrink-0 font-semibold text-red-400">Live</span>
            <span className="text-zinc-400" aria-hidden="true">·</span>
            <span className="shrink-0 whitespace-nowrap">{featured.tableLabel}</span>
            {featured.raceTarget ? (
              <>
                <span className="text-zinc-400" aria-hidden="true">·</span>
                <span className="shrink-0 sm:hidden">Race {featured.raceTarget}</span>
                <span className="hidden shrink-0 sm:inline">Race to {featured.raceTarget}</span>
                {raceProgress !== null && (
                  <span
                    className="ml-1 hidden h-[3px] w-14 shrink-0 overflow-hidden rounded-full bg-white/10 sm:block"
                    role="meter"
                    aria-label={`Leader at ${raceLead} of ${featured.raceTarget}`}
                    aria-valuemin={0}
                    aria-valuemax={featured.raceTarget}
                    aria-valuenow={raceLead}
                  >
                    <span
                      className="block h-full rounded-full bg-white/70 transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{ width: `${raceProgress}%` }}
                    />
                  </span>
                )}
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {onRefresh && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRefresh}
            disabled={refreshing}
            title={refreshing ? "Syncing live scores…" : "Refresh live scores"}
            aria-label="Refresh live scores"
            className="min-h-10 min-w-10 border border-white/15 bg-black/25 p-0 text-zinc-200 backdrop-blur-xs hover:bg-white/10 hover:text-white sm:size-8 sm:min-h-0 sm:min-w-0"
          >
            <RefreshCw className={`size-3.5 sm:size-3 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
        )}
        {featured.watchUrl && (
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="hidden h-8 border border-white/15 bg-black/25 px-2.5 text-xs text-zinc-200 backdrop-blur-xs hover:bg-white/10 hover:text-white sm:inline-flex"
          >
            <a href={featured.watchUrl} target="_blank" rel="noreferrer noopener">
              Stream <ExternalLink className="size-3" />
            </a>
          </Button>
        )}
        <Button
          size="sm"
          asChild
          className="h-auto min-h-10 bg-zinc-50 px-2.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 hover:text-zinc-950 sm:h-8 sm:min-h-0"
        >
          <Link href={matchHref}>
            Match Centre <ArrowRight className="size-3" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
