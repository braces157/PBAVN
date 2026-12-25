import Link from "@/components/ui/link";
import { ChevronRight, Radio } from "lucide-react";
import { flagClass } from "@/lib/flag";
import { formatPlayerName } from "@/lib/format";
import { KickoffTime } from "@/components/site/kickoff-time";
import type { HomeFixtureRow } from "./home-types";
import { fixtureNation } from "./home-fixture-model";

export function HomeFixtureLine({ row, roundLabel, date }: {
  row: HomeFixtureRow;
  roundLabel: string;
  date?: string;
}) {
  const isLive = row.state === "live";
  const isFinal = row.state === "final";
  const isNext = row.state === "next";
  const isShootout =
    !row.isPointsFormat && isFinal && row.homeScore === 2 && row.awayScore === 2;
  const homeLabel = formatPlayerName(row.home);
  const awayLabel = formatPlayerName(row.away);
  // The Dream Tour's upcoming feed omits flags, while its fixture detail
  // identifies these domestic draw players as Korean.
  const homeNation = fixtureNation(row, "home");
  const awayNation = fixtureNation(row, "away");

  return (
    <Link
      prefetch={false}
      href={row.href}
      className="group flex flex-col gap-1.5 px-3.5 py-2.5 transition-colors hover:bg-accent/40 sm:grid sm:grid-cols-[108px_minmax(0,1fr)_20px] sm:items-center sm:gap-3 md:px-4"
    >
      <div className="flex items-center justify-between gap-2 sm:block">
        {isLive ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
            <Radio className="size-3" />
            Live
          </span>
        ) : isFinal ? (
          <span className="mono inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
            FT
            {isShootout && (
              <span
                title="Decided by sudden-death shootout (2–2 tie)"
                className="rounded bg-secondary px-1 py-0.5 text-[12px] font-semibold uppercase text-foreground"
              >
                SO
              </span>
            )}
          </span>
        ) : (
          <KickoffTime
            clock={row.clock}
            date={date}
            className="text-xs font-medium text-muted-foreground"
          />
        )}
        <span className="text-[12px] text-muted-foreground sm:hidden">
          {roundLabel}
        </span>
      </div>

      <div className="duel-spine min-w-0">
        <div className="flex min-w-0 items-center justify-end gap-2 text-right">
          <span
            title={homeLabel}
            className={`truncate text-[14px] ${
              isFinal && row.homeWon
                ? "font-semibold text-foreground"
                : isFinal && row.awayWon
                  ? "font-normal text-muted-foreground"
                  : "font-medium text-foreground"
            }`}
          >
            {homeLabel}
          </span>
          {homeNation && <i className={flagClass(homeNation)} aria-hidden="true" />}
        </div>

        <div className="mono flex flex-col items-center justify-center gap-0.5">
          {isNext ? (
            <span className="text-xs text-muted-foreground">vs</span>
          ) : isLive && row.homeLivePoints != null && row.awayLivePoints != null ? (
            <>
              <span className="inline-flex min-w-[64px] items-center justify-center gap-1 rounded bg-red-600/15 px-2 py-0.5 text-[12.5px] font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-400">
                <span className="text-[12px] font-medium opacity-90">
                  {row.liveSetNo ? `Set ${row.liveSetNo}:` : "Pts:"}
                </span>
                <span>{row.homeLivePoints}–{row.awayLivePoints}</span>
              </span>
              <span className="text-[12px] font-medium text-muted-foreground">
                Sets: {row.homeScore ?? 0}–{row.awayScore ?? 0}
              </span>
            </>
          ) : (
            <>
              <span
                title={
                  row.isPointsFormat
                    ? row.circuit === "LPBA"
                      ? "Points format (first to 25 pts or 50-min time limit)"
                      : "Points format match"
                    : undefined
                }
                className={`inline-flex min-w-[56px] items-center justify-center gap-1.5 rounded px-2 py-0.5 text-[14px] font-semibold ${
                  isLive
                    ? "bg-red-600/15 text-red-700 dark:bg-red-500/20 dark:text-red-400"
                    : "bg-secondary/80 text-foreground"
                }`}
              >
                <span
                  className={
                    isFinal && !row.homeWon && row.awayWon
                      ? "font-normal text-muted-foreground"
                      : ""
                  }
                >
                  {row.homeScore ?? 0}
                </span>
                <span className="text-muted-foreground" aria-hidden="true">–</span>
                <span
                  className={
                    isFinal && !row.awayWon && row.homeWon
                      ? "font-normal text-muted-foreground"
                      : ""
                  }
                >
                  {row.awayScore ?? 0}
                </span>
              </span>
              <span className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
                {row.isPointsFormat ? "pts" : "sets"}
              </span>
            </>
          )}
        </div>

        <div className="flex min-w-0 items-center justify-start gap-2 text-left">
          {awayNation && <i className={flagClass(awayNation)} aria-hidden="true" />}
          <span
            title={awayLabel}
            className={`truncate text-[14px] ${
              isFinal && row.awayWon
                ? "font-semibold text-foreground"
                : isFinal && row.homeWon
                  ? "font-normal text-muted-foreground"
                  : "font-medium text-foreground"
            }`}
          >
            {awayLabel}
          </span>
        </div>
      </div>

      <ChevronRight className="hidden size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground sm:block" />
    </Link>
  );
}
