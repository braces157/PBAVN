import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Clock, ExternalLink, LayoutGrid, Maximize2, Radio, RefreshCw, Star, Volume2, VolumeX } from "lucide-react";
import type { LiveFeed, LiveMatch } from "@/lib/pba/live";
import { parseLiveTimestamp } from "@/lib/live-client";
import { useLocale, useTimeMode } from "@/lib/prefs";
import { Button } from "@/components/ui/button";
import { type LiveArenaUpcomingItem } from "./arena-model";
import { useKstCountdown } from "./use-kst-countdown";
import { useScoreChime } from "./use-score-chime";

function formatSyncClock(iso: string | null | undefined, hydrated: boolean): string | null {
  if (!iso || !hydrated) return null;
  const ts = parseLiveTimestamp(iso);
  if (!ts) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(ts));
  } catch {
    return null;
  }
}

export function ArenaHeader({
  feed,
  matches,
  active,
  eventTitle,
  broadcastLabel,
  completedTodayCount,
  nextBatch,
  viewMode,
  onToggleView,
  hasFollowing,
  followingOnly,
  onToggleFollowing,
  refresh,
  refreshing,
  children,
}: {
  feed: LiveFeed;
  matches: LiveMatch[];
  active: LiveMatch | null;
  eventTitle: string;
  broadcastLabel: string;
  completedTodayCount: number;
  nextBatch: LiveArenaUpcomingItem[];
  viewMode: "grid" | "focus";
  onToggleView: () => void;
  hasFollowing: boolean;
  followingOnly: boolean;
  onToggleFollowing: () => void;
  refresh: () => void;
  refreshing: boolean;
  children: React.ReactNode;
}) {
  const { timeMode, hydrated: timeHydrated, toggleTimeMode } = useTimeMode();
  const { t } = useLocale();
  const [elapsedSec, setElapsedSec] = useState<number | null>(null);
  const lastSyncMsRef = useRef<number>(0);
  useEffect(() => {
    if (feed.reachable === false) return;
    lastSyncMsRef.current = Date.now();
    setElapsedSec(0);
  }, [feed.fetchedAt, feed.reachable]);

  useEffect(() => {
    const tick = setInterval(() => {
      if (!lastSyncMsRef.current) return;
      setElapsedSec(Math.max(0, Math.floor((Date.now() - lastSyncMsRef.current) / 1000)));
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  const allMatches = feed.matches;
  const syncedClock = formatSyncClock(feed.fetchedAt, timeHydrated);
  const syncedRelative =
    elapsedSec === null
      ? null
      : elapsedSec < 60
        ? `Synced ${elapsedSec}s ago`
        : `Synced ${Math.floor(elapsedSec / 60)}m ago`;
  const nextClock = nextBatch[0]?.clock ?? "";
  const countdown = useKstCountdown(allMatches.length ? null : nextClock);
  const { soundOn, toggleSound } = useScoreChime(matches);

  return (
    <section className="border-b border-zinc-800 bg-zinc-950 text-zinc-50" aria-label="Live arena overview">
      <div className="wrap py-6 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              {allMatches.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-red-400">
                  <Radio className="size-3.5" />
                  Live Match Centre · 15s Auto-Sync
                </span>
              ) : nextClock ? (
                <span className="inline-flex items-center gap-1.5 text-amber-400" suppressHydrationWarning>
                  <Clock className="size-3.5" />
                  Next Session · {nextClock} KST{countdown ? ` · ${countdown}` : ""}
                </span>
              ) : (
                <span className="text-zinc-400">Live Match Centre · Auto-Sync</span>
              )}
              {syncedRelative && feed.reachable !== false && (
                <span className="mono text-[11px] text-zinc-400" suppressHydrationWarning>
                  · {syncedRelative}
                </span>
              )}
            </div>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {eventTitle} — Live Arena
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              {allMatches.length > 0
                ? `${allMatches.length} live ${allMatches.length === 1 ? "table" : "tables"} in play · ${broadcastLabel}`
                : nextBatch.length > 0
                  ? `${nextBatch.length} queued matches for ${nextClock || "today's next session"} · ${broadcastLabel}`
                  : feed.reachable
                    ? completedTodayCount > 0
                      ? `No tables in play right now · ${completedTodayCount} ${completedTodayCount === 1 ? "match" : "matches"} completed today · ${broadcastLabel}`
                      : `Between tournament sessions · ${broadcastLabel}`
                    : "Scoring terminal did not answer — retrying automatically"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allMatches.length > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onToggleView}
                className="h-auto min-h-[38px] border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800 hover:text-white sm:min-h-[32px]"
              >
                {viewMode === "grid" ? (
                  <>
                    <Maximize2 className="size-3.5" />
                    {t("Focus view")}
                  </>
                ) : (
                  <>
                    <LayoutGrid className="size-3.5" />
                    {t("Grid view")}
                  </>
                )}
              </Button>
            )}
            {hasFollowing && allMatches.length > 0 && (
              <Button
                type="button"
                variant={followingOnly ? "default" : "outline"}
                size="sm"
                aria-pressed={followingOnly}
                onClick={onToggleFollowing}
                className={
                  followingOnly
                    ? "h-auto min-h-[38px] bg-amber-500 text-zinc-950 hover:bg-amber-400 sm:min-h-[32px]"
                    : "h-auto min-h-[38px] border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800 hover:text-white sm:min-h-[32px]"
                }
              >
                <Star className="size-3.5" />
                {t("Following")}
              </Button>
            )}
            {allMatches.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleSound}
                aria-pressed={soundOn}
                aria-label={soundOn ? "Mute score chime" : "Enable score chime"}
                title={soundOn ? "Mute score chime" : "Enable score chime"}
                className={`h-auto min-h-[38px] border-zinc-700 bg-zinc-900 hover:bg-zinc-800 sm:min-h-[32px] ${
                  soundOn ? "border-amber-500/50 text-amber-400" : "text-zinc-200 hover:text-white"
                }`}
              >
                {soundOn ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
                <span className="hidden sm:inline">{soundOn ? "Chime on" : "Chime"}</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleTimeMode}
              title={timeMode === "local" ? t("Local time") : t("KST time")}
              className="h-auto min-h-[38px] border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-white sm:min-h-[32px]"
            >
              <Clock className="size-3.5" />
              <span className="mono uppercase" suppressHydrationWarning>
                {timeHydrated ? (timeMode === "local" ? "Local" : "KST") : "KST"}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refresh}
              disabled={refreshing}
              className="h-auto min-h-[38px] border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800 hover:text-white sm:min-h-[32px]"
            >
              <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Syncing…" : "Refresh"}
            </Button>
            {active?.watchUrl ? (
              <Button size="sm" variant="destructive" asChild className="h-auto min-h-[38px] sm:min-h-[32px]">
                <a href={active.watchUrl} target="_blank" rel="noreferrer noopener">
                  Watch Stream <ExternalLink className="size-3.5" />
                </a>
              </Button>
            ) : (
              <Button
                size="sm"
                asChild
                className="h-auto min-h-[38px] bg-zinc-50 text-zinc-950 hover:bg-zinc-200 hover:text-zinc-950 sm:min-h-[32px]"
              >
                <Link href="/schedule">
                  Full Schedule <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            )}
          </div>
        </div>

        {!feed.reachable && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3.5 py-2 text-xs font-medium text-amber-200"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="size-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <span suppressHydrationWarning>
                {allMatches.length > 0 && syncedClock
                  ? `Connection interrupted · Showing scores from ${syncedClock} · Retrying`
                  : "Connection interrupted · Scoring terminal did not answer · Retrying"}
              </span>
            </span>
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              className="min-h-[38px] cursor-pointer rounded bg-amber-400/20 px-3 py-1 font-semibold text-amber-100 transition-colors hover:bg-amber-400/30 disabled:opacity-50 sm:min-h-[28px] sm:px-2 sm:py-0.5"
            >
              {refreshing ? "Retrying…" : "Retry now"}
            </button>
          </div>
        )}

        {children}
      </div>
    </section>
  );
}
