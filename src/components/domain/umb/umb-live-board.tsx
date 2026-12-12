"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Clock,
  ExternalLink,
  Eye,
  Film,
  LayoutGrid,
  MapPin,
  Maximize2,
  PauseCircle,
  PlayCircle,
  Radio,
  RefreshCw,
  Tv,
  Users,
} from "lucide-react";
import type { UmbLiveFeed, UmbLiveStream, UmbLiveTable, UmbMatch } from "@/lib/umb/types";
import { grouped } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip, EmptyState, LiveChip, cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbEventLogo, UmbPlayerAvatar } from "./umb-media";
import { UmbSubnav } from "./umb-subnav";
import { UmbKickoffTime, UmbTzSwitcher, useUmbTzMode } from "./umb-time";
import {
  compareUmbMatchesSchedule,
  describeUmbStage,
  federationLabel,
  formatAvg,
  formatInstantInTimeZone,
  formatUmbCountdown,
  formatUmbDateRange,
  formatUmbPlayerName,
  formatZonedDayHeader,
  isLiveTableActive,
  isMatchFinished,
  isMatchLive,
  isPlayerTbd,
  parseUmbKickoffDate,
  shiftCalendarDay,
  shortZoneBadge,
  soopStreamUrl,
  soopVodUrl,
  umbFlagCode,
  umbPlayerLookupKey,
  type UmbTzMode,
} from "./umb-format";

const POLL_INTERVAL_MS = 15_000;
const SCHEDULE_SYNC_EVERY_N_POLLS = 4;
const PINNED_COUNTRIES = ["VN", "KR"] as const;

interface ResolvedWatchLink {
  href: string;
  isLiveBroadcast: boolean;
  viewers: number;
  label: string;
}

function resolveWatchLink(params: {
  liveId?: string;
  broadNo?: number;
  matchNo?: number | null;
  tableNo?: number;
  viewers?: number;
  streams: UmbLiveStream[];
  isLive: boolean;
}): ResolvedWatchLink | null {
  const { liveId = "", broadNo = 0, matchNo, tableNo = 0, viewers = 0, streams, isLive } = params;

  if (liveId && broadNo > 0) {
    const href = soopStreamUrl(liveId, broadNo);
    if (href) {
      const matched = streams.find((s) => s.broadNo === broadNo);
      return {
        href,
        isLiveBroadcast: true,
        viewers: matched?.viewers ?? viewers,
        label: "Watch live",
      };
    }
  }

  if (isLive && streams.length > 0) {
    const matched =
      (matchNo && matchNo > 0
        ? streams.find((s) => s.matchNo === matchNo && s.official) ??
          streams.find((s) => s.matchNo === matchNo)
        : undefined) ??
      (liveId
        ? streams.find((s) => s.official && s.liveId.toLowerCase() === liveId.toLowerCase()) ??
          streams.find((s) => s.liveId.toLowerCase() === liveId.toLowerCase())
        : undefined) ??
      (tableNo > 0
        ? streams.find((s) => s.official && s.tableNo === tableNo) ??
          streams.find((s) => s.official && s.liveId.toLowerCase() === `afbilliards${tableNo}`)
        : undefined);

    if (matched) {
      const href = soopStreamUrl(matched.liveId, matched.broadNo);
      if (href) {
        return {
          href,
          isLiveBroadcast: true,
          viewers: matched.viewers,
          label: "Watch live",
        };
      }
    }
  }

  if (liveId) {
    const href = soopStreamUrl(liveId, 0);
    if (href) {
      return {
        href,
        isLiveBroadcast: false,
        viewers: 0,
        label: isLive ? "SOOP channel" : `SOOP · ${liveId}`,
      };
    }
  }

  return null;
}

function TimeoutPips({ used }: { used: number }) {
  const clamped = Math.max(0, Math.min(2, used));
  return (
    <span
      className="inline-flex items-center gap-1"
      title={`Timeouts used: ${clamped} of 2`}
      aria-label={`Timeouts used: ${clamped} of 2`}
    >
      <span className="text-[10px] uppercase tracking-wider text-zinc-500">TO</span>
      {[0, 1].map((idx) => (
        <span
          key={idx}
          aria-hidden="true"
          className={cn(
            "inline-block size-1.5 rounded-full",
            idx < clamped ? "bg-amber-400" : "bg-zinc-700",
          )}
        />
      ))}
    </span>
  );
}

function LiveTableCard({
  table,
  mode,
  venueTimeZone,
  nowMs,
  activeGameNo,
  streams,
}: {
  table: UmbLiveTable;
  mode: UmbTzMode;
  venueTimeZone: string | null;
  nowMs: number | null;
  activeGameNo: number | null;
  streams: UmbLiveStream[];
}) {
  const isPaused = table.status === "paused";
  const isPlaying = table.status === "playing";
  const isScheduled = table.status === "scheduled";
  const isActive = isPlaying || isPaused;
  const p1 = table.players[0];
  const p2 = table.players[1];
  const kickoffDate = parseUmbKickoffDate(table.kickoffIso, null);
  const countdown = isScheduled && kickoffDate && nowMs ? formatUmbCountdown(kickoffDate, nowMs) : null;
  const venueBadge =
    venueTimeZone && venueTimeZone !== "Asia/Seoul"
      ? shortZoneBadge("venue", true, venueTimeZone)
      : "venue";
  const gameNo = table.gameNo ?? activeGameNo;
  const matchDetailHref =
    table.matchNo && table.matchNo > 0
      ? `/umb/matches/${table.matchNo}${gameNo ? `?game=${gameNo}` : ""}`
      : null;
  const watchLink = resolveWatchLink({
    liveId: table.liveId,
    broadNo: table.broadNo,
    matchNo: table.matchNo,
    tableNo: table.tableNo,
    viewers: table.viewers,
    streams,
    isLive: isActive,
  });
  const hasRichStats =
    table.source !== "soop" ||
    table.innings > 0 ||
    Boolean(p1?.average !== null || p2?.average !== null || (p1?.highRun ?? 0) > 0 || (p2?.highRun ?? 0) > 0);

  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border bg-zinc-900/80 transition-colors",
        isPaused
          ? "border-amber-500/40"
          : isPlaying
            ? "border-zinc-700/90"
            : "border-zinc-800/90",
      )}
      aria-label={`Table ${table.tableNo}`}
    >
      <header className="flex items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-xs font-semibold text-white">T{table.tableNo}</span>
          {table.roundLabel && (
            <span className="truncate text-[11px] font-medium text-zinc-400">{table.roundLabel}</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {table.kickoffIso ? (
            <UmbKickoffTime
              kickoffIso={table.kickoffIso}
              venueTimeZone={venueTimeZone}
              mode={mode}
              className="text-[11px] text-zinc-400"
            />
          ) : table.kickoff ? (
            <span className="font-mono text-[11px] tabular-nums text-zinc-500">
              {table.kickoff} {venueBadge}
            </span>
          ) : null}

          {!isScheduled && table.innings > 0 && (
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10.5px] font-medium tabular-nums text-zinc-300">
              Inn {table.innings}
            </span>
          )}

          {isPaused ? (
            <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-amber-300">
              <PauseCircle className="size-3" aria-hidden="true" />
              Break
            </span>
          ) : isPlaying ? (
            <span className="inline-flex items-center gap-1 rounded border border-red-500/35 bg-red-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-red-400">
              <span className="size-1.5 rounded-full bg-red-400" aria-hidden="true" />
              Live
            </span>
          ) : isScheduled ? (
            <span className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800/90 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-zinc-300">
              <Clock className="size-2.5" aria-hidden="true" />
              {countdown ?? "Scheduled"}
            </span>
          ) : null}
        </div>
      </header>

      <div className="divide-y divide-zinc-800/80">
        {[p1, p2].map((player, idx) => {
          if (!player) return null;
          const active = player.isCurrent && isPlaying;
          return (
            <div
              key={`${table.tableNo}-${idx}-${player.id ?? player.name}`}
              className={cn(
                "px-3.5 py-3 transition-colors",
                active ? "bg-emerald-500/[0.08]" : "bg-transparent",
              )}
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      "inline-block size-2.5 shrink-0 rounded-full",
                      active
                        ? "bg-emerald-400 ring-2 ring-emerald-400/35"
                        : isScheduled
                          ? "border border-zinc-700 bg-zinc-800"
                          : idx === 0
                            ? "border border-zinc-500 bg-zinc-200/80"
                            : "bg-red-500/75",
                    )}
                    title={
                      active
                        ? "At the table"
                        : isScheduled
                          ? "Pre-session table assignment"
                          : idx === 0
                            ? "White cue ball"
                            : "Yellow cue ball"
                    }
                    aria-hidden="true"
                  />
                  {player.playerNo && player.playerNo > 0 ? (
                    <Link
                      href={`/umb/players/${player.playerNo}`}
                      prefetch={false}
                      className="group flex min-w-0 items-center gap-2 hover:no-underline"
                      title={player.name}
                    >
                      <UmbPlayerAvatar
                        photoUrl={player.photoUrl}
                        name={player.name || "TBD"}
                        size="xs"
                        className="border-zinc-700 bg-zinc-800 text-zinc-300"
                      />
                      {player.nationality && <UmbCountryFlag code={player.nationality} />}
                      <span
                        className={cn(
                          "break-words text-sm leading-snug group-hover:text-white group-hover:underline",
                          active ? "font-semibold text-white" : "font-medium text-zinc-200",
                        )}
                      >
                        {player.name || "TBD"}
                      </span>
                    </Link>
                  ) : (
                    <>
                      <UmbPlayerAvatar
                        photoUrl={player.photoUrl}
                        name={player.name || "TBD"}
                        size="xs"
                        className="border-zinc-700 bg-zinc-800 text-zinc-300"
                      />
                      {player.nationality && <UmbCountryFlag code={player.nationality} />}
                      <span
                        className={cn(
                          "break-words text-sm leading-snug",
                          active ? "font-semibold text-white" : "font-medium text-zinc-200",
                        )}
                        title={player.name}
                      >
                        {player.name || "TBD"}
                      </span>
                    </>
                  )}
                  {active && (
                    <svg
                      viewBox="0 0 8 10"
                      className="h-2.5 w-2 shrink-0 fill-amber-400"
                      aria-label="Currently at the table"
                    >
                      <title>{`Currently at the table (Inning ${table.innings || 1})`}</title>
                      <polygon points="8,0 0,5 8,10" />
                    </svg>
                  )}
                  {!isScheduled && player.currentRun > 0 && (
                    <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-300">
                      +{player.currentRun}
                    </span>
                  )}
                </div>
                {isScheduled ? (
                  <span className="font-mono text-xs text-zinc-500">—</span>
                ) : (
                  <span
                    className={cn(
                      "font-mono text-2xl font-bold leading-none tabular-nums",
                      active ? "text-white" : "text-zinc-200",
                    )}
                  >
                    {player.score}
                  </span>
                )}
              </div>

              {!isScheduled && hasRichStats && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-4 font-mono text-[11px] tabular-nums text-zinc-400">
                  <div className="flex items-center gap-3">
                    <span>
                      <span className="text-zinc-500">AVG</span> {formatAvg(player.average)}
                    </span>
                    <span>
                      <span className="text-zinc-500">HR</span> {player.highRun}
                    </span>
                  </div>
                  <TimeoutPips used={player.timeoutsUsed} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {isScheduled && (
        <div className="border-t border-zinc-800/80 bg-zinc-900/50 px-3.5 py-1.5 text-[11px] text-zinc-500">
          Pre-session assignment · live scoring starts at kickoff
        </div>
      )}

      {(watchLink || matchDetailHref) && (
        <footer className="mt-auto flex items-center justify-between gap-2 border-t border-zinc-800/80 bg-zinc-900/70 px-3.5 py-2 text-[11px]">
          {watchLink ? (
            <a
              href={watchLink.href}
              target="_blank"
              rel="noreferrer noopener"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-semibold transition-colors hover:no-underline",
                watchLink.isLiveBroadcast
                  ? "border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25 hover:text-red-200"
                  : "border-zinc-700 bg-zinc-800/80 text-zinc-300 hover:bg-zinc-800 hover:text-white",
              )}
            >
              <Tv className="size-3 shrink-0" aria-hidden="true" />
              <span>{watchLink.label}</span>
              {watchLink.viewers > 0 && (
                <span className="font-mono text-[10px] opacity-85">
                  · {grouped(watchLink.viewers)}
                </span>
              )}
              <ExternalLink className="size-2.5 shrink-0 opacity-75" aria-hidden="true" />
            </a>
          ) : (
            <span className="font-mono text-[10.5px] text-zinc-500">
              {table.source === "soop" ? "Live via SOOP" : "Cuesco live"}
            </span>
          )}

          {matchDetailHref && (
            <Link
              href={matchDetailHref}
              prefetch={false}
              className="inline-flex items-center gap-1 font-medium text-zinc-300 transition-colors hover:text-white hover:underline"
            >
              <span>Match detail</span>
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          )}
        </footer>
      )}
    </article>
  );
}

type StatusFilter = "all" | "live" | "scheduled" | "finished";

export function UmbLiveBoard({
  initial,
  pbaCodeByPlayerKey,
}: {
  initial: UmbLiveFeed;
  pbaCodeByPlayerKey: Record<string, string>;
}) {
  const [feed, setFeed] = useState<UmbLiveFeed>(initial);
  const [refreshing, setRefreshing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [countryFilter, setCountryFilter] = useState<string>("ALL");
  const [selectedDay, setSelectedDay] = useState<string>("auto");
  const [compactGrid, setCompactGrid] = useState<boolean>(true);

  const pollCountRef = useRef<number>(0);
  const consecutiveEmptyTablesRef = useRef<number>(0);
  const lastSyncAtRef = useRef<number>(Date.parse(initial.fetchedAt || "") || 0);
  const lastLiveSigRef = useRef<string>(
    initial.tables
      .filter(isLiveTableActive)
      .map((t) => `${t.tableNo}:${t.matchNo ?? 0}`)
      .sort()
      .join(","),
  );
  const lastZonedDayRef = useRef<string | null>(null);

  useEffect(() => {
    setFeed(initial);
    lastSyncAtRef.current = Date.parse(initial.fetchedAt || "") || Date.now();
  }, [initial]);

  const activeTournament = feed.activeTournament;
  const venueTimeZone = activeTournament?.venueTimeZone ?? null;
  const { mode, setMode, hydrated, targetTimeZone } = useUmbTzMode(venueTimeZone);

  const fetchFeed = useCallback(
    async (opts?: { fresh?: boolean; includeSchedule?: boolean }) => {
      const fresh = opts?.fresh === true;
      const includeSchedule = opts?.includeSchedule ?? fresh;
      setRefreshing(true);
      try {
        const params = new URLSearchParams();
        if (!includeSchedule) params.set("mode", "poll");
        if (fresh) params.set("fresh", "1");
        const qs = params.toString();
        const url = qs ? `/api/umb/live?${qs}` : "/api/umb/live";
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const next = (await res.json()) as Partial<UmbLiveFeed>;

        let shouldSyncSchedule = false;
        setFeed((prev) => {
          if (next.reachable === false && prev.tables.length > 0) {
            return { ...prev, reachable: false };
          }

          let nextTables = Array.isArray(next.tables) ? next.tables : prev.tables;
          const prevHadActive = prev.tables.some(isLiveTableActive);
          const nextHasActive = nextTables.some(isLiveTableActive);
          if (!fresh && !includeSchedule && prevHadActive && !nextHasActive) {
            consecutiveEmptyTablesRef.current += 1;
            if (consecutiveEmptyTablesRef.current < 2) {
              nextTables = prev.tables;
            }
          } else {
            consecutiveEmptyTablesRef.current = 0;
          }

          const nextSig = nextTables
            .filter(isLiveTableActive)
            .map((t) => `${t.tableNo}:${t.matchNo ?? 0}`)
            .sort()
            .join(",");
          if (!includeSchedule && nextSig !== lastLiveSigRef.current) {
            shouldSyncSchedule = true;
          }
          lastLiveSigRef.current = nextSig;

          let nextStreams = Array.isArray(next.streams) ? next.streams : prev.streams;
          if (!fresh && prev.streams.length > 0 && nextStreams.length === 0 && nextHasActive) {
            nextStreams = prev.streams;
          }

          return {
            ...prev,
            reachable: next.reachable ?? prev.reachable,
            fetchedAt: next.fetchedAt ?? prev.fetchedAt,
            activeTournament:
              next.activeTournament !== undefined ? next.activeTournament : prev.activeTournament,
            tables: nextTables,
            streams: nextStreams,
            todayMatches:
              Array.isArray(next.todayMatches) && next.todayMatches.length > 0
                ? next.todayMatches
                : prev.todayMatches,
            scheduleMatches:
              Array.isArray(next.scheduleMatches) && next.scheduleMatches.length > 0
                ? next.scheduleMatches
                : prev.scheduleMatches,
          };
        });
        setElapsedSec(0);
        lastSyncAtRef.current = Date.now();

        if (shouldSyncSchedule) {
          void fetch("/api/umb/live", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .then((full: Partial<UmbLiveFeed> | null) => {
              if (!full || !Array.isArray(full.scheduleMatches) || full.scheduleMatches.length === 0) {
                return;
              }
              setFeed((prev) => ({
                ...prev,
                fetchedAt: full.fetchedAt ?? prev.fetchedAt,
                scheduleMatches: full.scheduleMatches!,
                todayMatches:
                  Array.isArray(full.todayMatches) && full.todayMatches.length > 0
                    ? full.todayMatches
                    : prev.todayMatches,
              }));
            })
            .catch(() => {});
        }
      } catch {
        setFeed((prev) => ({ ...prev, reachable: false }));
      } finally {
        setRefreshing(false);
      }
    },
    [],
  );

  // Immediately hydrate fresh data if the initial payload is stale (e.g. bfcache / tab restore),
  // refresh immediately whenever the user returns to the tab, and poll every 15s (full schedule every ~60s).
  useEffect(() => {
    const now = Date.now();
    setNowMs(now);
    const initialAgeMs = now - Date.parse(initial.fetchedAt || "");
    if (!Number.isFinite(initialAgeMs) || initialAgeMs > 5_000) {
      void fetchFeed({ fresh: true, includeSchedule: true });
    }

    const syncOnReturn = () => {
      if (Date.now() - lastSyncAtRef.current < 5_000) return;
      void fetchFeed({ fresh: true, includeSchedule: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncOnReturn();
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) void fetchFeed({ fresh: true, includeSchedule: true });
    };
    const onFocus = () => {
      if (Date.now() - lastSyncAtRef.current > 10_000) {
        void fetchFeed({ fresh: true, includeSchedule: true });
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onFocus);

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      pollCountRef.current += 1;
      const includeSchedule = pollCountRef.current % SCHEDULE_SYNC_EVERY_N_POLLS === 0;
      void fetchFeed({ includeSchedule });
    }, POLL_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchFeed, initial.fetchedAt]);

  useEffect(() => {
    const tick = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(tick);
  }, [feed.fetchedAt]);

  const activeTables = useMemo(
    () => feed.tables.filter(isLiveTableActive),
    [feed.tables],
  );
  const scheduledTables = useMemo(
    () => feed.tables.filter((t) => t.status === "scheduled"),
    [feed.tables],
  );

  const activeTableByMatchNo = useMemo(() => {
    const map = new Map<number, UmbLiveTable>();
    for (const t of activeTables) {
      if (t.matchNo && t.matchNo > 0) map.set(t.matchNo, t);
    }
    return map;
  }, [activeTables]);

  const activeTableByTableNo = useMemo(() => {
    const map = new Map<number, UmbLiveTable>();
    for (const t of activeTables) {
      if (t.tableNo > 0) map.set(t.tableNo, t);
    }
    return map;
  }, [activeTables]);

  const earliestScheduledKickoff = useMemo(() => {
    let best: Date | null = null;
    for (const t of scheduledTables) {
      const dt = parseUmbKickoffDate(t.kickoffIso, null);
      if (dt && (!best || dt.getTime() < best.getTime())) best = dt;
    }
    return best;
  }, [scheduledTables]);

  const officialStreams = useMemo(
    () =>
      [...feed.streams].sort((a, b) => {
        if (a.official !== b.official) return a.official ? -1 : 1;
        return b.viewers - a.viewers;
      }),
    [feed.streams],
  );

  // Use full active-tournament scheduleMatches (falls back to todayMatches when empty),
  // overlaid with live Cuesco table scores/averages so the schedule never drifts or shows stale live rows.
  const rawSchedulePool = useMemo(
    () => (feed.scheduleMatches && feed.scheduleMatches.length > 0 ? feed.scheduleMatches : feed.todayMatches),
    [feed.scheduleMatches, feed.todayMatches],
  );

  const schedulePool = useMemo(() => {
    if (activeTables.length === 0) return rawSchedulePool;
    return rawSchedulePool.map((m) => {
      const liveTable = activeTableByMatchNo.get(m.matchNo);
      if (liveTable) {
        return {
          ...m,
          status: isMatchFinished(m) ? m.status : "PLAYING",
          liveId: liveTable.liveId || m.liveId,
          broadNo: liveTable.broadNo && liveTable.broadNo > 0 ? liveTable.broadNo : m.broadNo,
          players: m.players.map((p, idx) => {
            const tp =
              (p.playerNo > 0
                ? liveTable.players.find((x) => x.playerNo === p.playerNo)
                : undefined) ?? liveTable.players[idx];
            if (!tp) return p;
            return {
              ...p,
              score: tp.score,
              innings: liveTable.innings > 0 ? liveTable.innings : p.innings,
              average: tp.average ?? p.average,
              highRun1: Math.max(tp.highRun, p.highRun1),
            };
          }),
        };
      }
      // If a different active match is currently occupying this table, don't let stale schedule data show an older match as Live.
      if (isMatchLive(m) && m.tableNo > 0) {
        const currentOnTable = activeTableByTableNo.get(m.tableNo);
        if (currentOnTable?.matchNo && currentOnTable.matchNo !== m.matchNo) {
          return { ...m, status: "FINISHED" };
        }
      }
      return m;
    });
  }, [rawSchedulePool, activeTables.length, activeTableByMatchNo, activeTableByTableNo]);

  const zonedToday = useMemo(() => {
    const ref = nowMs ? new Date(nowMs) : new Date();
    const today = formatInstantInTimeZone(ref, targetTimeZone).isoDay;
    return {
      today,
      tomorrow: shiftCalendarDay(today, 1),
      yesterday: shiftCalendarDay(today, -1),
    };
  }, [nowMs, targetTimeZone]);

  // If the tab stays open across local midnight, refresh the full schedule automatically.
  useEffect(() => {
    if (!hydrated) return;
    if (lastZonedDayRef.current && lastZonedDayRef.current !== zonedToday.today) {
      void fetchFeed({ includeSchedule: true });
    }
    lastZonedDayRef.current = zonedToday.today;
  }, [hydrated, zonedToday.today, fetchFeed]);

  const matchDayByNo = useMemo(() => {
    const map = new Map<number, string>();
    for (const m of schedulePool) {
      const dt = parseUmbKickoffDate(m.kickoffIso, m.datetime);
      map.set(m.matchNo, dt ? formatInstantInTimeZone(dt, targetTimeZone).isoDay : "tba");
    }
    return map;
  }, [schedulePool, targetTimeZone]);

  const countryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of schedulePool) {
      const seen = new Set<string>();
      for (const p of m.players) {
        if (isPlayerTbd(p)) continue;
        const iso2 = umbFlagCode(p.nationality);
        if (!iso2 || seen.has(iso2)) continue;
        seen.add(iso2);
        counts.set(iso2, (counts.get(iso2) ?? 0) + 1);
      }
    }
    return counts;
  }, [schedulePool]);

  const secondaryCountries = useMemo(
    () =>
      [...countryCounts.entries()]
        .filter(([code]) => !PINNED_COUNTRIES.includes(code as (typeof PINNED_COUNTRIES)[number]))
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 6),
    [countryCounts],
  );

  const countryFilteredPool = useMemo(() => {
    if (countryFilter === "ALL") return schedulePool;
    return schedulePool.filter((m) =>
      m.players.some((p) => !isPlayerTbd(p) && umbFlagCode(p.nationality) === countryFilter),
    );
  }, [schedulePool, countryFilter]);

  const dayTabs = useMemo(() => {
    const allDays = new Set<string>();
    for (const m of schedulePool) {
      const d = matchDayByNo.get(m.matchNo);
      if (d && d !== "tba") allDays.add(d);
    }
    const countsByDay = new Map<string, number>();
    const liveByDay = new Map<string, number>();
    for (const m of countryFilteredPool) {
      const d = matchDayByNo.get(m.matchNo) ?? "tba";
      countsByDay.set(d, (countsByDay.get(d) ?? 0) + 1);
      if (isMatchLive(m)) {
        liveByDay.set(d, (liveByDay.get(d) ?? 0) + 1);
      }
    }
    return [...allDays]
      .sort()
      .map((isoDay) => ({
        isoDay,
        count: countsByDay.get(isoDay) ?? 0,
        liveCount: liveByDay.get(isoDay) ?? 0,
        header: formatZonedDayHeader(
          isoDay,
          zonedToday.today,
          zonedToday.tomorrow,
          zonedToday.yesterday,
        ),
      }));
  }, [schedulePool, countryFilteredPool, matchDayByNo, zonedToday]);

  // Smart default day: Today if it has live matches, else any day with live matches,
  // else Today if it has matches, else earliest upcoming day >= today, else "all".
  const defaultDay = useMemo(() => {
    const todayLive = dayTabs.find((d) => d.isoDay === zonedToday.today && d.liveCount > 0);
    if (todayLive) return todayLive.isoDay;
    const anyLive = dayTabs.find((d) => d.liveCount > 0);
    if (anyLive) return anyLive.isoDay;
    const todayTab = dayTabs.find((d) => d.isoDay === zonedToday.today && d.count > 0);
    if (todayTab) return todayTab.isoDay;
    const nextUpcoming = dayTabs.find((d) => d.isoDay >= zonedToday.today && d.count > 0);
    if (nextUpcoming) return nextUpcoming.isoDay;
    return "all";
  }, [dayTabs, zonedToday.today]);

  const effectiveDay =
    selectedDay === "auto"
      ? defaultDay
      : selectedDay === "all" || dayTabs.some((d) => d.isoDay === selectedDay)
        ? selectedDay
        : defaultDay;

  const dayScopedMatches = useMemo(() => {
    if (effectiveDay === "all") return countryFilteredPool;
    return countryFilteredPool.filter((m) => matchDayByNo.get(m.matchNo) === effectiveDay);
  }, [countryFilteredPool, effectiveDay, matchDayByNo]);

  const statusCounts = useMemo(() => {
    let live = 0;
    let finished = 0;
    let scheduled = 0;
    for (const m of dayScopedMatches) {
      if (isMatchLive(m)) live += 1;
      else if (isMatchFinished(m)) finished += 1;
      else scheduled += 1;
    }
    return { all: dayScopedMatches.length, live, finished, scheduled };
  }, [dayScopedMatches]);

  const filteredMatches = useMemo(() => {
    const list =
      statusFilter === "all"
        ? dayScopedMatches
        : statusFilter === "live"
          ? dayScopedMatches.filter(isMatchLive)
          : statusFilter === "finished"
            ? dayScopedMatches.filter(isMatchFinished)
            : dayScopedMatches.filter((m) => !isMatchLive(m) && !isMatchFinished(m));
    return [...list].sort(compareUmbMatchesSchedule);
  }, [dayScopedMatches, statusFilter]);

  const syncedLabel =
    elapsedSec < 60 ? `Synced ${elapsedSec}s ago` : `Synced ${Math.floor(elapsedSec / 60)}m ago`;
  const activeTzBadge = shortZoneBadge(mode, hydrated, venueTimeZone);
  const fullScheduleHref =
    countryFilter !== "ALL"
      ? `/umb/schedule?country=${encodeURIComponent(countryFilter)}`
      : "/umb/schedule";

  return (
    <div>
      {/* Consistent UMB sub-navigation strip */}
      <div className="border-b border-border bg-card">
        <div className="wrap flex flex-wrap items-center justify-between gap-3 py-3">
          <UmbSubnav active="live" liveCount={activeTables.length} />
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={fullScheduleHref}
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--pba)] hover:underline"
            >
              <Users className="size-3.5" aria-hidden="true" />
              <span>Country Schedule</span>
            </Link>
            {activeTournament && (
              <Link
                href={`/umb/tournaments/${activeTournament.gameNo}`}
                prefetch={false}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
              >
                <span>Tournament Centre</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Dark Arena Hero matching PBA LiveArena */}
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
                  <span className="font-mono text-[11px] tabular-nums text-zinc-400" suppressHydrationWarning>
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

      {/* Main 2-column content: Timezone-Bucketed Schedule + SOOP Streams sidebar */}
      <div className="wrap py-6 pb-12">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px]">
          <div id="today" className="min-w-0 space-y-5">
            <Card className="overflow-hidden" aria-label="UMB match schedule">
              <div className="space-y-3 border-b border-border bg-secondary/25 px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold tracking-tight text-foreground">
                      Match Schedule
                    </h2>
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {filteredMatches.length}
                      {effectiveDay !== "all" || countryFilter !== "ALL"
                        ? ` of ${schedulePool.length}`
                        : ""}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground" suppressHydrationWarning>
                      · {activeTzBadge}
                    </span>
                  </div>

                  <Link
                    href={fullScheduleHref}
                    prefetch={false}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--pba)] hover:underline"
                  >
                    <span>Full Country &amp; Player Schedule</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {/* Day Strip bucketed in selected timezone */}
                {dayTabs.length > 0 && (
                  <div
                    className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
                    role="tablist"
                    aria-label="Filter schedule by day"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveDay === "all"}
                      onClick={() => setSelectedDay("all")}
                      className={cn(
                        "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px]",
                        effectiveDay === "all"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span>All days</span>
                      <span className="font-mono text-[10px]">
                        {countryFilteredPool.length}
                      </span>
                    </button>
                    {dayTabs.map((d) => {
                      const active = effectiveDay === d.isoDay;
                      return (
                        <button
                          key={d.isoDay}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedDay(d.isoDay)}
                          className={cn(
                            "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px]",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : d.count === 0
                                ? "border-border/60 bg-secondary/30 text-muted-foreground/60"
                                : "border-border bg-card text-foreground hover:bg-accent/50",
                          )}
                          suppressHydrationWarning
                        >
                          {(d.isoDay === zonedToday.today || d.liveCount > 0) && (
                            <span
                              aria-hidden="true"
                              className={cn(
                                "size-1.5 rounded-full",
                                d.liveCount > 0
                                  ? "bg-red-500 ring-2 ring-red-500/30"
                                  : active
                                    ? "bg-red-400"
                                    : "bg-red-500",
                              )}
                            />
                          )}
                          <span>{d.header.shortLabel}</span>
                          <span className="font-mono text-[10px]">{d.count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Country Quick-Filter Chips + Status Filter */}
                {schedulePool.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
                      role="group"
                      aria-label="Filter matches by country"
                    >
                      <button
                        type="button"
                        onClick={() => setCountryFilter("ALL")}
                        aria-pressed={countryFilter === "ALL"}
                        className={cn(
                          "inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[26px]",
                          countryFilter === "ALL"
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-muted-foreground hover:text-foreground",
                        )}
                      >
                        All nations
                      </button>

                      {PINNED_COUNTRIES.map((code) => {
                        const count = countryCounts.get(code) ?? 0;
                        const active = countryFilter === code;
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => setCountryFilter(active ? "ALL" : code)}
                            aria-pressed={active}
                            className={cn(
                              "inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-xs font-semibold transition-colors sm:min-h-[26px]",
                              active
                                ? "border-blue-600 bg-blue-600 text-white"
                                : "border-[var(--pba)]/35 bg-[var(--pba)]/8 text-foreground hover:bg-[var(--pba)]/15",
                            )}
                          >
                            <UmbCountryFlag code={code} />
                            <span>{code}</span>
                            <span className="font-mono text-[10px] opacity-80">{count}</span>
                          </button>
                        );
                      })}

                      {secondaryCountries.map(([code, count]) => {
                        const active = countryFilter === code;
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => setCountryFilter(active ? "ALL" : code)}
                            aria-pressed={active}
                            className={cn(
                              "inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[26px]",
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <UmbCountryFlag code={code} />
                            <span className="font-mono text-[10.5px]">{code}</span>
                            <span className="font-mono text-[10px] opacity-70">{count}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1" role="group" aria-label="Filter by status">
                      {(
                        [
                          { id: "all", label: "All", count: statusCounts.all },
                          { id: "live", label: "Live", count: statusCounts.live },
                          { id: "scheduled", label: "Upcoming", count: statusCounts.scheduled },
                          { id: "finished", label: "Final", count: statusCounts.finished },
                        ] as const
                      )
                        .filter((opt) => opt.id === "all" || opt.count > 0)
                        .map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setStatusFilter(opt.id)}
                            aria-pressed={statusFilter === opt.id}
                            className={cn(
                              "inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors sm:min-h-[26px]",
                              statusFilter === opt.id
                                ? "bg-foreground text-background"
                                : "bg-secondary text-muted-foreground hover:text-foreground",
                            )}
                          >
                            <span>{opt.label}</span>
                            <span className="font-mono text-[10px] opacity-75">{opt.count}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {filteredMatches.length === 0 ? (
                <div className="p-5">
                  <EmptyState
                    title={
                      schedulePool.length === 0
                        ? "No matches scheduled right now"
                        : countryFilter !== "ALL"
                          ? `No ${federationLabel(countryFilter)} matches on this day`
                          : "No matches in this filter"
                    }
                    description={
                      schedulePool.length === 0
                        ? "Browse completed World Cups and World Championships on the UMB Overview page."
                        : "Switch to All days or clear the country/status filter to see the full tournament schedule."
                    }
                    action={
                      schedulePool.length === 0 ? (
                        <Link
                          href="/umb"
                          prefetch={false}
                          className="mt-1 inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent hover:no-underline"
                        >
                          UMB Overview
                        </Link>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setStatusFilter("all");
                            setCountryFilter("ALL");
                            setSelectedDay("all");
                          }}
                        >
                          Show all tournament matches
                        </Button>
                      )
                    }
                  />
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {filteredMatches.map((match) => (
                    <ScheduleMatchListItem
                      key={match.matchNo}
                      match={match}
                      mode={mode}
                      venueTimeZone={venueTimeZone}
                      showDate={effectiveDay === "all"}
                      referenceDay={effectiveDay !== "all" ? effectiveDay : undefined}
                      highlightCountry={countryFilter}
                      pbaCodeByPlayerKey={pbaCodeByPlayerKey}
                      nowMs={nowMs}
                      liveTable={activeTableByMatchNo.get(match.matchNo) ?? null}
                      streams={officialStreams}
                      activeGameNo={activeTournament?.gameNo ?? null}
                    />
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <aside className="min-w-0 space-y-5">
            {/* Official SOOP Streams */}
            <Card className="overflow-hidden" aria-label="SOOP live streams">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Tv className="size-4 text-muted-foreground" aria-hidden="true" />
                  <h2 className="text-sm font-semibold tracking-tight text-foreground">SOOP Live Streams</h2>
                </div>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {officialStreams.length}
                </span>
              </div>

              {officialStreams.length === 0 ? (
                <div className="px-4 py-5 text-xs leading-relaxed text-muted-foreground">
                  No active SOOP Billiards broadcasts detected right now. Official UMB World Cup streams appear here automatically during tournament play.
                </div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {officialStreams.slice(0, 8).map((stream) => {
                    const href = soopStreamUrl(stream.liveId, stream.broadNo);
                    const inner = (
                      <div className="flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-accent/50">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {stream.official && <LiveChip label="Official" />}
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {stream.liveId}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-foreground">
                            {stream.title || "UMB Live Broadcast"}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-muted-foreground">
                            <Eye className="size-3" aria-hidden="true" />
                            {grouped(stream.viewers)}
                          </span>
                          <ExternalLink className="size-3 text-muted-foreground" aria-hidden="true" />
                        </div>
                      </div>
                    );
                    return (
                      <li key={`${stream.broadNo}-${stream.liveId}`}>
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="block hover:no-underline"
                          >
                            {inner}
                          </a>
                        ) : (
                          inner
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            {/* Active Tournament Spotlight Card */}
            {activeTournament && (
              <Card className="overflow-hidden" aria-label="Active tournament">
                <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
                  <h2 className="text-sm font-semibold tracking-tight text-foreground">Current Stop</h2>
                  <LiveChip label="In play" />
                </div>
                <div className="p-4">
                  <div className="flex items-start gap-3">
                    <UmbEventLogo
                      logoUrl={activeTournament.logoUrl}
                      title={activeTournament.titleEn}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/umb/tournaments/${activeTournament.gameNo}`}
                        prefetch={false}
                        className="text-sm font-semibold leading-snug text-foreground hover:text-[var(--pba)] hover:underline"
                      >
                        {activeTournament.titleEn}
                      </Link>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                        {(activeTournament.cityEn || activeTournament.countryCode) && (
                          <span className="inline-flex items-center gap-1">
                            <UmbCountryFlag code={activeTournament.countryCode} />
                            <MapPin className="size-3" aria-hidden="true" />
                            <span>{activeTournament.cityEn || activeTournament.countryCode}</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Calendar className="size-3" aria-hidden="true" />
                          {formatUmbDateRange(activeTournament.startDate, activeTournament.endDate)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                    <Link
                      href={`/umb/schedule?gameNo=${activeTournament.gameNo}&country=VN`}
                      prefetch={false}
                      className="text-xs font-medium text-[var(--pba)] hover:underline"
                    >
                      VN Schedule →
                    </Link>
                    <Link
                      href={`/umb/tournaments/${activeTournament.gameNo}`}
                      prefetch={false}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:text-[var(--pba)] hover:underline"
                    >
                      Open draw
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </Card>
            )}

            {/* Compact UMB Rules Note */}
            <Card className="p-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                UMB Format Reference
              </h2>
              <dl className="mt-2.5 space-y-2 text-xs">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">Match distance</dt>
                  <dd className="font-mono font-medium text-foreground">30 / 40 / 50 pts</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">Scoring</dt>
                  <dd className="font-mono font-medium text-foreground">1 pt per carom</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">Shot clock</dt>
                  <dd className="font-mono font-medium text-foreground">40s · 2 timeouts</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted-foreground">Equalizing inning</dt>
                  <dd className="font-mono font-medium text-foreground">Group &amp; KO</dd>
                </div>
              </dl>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}

function ScheduleMatchListItem({
  match,
  mode,
  venueTimeZone,
  showDate,
  referenceDay,
  highlightCountry,
  pbaCodeByPlayerKey,
  nowMs,
  liveTable,
  streams,
  activeGameNo,
}: {
  match: UmbMatch;
  mode: UmbTzMode;
  venueTimeZone: string | null;
  showDate: boolean;
  referenceDay?: string;
  highlightCountry: string;
  pbaCodeByPlayerKey: Record<string, string>;
  nowMs: number | null;
  liveTable: UmbLiveTable | null;
  streams: UmbLiveStream[];
  activeGameNo: number | null;
}) {
  const p1 = match.players[0];
  const p2 = match.players[1];
  const live = isMatchLive(match) || Boolean(liveTable);
  const finished = isMatchFinished(match) && !liveTable;
  const stage = describeUmbStage(match.stageType, match.stageName);
  const vodHref = soopVodUrl(match.replayNo);
  const highlightHref = soopVodUrl(match.highlightNo);
  const p1Won = finished && p1?.result === "WIN";
  const p2Won = finished && p2?.result === "WIN";
  const hasShootout = (p1?.extScore ?? 0) > 0 || (p2?.extScore ?? 0) > 0;
  const kickoffDate = parseUmbKickoffDate(match.kickoffIso, match.datetime);
  const countdown =
    !live && !finished && kickoffDate && nowMs ? formatUmbCountdown(kickoffDate, nowMs) : null;
  const gameNo = match.gameNo > 0 ? match.gameNo : activeGameNo;
  const hasNamedPlayer = !isPlayerTbd(p1) || !isPlayerTbd(p2);
  const matchDetailHref =
    match.matchNo > 0 && (match.hasRecord || live || finished || hasNamedPlayer)
      ? `/umb/matches/${match.matchNo}${gameNo ? `?game=${gameNo}` : ""}`
      : null;
  const watchLink = live
    ? resolveWatchLink({
        liveId: liveTable?.liveId || match.liveId,
        broadNo: liveTable?.broadNo || match.broadNo,
        matchNo: match.matchNo,
        tableNo: match.tableNo,
        viewers: liveTable?.viewers ?? match.viewers,
        streams,
        isLive: true,
      })
    : null;

  return (
    <li className="px-4 py-3 transition-colors hover:bg-accent/40 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-1.5">
          {live ? (
            <LiveChip label={liveTable?.status === "paused" ? "Break" : "Live"} />
          ) : finished ? (
            <Chip tone="neutral">FT</Chip>
          ) : (
            <UmbKickoffTime
              kickoffIso={match.kickoffIso}
              datetime={match.datetime}
              venueTimeZone={venueTimeZone}
              mode={mode}
              showDate={showDate}
              referenceDay={referenceDay}
              className="font-semibold text-foreground"
            />
          )}
          {countdown && <Chip tone="amber">{countdown}</Chip>}
          <Chip tone="carom">{stage.label}</Chip>
          {match.groupName && (
            <span className="font-mono text-[11px] text-muted-foreground">Grp {match.groupName}</span>
          )}
          {match.tableNo > 0 && (
            <span className="font-mono text-[11px] text-muted-foreground">· T{match.tableNo}</span>
          )}
          {live && liveTable && liveTable.innings > 0 && (
            <span className="font-mono text-[11px] text-muted-foreground">
              · Inn {liveTable.innings}
            </span>
          )}
          {hasShootout && <Chip tone="amber">SO</Chip>}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {watchLink && (
            <a
              href={watchLink.href}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 rounded border border-red-500/35 bg-red-500/10 px-2 py-0.5 font-semibold text-red-700 transition-colors hover:bg-red-500/20 hover:no-underline dark:text-red-400"
            >
              <Tv className="size-3" aria-hidden="true" />
              <span>{watchLink.label}</span>
              {watchLink.viewers > 0 && (
                <span className="font-mono text-[10px] opacity-80">
                  {grouped(watchLink.viewers)}
                </span>
              )}
              <ExternalLink className="size-2.5 opacity-75" aria-hidden="true" />
            </a>
          )}
          {matchDetailHref && (
            <Link
              href={matchDetailHref}
              prefetch={false}
              className="inline-flex items-center gap-1 font-medium text-[var(--pba)] hover:underline"
            >
              {match.hasRecord ? "Scorecard" : live ? "Match detail" : "Details"}
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          )}
          {vodHref && (
            <a
              href={vodHref}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground hover:underline"
            >
              <PlayCircle className="size-3" aria-hidden="true" />
              VOD
            </a>
          )}
          {highlightHref && !vodHref && (
            <a
              href={highlightHref}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground hover:underline"
            >
              <Film className="size-3" aria-hidden="true" />
              Highlights
            </a>
          )}
        </div>
      </div>

      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-4">
        {[
          { player: p1, won: p1Won, otherWon: p2Won },
          { player: p2, won: p2Won, otherWon: p1Won },
        ].map((side, idx) => {
          const pl = side.player;
          const tbd = isPlayerTbd(pl);
          const iso2 = pl && !tbd ? umbFlagCode(pl.nationality) : "";
          const highlighted = highlightCountry !== "ALL" && iso2 === highlightCountry;
          const pbaCode = pl && !tbd ? pbaCodeByPlayerKey[umbPlayerLookupKey(pl)] : undefined;
          const name = formatUmbPlayerName(pl);

          return (
            <div
              key={`${match.matchNo}-${idx}`}
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg border px-3 py-2",
                highlighted
                  ? "border-[var(--pba)]/45 bg-[var(--pba)]/6"
                  : "border-border/60 bg-secondary/25",
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                {tbd ? (
                  <span className="inline-flex items-center gap-1.5 text-xs italic text-muted-foreground">
                    <span className="rounded border border-dashed border-border px-1.5 py-px font-mono text-[10px] not-italic">
                      TBD
                    </span>
                    <span>Qualifier</span>
                  </span>
                ) : (
                  <>
                    {pl!.playerNo > 0 ? (
                      <Link
                        href={`/umb/players/${pl!.playerNo}`}
                        prefetch={false}
                        className="group flex min-w-0 items-center gap-2 hover:no-underline"
                        title={name}
                      >
                        <UmbPlayerAvatar photoUrl={pl!.photoUrl} name={name} size="xs" />
                        <UmbCountryFlag code={pl!.nationality} />
                        <span
                          className={cn(
                            "truncate text-[13px] group-hover:text-[var(--pba)] group-hover:underline",
                            side.won || highlighted
                              ? "font-semibold text-foreground"
                              : side.otherWon
                                ? "font-normal text-muted-foreground"
                                : "font-medium text-foreground",
                          )}
                        >
                          {name}
                        </span>
                      </Link>
                    ) : (
                      <>
                        <UmbPlayerAvatar photoUrl={pl!.photoUrl} name={name} size="xs" />
                        <UmbCountryFlag code={pl!.nationality} />
                        <span
                          className={cn(
                            "truncate text-[13px]",
                            side.won || highlighted
                              ? "font-semibold text-foreground"
                              : side.otherWon
                                ? "font-normal text-muted-foreground"
                                : "font-medium text-foreground",
                          )}
                          title={name}
                        >
                          {name}
                        </span>
                      </>
                    )}
                    {pbaCode && (
                      <Link
                        href={`/players/${encodeURIComponent(pbaCode)}`}
                        prefetch={false}
                        className="shrink-0 rounded border border-[var(--pba)]/30 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--pba)] hover:underline"
                        title="View PBA Tour profile"
                      >
                        PBA
                      </Link>
                    )}
                  </>
                )}
              </div>
              {!tbd && (finished || live) && (
                <div className="flex shrink-0 items-baseline gap-2.5 font-mono tabular-nums">
                  {pl!.average !== null && (
                    <span className="text-[11px] text-muted-foreground">
                      {formatAvg(pl!.average)}
                    </span>
                  )}
                  <span
                    className={cn(
                      "text-sm font-bold",
                      side.won || live ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {pl!.score}
                    {pl!.extScore > 0 && (
                      <span className="ml-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        ({pl!.extScore})
                      </span>
                    )}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </li>
  );
}
