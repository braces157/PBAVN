"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  ExternalLink,
  LayoutGrid,
  Maximize2,
  Radio,
  RefreshCw,
  Star,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { LiveFeed, LiveMatch } from "@/lib/pba/live";
import { inferActiveLiveSide } from "@/lib/match";
import type { LiveBout } from "@/lib/pba/team-live-parse";
import {
  fetchSharedLiveFeed,
  getCachedLiveFeed,
  isLiveFeedRefreshing,
  parseLiveTimestamp,
  seedLiveFeed,
  subscribeLiveFeed,
  subscribeLiveRefreshing,
} from "@/lib/live-client";
import { formatPlayerName } from "@/lib/format";
import { matchesPlayer } from "./player-identity-match";
import { useFollowing } from "@/lib/following";
import { formatKickoffDisplay, playScoreChime, useLocale, useTimeMode } from "@/lib/prefs";
import { RollingNumber } from "@/components/ui/rolling-number";
import { PlayerAvatar, TeamLogo } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LiveArenaAnalytics } from "./live-arena-analytics";

import { stillUpcoming, upcomingQueue, type LiveArenaUpcomingItem } from "./arena-model";
import { kstDay } from "@/lib/format";
import type { UpcomingLite } from "@/app/api/upcoming/route";
export type { LiveArenaUpcomingItem } from "./arena-model";

function useUpcoming(initial: LiveArenaUpcomingItem[], matches: LiveMatch[]) {
  const [day, setDay] = useState(() => kstDay());
  const [queue, setQueue] = useState(() => stillUpcoming(initial, matches));
  const history = useRef({ day, seen: new Map<string, LiveMatch>() });
  const membership = JSON.stringify(matches.map(m => m.pstCode || m.key).sort());

  useEffect(() => {
    const timer = setInterval(() => setDay(kstDay()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (history.current.day !== day) {
      history.current = { day, seen: new Map() };
      setQueue([]);
    }
    for (const match of matches) history.current.seen.set(match.pstCode || match.key, match);
  }, [day, matches]);

  useEffect(() => {
    // The day board can lag behind the terminal, even after the table disappears.
    const seen = [...history.current.seen.values()];
    setQueue(current => stillUpcoming(current, seen));
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch("/api/upcoming", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const data: { today: string; matches: UpcomingLite[] } = await response.json();
        if (!controller.signal.aborted && data.today === day && Array.isArray(data.matches)) {
          setQueue(upcomingQueue(data.matches, day, seen));
        }
      } catch {
        // Keep the filtered queue until the next schedule refresh.
      }
    };
    void refresh();
    const timer = setInterval(refresh, 120_000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [day, membership]);

  return queue;
}

import { formatCountdown } from "./featured-model";

function displaySideName(name: string | null | undefined, isTeam: boolean, fallback: string): string {
  const raw = (name ?? "").trim();
  if (!raw) return fallback;
  return isTeam ? raw : formatPlayerName(raw);
}

function formatBoutPlayers(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .split(",")
    .map((part) => formatPlayerName(part.trim()))
    .filter(Boolean)
    .join(", ");
}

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

const CHIME_STORAGE_KEY = "pba-live-chime-v1";
const WHITE_BALL_DOT = "inline-block size-2.5 shrink-0 rounded-full border border-zinc-600/80 bg-white shadow-xs dark:border-white/40";
const RED_BALL_DOT = "inline-block size-2.5 shrink-0 rounded-full bg-red-600 ring-1 ring-red-500/30 dark:bg-red-500";

function CurrentInningBadge({
  innings,
  currentRun,
  side = 0,
  compact = false,
}: {
  innings: number | null | undefined;
  currentRun?: number | null;
  side?: 0 | 1;
  compact?: boolean;
}) {
  const innNo = innings != null && innings > 0 ? innings : 1;
  const runSuffix = currentRun != null && currentRun > 0 ? ` +${currentRun}` : "";
  const isRight = side === 1;
  const caretColor = isRight
    ? "fill-red-600 dark:fill-red-400"
    : "fill-zinc-900 dark:fill-zinc-100";
  return (
    <span
      className="mono inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10.5px] font-bold uppercase tracking-wider text-foreground"
      title={`Currently at the table (Inning ${innNo}${runSuffix})`}
    >
      <svg viewBox="0 0 8 10" className={`h-2.5 w-2 shrink-0 ${caretColor}`} aria-hidden="true">
        {isRight ? <polygon points="8,0 0,5 8,10" /> : <polygon points="0,0 8,5 0,10" />}
      </svg>
      <span className="text-muted-foreground">{compact ? `I${innNo}` : `Inn ${innNo}`}</span>
      {currentRun != null && currentRun > 0 && (
        <span className="font-semibold text-amber-800 dark:text-amber-300">+{currentRun}</span>
      )}
    </span>
  );
}

export function LiveArena({
  initial,
  upcoming: initialUpcoming = [],
  completedTodayCount = 0,
  eventTitle,
  broadcastLabel,
}: {
  initial: LiveFeed;
  upcoming?: LiveArenaUpcomingItem[];
  completedTodayCount?: number;
  eventTitle: string;
  broadcastLabel: string;
}) {
  const [feed, setFeed] = useState<LiveFeed>(initial);
  const [selectedKey, setSelectedKey] = useState<string>(initial.matches[0]?.key ?? "");
  const [refreshing, setRefreshing] = useState(false);
  const [manualRefreshTick, setManualRefreshTick] = useState(0);
  const [countdown, setCountdown] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"focus" | "grid">("focus");
  const [followingOnly, setFollowingOnly] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [elapsedSec, setElapsedSec] = useState<number | null>(null);
  const [detailBreaker, setDetailBreaker] = useState<{
    pstCode: string;
    setNo: number;
    breaker: number | null;
  } | null>(null);
  const lastSyncMsRef = useRef<number>(0);
  const prevScoresRef = useRef<Map<string, string>>(new Map());

  const { players: followedPlayers } = useFollowing();
  const { timeMode, hydrated: timeHydrated, toggleTimeMode } = useTimeMode();
  const { t } = useLocale();

  const manualPending = useRef(false);
  const refresh = useCallback(async () => {
    manualPending.current = true;
    await fetchSharedLiveFeed({ force: true, fresh: true });
    if (manualPending.current) {
      manualPending.current = false;
      setManualRefreshTick(n => n + 1);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setRefreshing(isLiveFeedRefreshing());
    const cached = getCachedLiveFeed();
    const initialTs = parseLiveTimestamp(initial.fetchedAt);
    if (
      cached &&
      cached.reachable !== false &&
      (parseLiveTimestamp(cached.fetchedAt) >= initialTs ||
        (initial.matches.length === 0 && cached.matches.length > 0))
    ) {
      setFeed(cached);
    } else {
      const seeded = seedLiveFeed(initial);
      setFeed(seeded);
    }

    const unsubFeed = subscribeLiveFeed((next) => {
      // Publish both changes together so the feed timestamp cannot cancel a fresh detail request.
      if (manualPending.current) {
        manualPending.current = false;
        setManualRefreshTick(n => n + 1);
      }
      setFeed((prev) => {
        if (next.reachable === false && prev.matches.length > 0) {
          return { ...prev, reachable: false };
        }
        return next;
      });
    });
    const unsubRefreshing = subscribeLiveRefreshing(setRefreshing);
    void fetchSharedLiveFeed({ force: true }).then((data) => {
      if (!active || !data || data.reachable === false) return;
      if (
        parseLiveTimestamp(data.fetchedAt) >= initialTs ||
        (initial.matches.length === 0 && data.matches.length > 0)
      ) {
        setFeed(data);
      }
    });

    return () => {
      active = false;
      unsubFeed();
      unsubRefreshing();
    };
  }, [initial]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(CHIME_STORAGE_KEY) === "1") {
        setSoundOn(true);
      }
    } catch {}
  }, []);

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
  const matches = useMemo(() => {
    if (!followingOnly || followedPlayers.length === 0) return allMatches;
    return allMatches.filter((match) =>
      match.sides.some((side) => followedPlayers.some((player) => matchesPlayer(player, side))),
    );
  }, [allMatches, followingOnly, followedPlayers]);

  // Chime gently when a point or set changes on any active table while sound alerts are on.
  useEffect(() => {
    const nextMap = new Map<string, string>();
    let scored = false;
    for (const m of matches) {
      const sig = m.sides.map((s) => `${s.setsWon ?? 0}:${s.points ?? 0}`).join("|");
      nextMap.set(m.key, sig);
      const prev = prevScoresRef.current.get(m.key);
      if (prev && prev !== sig) scored = true;
    }
    if (soundOn && scored && prevScoresRef.current.size > 0) {
      playScoreChime();
    }
    prevScoresRef.current = nextMap;
  }, [matches, soundOn]);

  const upcoming = useUpcoming(initialUpcoming, allMatches);
  const nextClock = upcoming[0]?.clock ?? "";

  useEffect(() => {
    if (allMatches.length > 0 || !nextClock) {
      setCountdown(null);
      return;
    }
    const tick = () => setCountdown(formatCountdown(nextClock));
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, [allMatches.length, nextClock]);

  const active: LiveMatch | null =
    matches.find((m) => m.key === selectedKey) ?? matches[0] ?? null;
  const activeIdx = active ? matches.findIndex((m) => m.key === active.key) : -1;

  const sideA = active?.sides[0];
  const sideB = active?.sides[1];
  const setsA = active?.fixtureScore ? active.fixtureScore[0] : sideA?.setsWon ?? 0;
  const setsB = active?.fixtureScore ? active.fixtureScore[1] : sideB?.setsWon ?? 0;
  const ptsA = sideA?.points !== null && sideA?.points !== undefined ? sideA.points : setsA;
  const ptsB = sideB?.points !== null && sideB?.points !== undefined ? sideB.points : setsB;

  const nextBatch = nextClock
    ? upcoming.filter((item) => item.clock === nextClock).slice(0, 8)
    : upcoming.slice(0, 8);

  const activeCircuitLabel =
    active?.competition ||
    (active?.circuit === "PBA1"
      ? "PBA Tour"
      : active?.circuit === "LPBA1"
        ? "LPBA Tour"
        : active?.latestSet.target === 15
          ? "PBA Tour"
          : active?.latestSet.target === 11
            ? "LPBA Tour"
            : /\bLPBA\b/i.test(eventTitle)
              ? "LPBA Tour"
              : "PBA Tour");
  const h2hHref =
    sideA?.memCode && sideB?.memCode
      ? `/compare?a=${encodeURIComponent(sideA.memCode)}&b=${encodeURIComponent(sideB.memCode)}`
      : null;
  const syncedClock = formatSyncClock(feed.fetchedAt, timeHydrated);
  const syncedRelative =
    elapsedSec === null
      ? null
      : elapsedSec < 60
        ? `Synced ${elapsedSec}s ago`
        : `Synced ${Math.floor(elapsedSec / 60)}m ago`;
  const cleanCountdown =
    countdown && nextClock && countdown.trim() === `${nextClock} KST` ? null : countdown;
  const filteredOutByFollowing = followingOnly && allMatches.length > 0 && matches.length === 0;
  const activeIsTeam = Boolean(active?.competition);
  const activeNameA = displaySideName(sideA?.name, activeIsTeam, "Player 1");
  const activeNameB = displaySideName(sideB?.name, activeIsTeam, "Player 2");
  const activeTablePlayers = activeIsTeam ? active?.players ?? [] : [];
  const liveSetColNo = active ? active.latestSet.setNo || active.completedSets.length + 1 : 1;
  const breakerForActive =
    active?.pstCode &&
    detailBreaker?.pstCode === active.pstCode &&
    detailBreaker.setNo === active.latestSet.setNo
      ? detailBreaker.breaker
      : null;
  const activePlayerSide: 0 | 1 | null = active
    ? active.activeSide ?? inferActiveLiveSide(active.sides, breakerForActive)
    : null;
  const handleBreakerDetected = useCallback(
    (breaker: number | null, setNo: number) => {
      if (!active?.pstCode) return;
      setDetailBreaker({ pstCode: active.pstCode, setNo, breaker });
    },
    [active?.pstCode],
  );

  return (
    <div>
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
                    Next Session · {nextClock} KST{cleanCountdown ? ` · ${cleanCountdown}` : ""}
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
                  onClick={() => setViewMode((v) => (v === "focus" ? "grid" : "focus"))}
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
              {followedPlayers.length > 0 && allMatches.length > 0 && (
                <Button
                  type="button"
                  variant={followingOnly ? "default" : "outline"}
                  size="sm"
                  aria-pressed={followingOnly}
                  onClick={() => setFollowingOnly((v) => !v)}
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
                  onClick={() => {
                    setSoundOn((v) => {
                      const next = !v;
                      try {
                        window.localStorage.setItem(CHIME_STORAGE_KEY, next ? "1" : "0");
                      } catch {}
                      if (next) playScoreChime();
                      return next;
                    });
                  }}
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
                onClick={() => void refresh()}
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
                onClick={() => void refresh()}
                disabled={refreshing}
                className="min-h-[38px] cursor-pointer rounded bg-amber-400/20 px-3 py-1 font-semibold text-amber-100 transition-colors hover:bg-amber-400/30 disabled:opacity-50 sm:min-h-[28px] sm:px-2 sm:py-0.5"
              >
                {refreshing ? "Retrying…" : "Retry now"}
              </button>
            </div>
          )}

          {matches.length > 1 && viewMode !== "grid" ? (
            <div
              className="no-scrollbar mask-fade-r mt-5 flex flex-nowrap gap-2.5 overflow-x-auto pr-6 pb-1 snap-x snap-mandatory sm:grid sm:grid-cols-2 sm:overflow-visible sm:pr-0 sm:pb-0 sm:[mask-image:none] lg:grid-cols-4"
              role="group"
              aria-label="Active tables"
            >
              {matches.map((m, idx) => {
                const a = m.sides[0];
                const b = m.sides[1];
                const isTeam = Boolean(m.competition);
                const sA = m.fixtureScore ? m.fixtureScore[0] : a?.setsWon ?? 0;
                const sB = m.fixtureScore ? m.fixtureScore[1] : b?.setsWon ?? 0;
                const pA = a?.points ?? sA;
                const pB = b?.points ?? sB;
                const isSelected = active?.key === m.key;
                const tabActiveSide = m.activeSide ?? inferActiveLiveSide(m.sides);
                return (
                  <button
                    key={m.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedKey(m.key)}
                    className={`w-[236px] shrink-0 snap-start cursor-pointer rounded-xl border p-3.5 text-left transition-colors sm:w-auto sm:shrink ${
                      isSelected
                        ? "border-amber-500/60 bg-zinc-900 text-white"
                        : "border-zinc-800 bg-zinc-900/50 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900"
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-zinc-400">
                      <span className="inline-flex items-center gap-1.5 text-zinc-200">
                        <Radio className="size-3 text-red-400" />
                        {isTeam ? m.venue || "Team Arena" : `Table ${idx + 1}`}
                      </span>
                      <span className="mono">{m.latestSet.setNo > 0 ? `Set ${m.latestSet.setNo}` : "In Play"}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        {isTeam ? (
                          <TeamLogo
                            src={a?.logo}
                            name={displaySideName(a?.name, isTeam, "Player 1")}
                            size="xs"
                          />
                        ) : (
                          <PlayerAvatar
                            src={a?.photo}
                            name={displaySideName(a?.name, isTeam, "Player 1")}
                            size="xs"
                            className="border-zinc-700 bg-zinc-800 text-zinc-300"
                          />
                        )}
                        <span className="truncate font-medium">
                          {displaySideName(a?.name, isTeam, "Player 1")}
                        </span>
                        {tabActiveSide === 0 && (
                          <svg
                            viewBox="0 0 8 10"
                            className="h-2.5 w-2 shrink-0 fill-amber-400"
                            aria-label="Currently at the table"
                          >
                            <title>{`At table (Inning ${a?.innings || 1})`}</title>
                            <polygon points="8,0 0,5 8,10" />
                          </svg>
                        )}
                      </span>
                      <span className="mono shrink-0 text-xs font-semibold text-white">
                        {pA} <span className="text-[10.5px] font-normal text-zinc-400">pts · {sA}s</span>
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        {isTeam ? (
                          <TeamLogo
                            src={b?.logo}
                            name={displaySideName(b?.name, isTeam, "Player 2")}
                            size="xs"
                          />
                        ) : (
                          <PlayerAvatar
                            src={b?.photo}
                            name={displaySideName(b?.name, isTeam, "Player 2")}
                            size="xs"
                            className="border-zinc-700 bg-zinc-800 text-zinc-300"
                          />
                        )}
                        <span className="truncate font-medium">
                          {displaySideName(b?.name, isTeam, "Player 2")}
                        </span>
                        {tabActiveSide === 1 && (
                          <svg
                            viewBox="0 0 8 10"
                            className="h-2.5 w-2 shrink-0 fill-amber-400"
                            aria-label="Currently at the table"
                          >
                            <title>{`At table (Inning ${b?.innings || 1})`}</title>
                            <polygon points="8,0 0,5 8,10" />
                          </svg>
                        )}
                      </span>
                      <span className="mono shrink-0 text-xs font-semibold text-white">
                        {pB} <span className="text-[10.5px] font-normal text-zinc-400">pts · {sB}s</span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : allMatches.length === 0 && nextBatch.length > 0 ? (
            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4" aria-label="Queued next session tables">
              {nextBatch.map((item, idx) => {
                const isTeam = item.circuit === "TLG" || item.circuit === "TEAM";
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className="block rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 transition-colors hover:border-zinc-700 hover:bg-zinc-900"
                  >
                    <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-zinc-400">
                      <span className="text-amber-400">Table {idx + 1} · {item.circuit}</span>
                      {(() => {
                        const kickoff = formatKickoffDisplay(item.clock, {
                          mode: timeMode,
                          hydrated: timeHydrated,
                        });
                        return (
                          <span className="mono text-zinc-200" title={kickoff.title} suppressHydrationWarning>
                            {kickoff.primary}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="truncate text-sm font-medium text-white">
                      {displaySideName(item.home, isTeam, "Player 1")}
                    </div>
                    <div className="mt-0.5 truncate text-sm font-medium text-zinc-300">
                      {displaySideName(item.away, isTeam, "Player 2")}
                    </div>
                    <div className="mt-1.5 text-[11px] text-zinc-400">{item.round}</div>
                  </Link>
                );
              })}
            </div>
          ) : null}
        </div>
      </section>

      {filteredOutByFollowing ? (
        <div className="wrap pt-6">
          <Card className="px-6 py-10 text-center" aria-label="Filtered live tables empty state">
            <p className="text-sm font-semibold text-foreground">
              None of your followed players are on table right now
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {allMatches.length} live {allMatches.length === 1 ? "table is" : "tables are"} currently in play.
            </p>
            <div className="mt-4">
              <Button
                type="button"
                size="sm"
                onClick={() => setFollowingOnly(false)}
              >
                Show all {allMatches.length} live {allMatches.length === 1 ? "table" : "tables"}
              </Button>
            </div>
          </Card>
        </div>
      ) : viewMode === "grid" && matches.length > 0 ? (
        <div className="wrap pt-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="Multi-table live grid">
            {matches.map((m, idx) => {
              const isTeam = Boolean(m.competition);
              const sA = m.sides[0];
              const sB = m.sides[1];
              const setA = m.fixtureScore ? m.fixtureScore[0] : sA?.setsWon ?? 0;
              const setB = m.fixtureScore ? m.fixtureScore[1] : sB?.setsWon ?? 0;
              const pA = sA?.points ?? setA;
              const pB = sB?.points ?? setB;
              const gridActiveSide = m.activeSide ?? inferActiveLiveSide(m.sides);
              return (
                <Card key={m.key} className="overflow-hidden">
                  <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      <Radio className="size-3 text-red-500" />
                      {isTeam ? m.venue || "Team Arena" : `Table ${idx + 1}`}
                      {m.latestSet.setNo > 0 ? ` · Set ${m.latestSet.setNo}` : ""}
                    </span>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedKey(m.key);
                          setViewMode("focus");
                        }}
                        className="inline-flex min-h-[38px] cursor-pointer items-center px-1.5 font-medium text-muted-foreground hover:text-foreground sm:min-h-[28px] sm:px-0"
                      >
                        Focus
                      </button>
                      {m.pstCode && (
                        <Link
                          href={`/matches/${m.pstCode}?live=1`}
                          className="inline-flex min-h-[38px] items-center px-1.5 font-medium text-[var(--pba)] hover:underline sm:min-h-[28px] sm:px-0"
                        >
                          Card →
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 py-5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {isTeam ? (
                        <TeamLogo
                          src={sA?.logo}
                          name={displaySideName(sA?.name, isTeam, "Player 1")}
                          size="sm"
                        />
                      ) : (
                        <PlayerAvatar
                          src={sA?.photo}
                          name={displaySideName(sA?.name, isTeam, "Player 1")}
                          size="sm"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                          <span className={WHITE_BALL_DOT} title="White cue ball" aria-hidden="true" />
                          <span className="truncate">{displaySideName(sA?.name, isTeam, "Player 1")}</span>
                          {gridActiveSide === 0 && (
                            <CurrentInningBadge innings={sA?.innings} currentRun={sA?.currentRun} side={0} compact />
                          )}
                        </div>
                        {isTeam && m.players?.[0] && (
                          <div className="truncate text-[11px] font-medium text-muted-foreground">
                            {formatBoutPlayers(m.players[0])}
                          </div>
                        )}
                        <div className="mono mt-0.5 text-[11px] text-muted-foreground">
                          Sets {setA}
                          {sA?.innings != null && (
                            <>
                              {" · "}
                              {sA.innings}{" "}
                              <abbr title="Innings" className="cursor-help no-underline">
                                inn
                              </abbr>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mono inline-flex items-center gap-2 text-2xl font-bold">
                      <span
                        className={`min-w-[46px] rounded-lg border px-2.5 py-1.5 text-center ${
                          pA > pB
                            ? "border-zinc-400 bg-zinc-900 text-white dark:border-white/40 dark:bg-zinc-100 dark:text-zinc-950"
                            : "border-border bg-secondary text-foreground"
                        }`}
                      >
                        <RollingNumber value={pA} />
                      </span>
                      <span
                        className={`min-w-[46px] rounded-lg border px-2.5 py-1.5 text-center ${
                          pB > pA
                            ? "border-red-500/50 bg-red-600/15 text-red-700 dark:bg-red-500/20 dark:text-red-400"
                            : "border-border bg-secondary text-foreground"
                        }`}
                      >
                        <RollingNumber value={pB} />
                      </span>
                    </div>
                    <div className="flex min-w-0 items-center justify-end gap-2.5 text-right">
                      <div className="min-w-0">
                        <div className="flex items-center justify-end gap-1.5 text-base font-semibold text-red-700 dark:text-red-400">
                          {gridActiveSide === 1 && (
                            <CurrentInningBadge innings={sB?.innings} currentRun={sB?.currentRun} side={1} compact />
                          )}
                          <span className="truncate">{displaySideName(sB?.name, isTeam, "Player 2")}</span>
                          <span className={RED_BALL_DOT} title="Red cue ball" aria-hidden="true" />
                        </div>
                        {isTeam && m.players?.[1] && (
                          <div className="truncate text-[11px] font-medium text-muted-foreground">
                            {formatBoutPlayers(m.players[1])}
                          </div>
                        )}
                        <div className="mono mt-0.5 text-[11px] text-muted-foreground">
                          Sets {setB}
                          {sB?.innings != null && (
                            <>
                              {" · "}
                              {sB.innings}{" "}
                              <abbr title="Innings" className="cursor-help no-underline">
                                inn
                              </abbr>
                            </>
                          )}
                        </div>
                      </div>
                      {isTeam ? (
                        <TeamLogo
                          src={sB?.logo}
                          name={displaySideName(sB?.name, isTeam, "Player 2")}
                          size="sm"
                        />
                      ) : (
                        <PlayerAvatar
                          src={sB?.photo}
                          name={displaySideName(sB?.name, isTeam, "Player 2")}
                          size="sm"
                        />
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      ) : active ? (
        <div className="wrap pt-6">
          <Card className="overflow-hidden" aria-label="Selected live match centre">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
                  <Radio className="size-3.5" />
                  Live
                </span>
                <span className="text-muted-foreground">/</span>
                <span className="font-semibold text-[var(--pba)]">
                  {activeCircuitLabel}
                </span>
                <span className="text-xs text-muted-foreground">
                  {activeIsTeam ? active.venue || "Team Arena" : `Table ${activeIdx + 1}`}
                  {active.latestSet.setNo > 0 ? ` · Set ${active.latestSet.setNo}` : ""}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                {active.latestSet.target && (
                  <span className="mono text-muted-foreground">Race to {active.latestSet.target}</span>
                )}
                {h2hHref && (
                  <Link href={h2hHref} className="font-medium text-muted-foreground hover:text-foreground hover:underline">
                    Compare H2H
                  </Link>
                )}
                {active.pstCode && (
                  <Link
                    href={`/matches/${active.pstCode}?live=1`}
                    className="font-medium text-[var(--pba)] hover:underline"
                  >
                    Full Scorecard →
                  </Link>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 items-center gap-5 border-b border-border px-6 py-7 text-center sm:grid-cols-[1fr_auto_1fr] sm:text-left">
              <div className="flex min-w-0 items-center justify-center gap-3.5 sm:justify-start">
                {activeIsTeam ? (
                  <TeamLogo src={sideA?.logo} name={activeNameA} size="lg" />
                ) : sideA?.memCode ? (
                  <Link
                    prefetch={false}
                    href={`/players/${encodeURIComponent(sideA.memCode)}`}
                    aria-hidden="true"
                    tabIndex={-1}
                    className="shrink-0 rounded-full transition-transform duration-200 hover:scale-105"
                  >
                  <PlayerAvatar
                    src={sideA.photo}
                    name={activeNameA}
                    size="lg"
                    className={activePlayerSide === 0 ? "ring-2 ring-zinc-900 dark:ring-zinc-100" : undefined}
                  />
                  </Link>
                ) : (
                  <PlayerAvatar
                    src={sideA?.photo}
                    name={activeNameA}
                    size="lg"
                    className={activePlayerSide === 0 ? "ring-2 ring-zinc-900 dark:ring-zinc-100" : undefined}
                  />
                )}
                <div className="flex min-w-0 flex-col items-start gap-1">
                  <div className="flex max-w-full flex-wrap items-center gap-2">
                    <h2 className="flex max-w-full items-center gap-2 text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl dark:text-zinc-100">
                      <span className={WHITE_BALL_DOT} title="White cue ball" aria-hidden="true" />
                      {sideA?.memCode ? (
                        <Link
                          prefetch={false}
                          href={`/players/${encodeURIComponent(sideA.memCode)}`}
                          className="truncate transition-colors hover:text-[var(--pba)] hover:underline"
                        >
                          {activeNameA}
                        </Link>
                      ) : (
                        <span className="truncate">{activeNameA}</span>
                      )}
                    </h2>
                    {activePlayerSide === 0 && (
                      <CurrentInningBadge innings={sideA?.innings} currentRun={sideA?.currentRun} side={0} />
                    )}
                  </div>
                  {activeTablePlayers[0] && (
                    <span className="text-xs font-medium text-foreground/85">
                      On table: {formatBoutPlayers(activeTablePlayers[0])}
                    </span>
                  )}
                  <span className="mono text-xs text-muted-foreground">
                    Sets won: <strong className="text-foreground">{setsA}</strong>
                    {sideA?.innings != null && (
                      <>
                        {" · "}
                        {sideA.innings}{" "}
                        <abbr title="Innings" className="cursor-help no-underline">
                          inn
                        </abbr>
                      </>
                    )}
                    {sideA?.average != null && (
                      <>
                        {" · "}
                        <abbr title="Points per inning (Average)" className="cursor-help no-underline">
                          AVG
                        </abbr>{" "}
                        {sideA.average.toFixed(3)}
                      </>
                    )}
                    {sideA?.highRun != null && (
                      <>
                        {" · "}
                        <abbr title="Highest consecutive scoring run" className="cursor-help no-underline">
                          HR
                        </abbr>{" "}
                        {sideA.highRun}
                      </>
                    )}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <div className="mono inline-flex items-center gap-3 text-4xl font-semibold sm:text-5xl" aria-live="polite">
                  <span
                    className={`min-w-[66px] rounded-xl border px-4 py-2 text-center ${
                      ptsA > ptsB
                        ? "border-zinc-400 bg-zinc-900 text-white dark:border-white/40 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-border bg-secondary text-foreground"
                    }`}
                  >
                    <RollingNumber value={ptsA} />
                  </span>
                  <span
                    className={`min-w-[66px] rounded-xl border px-4 py-2 text-center ${
                      ptsB > ptsA
                        ? "border-red-500/50 bg-red-600/15 text-red-700 dark:bg-red-500/20 dark:text-red-400"
                        : "border-border bg-secondary text-foreground"
                    }`}
                  >
                    <RollingNumber value={ptsB} />
                  </span>
                </div>
                <span className="mono text-xs font-medium text-muted-foreground">
                  {active.latestSet.setNo > 0 ? `Set ${active.latestSet.setNo}: ${ptsA}–${ptsB}` : `Pts: ${ptsA}–${ptsB}`}
                  {" | "}
                  Sets: {setsA}–{setsB}
                </span>
              </div>

              <div className="flex min-w-0 items-center justify-center gap-3.5 sm:flex-row-reverse sm:justify-start">
                {activeIsTeam ? (
                  <TeamLogo src={sideB?.logo} name={activeNameB} size="lg" />
                ) : sideB?.memCode ? (
                  <Link
                    prefetch={false}
                    href={`/players/${encodeURIComponent(sideB.memCode)}`}
                    aria-hidden="true"
                    tabIndex={-1}
                    className="shrink-0 rounded-full transition-transform duration-200 hover:scale-105"
                  >
                    <PlayerAvatar
                      src={sideB.photo}
                      name={activeNameB}
                      size="lg"
                      className={activePlayerSide === 1 ? "ring-2 ring-red-600 dark:ring-red-400" : undefined}
                    />
                  </Link>
                ) : (
                  <PlayerAvatar
                    src={sideB?.photo}
                    name={activeNameB}
                    size="lg"
                    className={activePlayerSide === 1 ? "ring-2 ring-red-600 dark:ring-red-400" : undefined}
                  />
                )}
                <div className="flex min-w-0 flex-col items-start gap-1 sm:items-end sm:text-right">
                  <div className="flex max-w-full flex-wrap items-center gap-2 sm:justify-end">
                    {activePlayerSide === 1 && (
                      <CurrentInningBadge innings={sideB?.innings} currentRun={sideB?.currentRun} side={1} />
                    )}
                    <h2 className="flex max-w-full items-center gap-2 text-xl font-semibold tracking-tight text-red-700 sm:justify-end sm:text-2xl dark:text-red-400">
                      {sideB?.memCode ? (
                        <Link
                          prefetch={false}
                          href={`/players/${encodeURIComponent(sideB.memCode)}`}
                          className="truncate transition-colors hover:underline"
                        >
                          {activeNameB}
                        </Link>
                      ) : (
                        <span className="truncate">{activeNameB}</span>
                      )}
                      <span className={RED_BALL_DOT} title="Red cue ball" aria-hidden="true" />
                    </h2>
                  </div>
                  {activeTablePlayers[1] && (
                    <span className="text-xs font-medium text-foreground/85">
                      On table: {formatBoutPlayers(activeTablePlayers[1])}
                    </span>
                  )}
                  <span className="mono text-xs text-muted-foreground">
                    Sets won: <strong className="text-foreground">{setsB}</strong>
                    {sideB?.innings != null && (
                      <>
                        {" · "}
                        {sideB.innings}{" "}
                        <abbr title="Innings" className="cursor-help no-underline">
                          inn
                        </abbr>
                      </>
                    )}
                    {sideB?.average != null && (
                      <>
                        {" · "}
                        <abbr title="Points per inning (Average)" className="cursor-help no-underline">
                          AVG
                        </abbr>{" "}
                        {sideB.average.toFixed(3)}
                      </>
                    )}
                    {sideB?.highRun != null && (
                      <>
                        {" · "}
                        <abbr title="Highest consecutive scoring run" className="cursor-help no-underline">
                          HR
                        </abbr>{" "}
                        {sideB.highRun}
                      </>
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border-b border-border">
              <table className="stat-table">
                <thead>
                  <tr>
                    <th>{activeIsTeam ? "Club" : "Player"}</th>
                    {active.completedSets.map((_, i) => (
                      <th key={i} className="text-right">S{i + 1}</th>
                    ))}
                    <th className="text-right">S{liveSetColNo}</th>
                    <th className="text-right">Sets</th>
                    <th className="text-right">
                      <abbr title="Innings" className="cursor-help no-underline">
                        Inn
                      </abbr>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[0, 1].map((idx) => {
                    const side = active.sides[idx];
                    const sets = active.fixtureScore ? active.fixtureScore[idx] : side?.setsWon ?? 0;
                    const pts = side?.points ?? 0;
                    const label = idx === 0 ? activeNameA : activeNameB;
                    const isAtTable = activePlayerSide === idx;
                    return (
                      <tr key={idx} className={isAtTable ? "bg-secondary/50" : undefined}>
                        <td
                          className={`font-medium ${
                            idx === 1
                              ? "text-red-700 dark:text-red-400"
                              : "text-zinc-900 dark:text-zinc-100"
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={idx === 1 ? RED_BALL_DOT : WHITE_BALL_DOT}
                              aria-hidden="true"
                            />
                            {side?.memCode ? (
                              <Link
                                prefetch={false}
                                href={`/players/${encodeURIComponent(side.memCode)}`}
                                className="transition-colors hover:underline"
                              >
                                {label}
                              </Link>
                            ) : (
                              label
                            )}
                            {isAtTable && (
                              <CurrentInningBadge
                                innings={side?.innings}
                                currentRun={side?.currentRun}
                                side={idx === 1 ? 1 : 0}
                                compact
                              />
                            )}
                          </span>
                        </td>
                        {active.completedSets.map((pair, sIdx) => (
                          <td key={sIdx} className="mono text-right">{pair[idx] ?? "—"}</td>
                        ))}
                        <td
                          className={`mono text-right font-semibold ${
                            idx === 1
                              ? "text-red-700 dark:text-red-400"
                              : "text-zinc-900 dark:text-zinc-100"
                          }`}
                        >
                          {pts}
                        </td>
                        <td className="mono text-right font-semibold">{sets}</td>
                        <td className="mono text-right text-muted-foreground">{side?.innings ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {activeIsTeam && active.bouts && active.bouts.length > 0 ? (
              <TeamLiveBouts
                bouts={active.bouts}
                homeClub={activeNameA}
                awayClub={activeNameB}
              />
            ) : (
              <LiveArenaAnalytics
                pstCode={active.pstCode}
                playerNames={[activeNameA, activeNameB]}
                refreshKey={feed.fetchedAt}
                freshTick={manualRefreshTick}
                onBreakerDetected={handleBreakerDetected}
              />
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}

function TeamLiveBouts({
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
