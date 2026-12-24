import { liveDraw } from "./umb-live-board-model";
import { useUmbLiveFeed } from "./use-umb-live-feed";
import { useMemo, useState } from "react";
import { AlertTriangle, Clock, LayoutGrid, Maximize2, Radio, RefreshCw } from "lucide-react";
import type { UmbLiveStream, UmbLiveTable } from "@/lib/umb/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/primitives";
import { UmbKickoffTime, UmbTzSwitcher, useUmbTzMode } from "./umb-time";
import { parseUmbKickoffDate } from "./umb-format";
import { LiveTableCard } from "./umb-live-table-card";

export function LiveArena({ live, zone, activeTables, officialStreams }: {
  live: ReturnType<typeof useUmbLiveFeed>;
  zone: ReturnType<typeof useUmbTzMode>;
  activeTables: UmbLiveTable[];
  officialStreams: UmbLiveStream[];
}) {
  const { feed, nowMs, elapsedSec, refreshing, fetchFeed } = live;
  const { mode, setMode, hydrated } = zone;
  const schedulePool = liveDraw(feed);
  const activeTournament = feed.activeTournament;
  const venueTimeZone = activeTournament?.venueTimeZone ?? null;
  const [compactGrid, setCompactGrid] = useState<boolean>(true);
  const scheduledTables = useMemo(
    () => feed.tables.filter((t) => t.status === "scheduled"),
    [feed.tables],
  );

  const earliestScheduledKickoff = useMemo(() => {
    let best: Date | null = null;
    for (const t of scheduledTables) {
      const dt = parseUmbKickoffDate(t.kickoffIso, null);
      if (dt && (!best || dt.getTime() < best.getTime())) best = dt;
    }
    return best;
  }, [scheduledTables]);

  const syncedLabel =
    elapsedSec < 60 ? `Synced ${elapsedSec}s ago` : `Synced ${Math.floor(elapsedSec / 60)}m ago`;

  return (
    <section className="border-b border-zinc-800 bg-zinc-950 text-zinc-50" aria-label="UMB live tables">
      <div className="wrap py-6 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              {activeTables.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-red-400">
                  <Radio className="size-3.5" aria-hidden="true" />
                  UMB Live Arena · 15s Auto-Sync
                </span>
              ) : scheduledTables.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-amber-400">
                  <Clock className="size-3.5" aria-hidden="true" />
                  Pre-session · {scheduledTables.length} tables assigned
                  {earliestScheduledKickoff ? (
                    <>
                      {" · Next "}
                      <UmbKickoffTime
                        kickoffIso={earliestScheduledKickoff.toISOString()}
                        venueTimeZone={venueTimeZone}
                        mode={mode}
                      />
                    </>
                  ) : null}
                </span>
              ) : !feed.reachable ? (
                <span className="inline-flex items-center gap-1.5 text-amber-400">
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  Live feed temporarily unavailable
                </span>
              ) : (
                <span className="text-zinc-400">UMB Live Arena · 15s Auto-Sync</span>
              )}
              {feed.reachable && (
                <span className="font-mono text-[12px] tabular-nums text-zinc-400" suppressHydrationWarning>
                  · {syncedLabel}
                </span>
              )}
            </div>

            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {activeTournament ? activeTournament.titleEn : "UMB 3-Cushion Live Arena"}
            </h1>

            <p className="mt-1 text-sm text-zinc-400">
              {activeTables.length > 0
                ? `${activeTables.length} live ${activeTables.length === 1 ? "table" : "tables"} on Cuesco scoring · ${officialStreams.length} active SOOP ${officialStreams.length === 1 ? "stream" : "streams"}`
                : scheduledTables.length > 0
                  ? `Tables are pre-loaded for the upcoming session and will switch to LIVE automatically at kickoff · ${schedulePool.length} tournament matches scheduled`
                  : feed.reachable
                    ? schedulePool.length > 0
                      ? `No tables currently in play · ${schedulePool.length} matches on tournament schedule`
                      : "Between UMB tournament sessions · Live Cuesco tables appear automatically during World Cups & Championships"
                    : "SOOP / Cuesco scoring feeds did not respond — retrying automatically every 15 seconds"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <UmbTzSwitcher
              mode={mode}
              onChange={setMode}
              venueTimeZone={venueTimeZone}
              hydrated={hydrated}
              dark
            />

            {feed.tables.length > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCompactGrid((v) => !v)}
                className="h-auto min-h-[38px] border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800 hover:text-white sm:min-h-[32px]"
              >
                {compactGrid ? (
                  <>
                    <Maximize2 className="size-3.5" aria-hidden="true" />
                    <span>Wide cards</span>
                  </>
                ) : (
                  <>
                    <LayoutGrid className="size-3.5" aria-hidden="true" />
                    <span>Grid view</span>
                  </>
                )}
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={refreshing}
              onClick={() => void fetchFeed({ fresh: true, includeSchedule: true })}
              className="h-auto min-h-[38px] border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800 hover:text-white sm:min-h-[32px]"
            >
              <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden="true" />
              <span>{refreshing ? "Syncing…" : "Refresh"}</span>
            </Button>
          </div>
        </div>

        {feed.tables.length > 0 ? (
          <div
            className={cn(
              "mt-6 grid grid-cols-1 gap-3.5",
              feed.tables.length === 1
                ? "max-w-3xl"
                : compactGrid && feed.tables.length >= 3
                  ? "md:grid-cols-2 xl:grid-cols-4"
                  : "md:grid-cols-2",
            )}
          >
            {feed.tables.map((table) => (
              <LiveTableCard
                key={table.tableNo}
                table={table}
                mode={mode}
                venueTimeZone={venueTimeZone}
                nowMs={nowMs}
                activeGameNo={activeTournament?.gameNo ?? null}
                streams={officialStreams}
              />
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-dashed border-zinc-800 bg-zinc-900/50 px-5 py-8 text-center">
            <p className="text-sm font-semibold text-zinc-100">
              {feed.reachable
                ? "No active Cuesco tables right now"
                : "Unable to reach Cuesco / SOOP live scoring"}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-zinc-400">
              {feed.reachable
                ? "Tables go live automatically whenever a UMB World Cup or World Championship session is underway. Browse upcoming matches by day and country below."
                : "Live scoring will resume automatically once upstream feeds respond, or click Refresh to retry now."}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
