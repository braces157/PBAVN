"use client";

import { alignPlayers } from "./umb-match-identity";
import { useUmbLiveMatch } from "./use-umb-live-match";
import { inferUmbStageTarget, overlayPlayer } from "./umb-live-match-model";
import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Eye,
  PauseCircle,
  Radio,
  RefreshCw,
  Sparkles,
  Tv,
} from "lucide-react";
import type {
  UmbLiveStream,
  UmbLiveTable,
  UmbMatchPlayer,
} from "@/lib/umb/types";
import { grouped } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import { UmbKickoffTime, useUmbTzMode } from "./umb-time";
import {
  formatAvg,
  formatUmbCountdown,
  formatUmbPlayerName,
  isLiveTableActive,
  parseUmbKickoffDate,
  soopStreamUrl,
} from "./umb-format";

const BALL_DOTS = [
  "bg-white border border-zinc-500 shadow-xs",
  "bg-red-500 ring-1 ring-red-400/40",
];

const PLAYER_TONES = [
  "text-zinc-900 dark:text-zinc-100",
  "text-red-700 dark:text-red-400",
];

function TimeoutPips({ used, dark = true }: { used: number; dark?: boolean }) {
  const clamped = Math.max(0, Math.min(2, used));
  return (
    <span
      className="inline-flex items-center gap-1"
      title={`Timeouts used: ${clamped} of 2`}
      aria-label={`Timeouts used: ${clamped} of 2`}
    >
      <span
        className={cn(
          "text-[10px] uppercase tracking-wider",
          dark ? "text-zinc-500" : "text-muted-foreground",
        )}
      >
        TO
      </span>
      {[0, 1].map((idx) => (
        <span
          key={idx}
          aria-hidden="true"
          className={cn(
            "inline-block size-1.5 rounded-full",
            idx < clamped
              ? "bg-amber-400"
              : dark
                ? "bg-zinc-700"
                : "bg-border",
          )}
        />
      ))}
    </span>
  );
}

interface StatCompareRow {
  label: string;
  left: string;
  right: string;
  leftVal: number;
  rightVal: number;
  better: "left" | "right" | "none";
}

export function UmbLiveMatchCentre({
  matchNo,
  gameNo,
  gameTitle,
  stageLabel,
  groupName,
  tableNo,
  kickoffIso,
  datetime,
  venueTimeZone,
  initialPlayers,
  pbaCodes,
  initialTable,
  initialStream,
  fallbackLiveId,
  fallbackBroadNo,
  isInitiallyLive,
}: {
  matchNo: number;
  gameNo: number | null;
  gameTitle: string;
  stageLabel: string;
  groupName: string;
  tableNo: number;
  kickoffIso: string | null;
  datetime: string;
  venueTimeZone: string | null;
  initialPlayers: [UmbMatchPlayer, UmbMatchPlayer];
  pbaCodes: [string | null, string | null];
  initialTable: UmbLiveTable | null;
  initialStream: UmbLiveStream | null;
  fallbackLiveId: string;
  fallbackBroadNo: number;
  isInitiallyLive: boolean;
}) {
  const stageTarget = inferUmbStageTarget(stageLabel);
  const { table, stream, refreshing, elapsedSec, nowMs, finalizing, syncLive } = useUmbLiveMatch({
    matchNo, tableNo, initialPlayers, initialTable, initialStream, isInitiallyLive,
    fallbackBroadNo, fallbackLiveId, stageTarget,
  });

  const { mode } = useUmbTzMode(venueTimeZone);

  const [seedP1, seedP2] = initialPlayers;
  const [pbaCode1, pbaCode2] = pbaCodes;
  const name1 = formatUmbPlayerName(seedP1);
  const name2 = formatUmbPlayerName(seedP2);

  const alignedSides = alignPlayers(initialPlayers, table?.players ?? []);
  const liveP1 = overlayPlayer(seedP1, alignedSides[0], table?.innings ?? 0);
  const liveP2 = overlayPlayer(seedP2, alignedSides[1], table?.innings ?? 0);

  const isActive = table ? isLiveTableActive(table) : isInitiallyLive;
  const isPaused = table?.status === "paused";
  const isPlaying = table ? table.status === "playing" : isInitiallyLive;
  const currentInning = Math.max(table?.innings ?? 0, liveP1.innings, liveP2.innings);
  const hasShootout = Boolean(table?.extensionMode) || liveP1.extScore > 0 || liveP2.extScore > 0;

  const effectiveTableNo = table?.tableNo ?? tableNo;
  const effectiveLiveId = stream?.liveId || table?.liveId || fallbackLiveId;
  const effectiveBroadNo = stream?.broadNo || table?.broadNo || fallbackBroadNo;
  const watchHref = soopStreamUrl(effectiveLiveId, effectiveBroadNo);
  const isLiveBroadcast = Boolean(effectiveLiveId && effectiveBroadNo > 0);
  const viewers = stream?.viewers ?? table?.viewers ?? 0;
  const streamTitle = stream?.title || table?.streamTitle || "";

  const kickoffDate = useMemo(() => parseUmbKickoffDate(kickoffIso, datetime), [kickoffIso, datetime]);
  const countdown = !isActive && kickoffDate && nowMs ? formatUmbCountdown(kickoffDate, nowMs) : null;
  const syncedLabel =
    elapsedSec < 60 ? `Synced ${elapsedSec}s ago` : `Synced ${Math.floor(elapsedSec / 60)}m ago`;

  const p1AtTable = Boolean(alignedSides[0]?.isCurrent && isPlaying);
  const p2AtTable = Boolean(alignedSides[1]?.isCurrent && isPlaying);
  const p1Run = alignedSides[0]?.currentRun ?? 0;
  const p2Run = alignedSides[1]?.currentRun ?? 0;
  const p1To = alignedSides[0]?.timeoutsUsed ?? 0;
  const p2To = alignedSides[1]?.timeoutsUsed ?? 0;

  const compareRows: StatCompareRow[] = [
    {
      label: "Points",
      left: String(liveP1.score),
      right: String(liveP2.score),
      leftVal: liveP1.score,
      rightVal: liveP2.score,
      better: liveP1.score > liveP2.score ? "left" : liveP2.score > liveP1.score ? "right" : "none",
    },
    {
      label: "Innings",
      left: currentInning > 0 ? String(currentInning) : "—",
      right: currentInning > 0 ? String(currentInning) : "—",
      leftVal: currentInning,
      rightVal: currentInning,
      better: "none",
    },
    {
      label: "Average",
      left: formatAvg(liveP1.average),
      right: formatAvg(liveP2.average),
      leftVal: liveP1.average ?? 0,
      rightVal: liveP2.average ?? 0,
      better:
        (liveP1.average ?? 0) > (liveP2.average ?? 0)
          ? "left"
          : (liveP2.average ?? 0) > (liveP1.average ?? 0)
            ? "right"
            : "none",
    },
    {
      label: "High Run 1",
      left: String(liveP1.highRun1),
      right: String(liveP2.highRun1),
      leftVal: liveP1.highRun1,
      rightVal: liveP2.highRun1,
      better:
        liveP1.highRun1 > liveP2.highRun1
          ? "left"
          : liveP2.highRun1 > liveP1.highRun1
            ? "right"
            : "none",
    },
    ...(liveP1.highRun2 > 0 || liveP2.highRun2 > 0
      ? [
          {
            label: "High Run 2",
            left: liveP1.highRun2 > 0 ? String(liveP1.highRun2) : "—",
            right: liveP2.highRun2 > 0 ? String(liveP2.highRun2) : "—",
            leftVal: liveP1.highRun2,
            rightVal: liveP2.highRun2,
            better:
              liveP1.highRun2 > liveP2.highRun2
                ? ("left" as const)
                : liveP2.highRun2 > liveP1.highRun2
                  ? ("right" as const)
                  : ("none" as const),
          },
        ]
      : []),
    ...(alignedSides[0] || alignedSides[1]
      ? [
          {
            label: "Timeouts Used",
            left: `${p1To} / 2`,
            right: `${p2To} / 2`,
            leftVal: p1To,
            rightVal: p2To,
            better: "none" as const,
          },
        ]
      : []),
  ];

  const h2hHref =
    pbaCode1 && pbaCode2
      ? `/compare?a=${encodeURIComponent(pbaCode1)}&b=${encodeURIComponent(pbaCode2)}`
      : null;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px]">
      <div className="min-w-0 space-y-5">
        {finalizing && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            Match finalized on SOOP — loading the complete official per-inning scorecard…
          </div>
        )}

        {/* Unified Broadcast-Style Live Scoreboard */}
        <section
          aria-label="Live match scoreboard"
          className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-100"
        >
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/90 px-4 py-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="truncate text-sm font-semibold text-white">
                {gameTitle ? (
                  gameNo !== null ? (
                    <Link
                      href={`/umb/tournaments/${gameNo}`}
                      prefetch={false}
                      className="hover:underline"
                    >
                      {gameTitle}
                    </Link>
                  ) : (
                    gameTitle
                  )
                ) : (
                  `${name1} vs ${name2}`
                )}
              </h1>
              <span className="rounded border border-zinc-700 bg-zinc-800/80 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-zinc-200">
                {stageLabel}
              </span>
              {groupName && (
                <span className="font-mono text-xs text-zinc-400">Grp {groupName}</span>
              )}
              {effectiveTableNo > 0 && (
                <span className="font-mono text-xs font-semibold text-zinc-300">
                  T{effectiveTableNo}
                </span>
              )}
              {stageTarget && (
                <span className="hidden rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400 sm:inline">
                  Race to {stageTarget}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isPaused ? (
                <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide text-amber-300">
                  <PauseCircle className="size-3" aria-hidden="true" />
                  Break
                </span>
              ) : isActive ? (
                <span className="inline-flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wide text-red-400">
                  <Radio className="size-3" aria-hidden="true" />
                  Live · 15s
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-wide text-zinc-300">
                  <Clock className="size-3" aria-hidden="true" />
                  {countdown ?? "Upcoming"}
                </span>
              )}

              <span className="font-mono text-[11px] tabular-nums text-zinc-400" suppressHydrationWarning>
                {syncedLabel}
              </span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={refreshing}
                onClick={() => void syncLive(true)}
                className="h-7 border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-100 hover:bg-zinc-800 hover:text-white"
              >
                <RefreshCw className={cn("size-3", refreshing && "animate-spin")} aria-hidden="true" />
                <span>{refreshing ? "Syncing…" : "Refresh"}</span>
              </Button>
            </div>
          </header>

          {/* Main Broadcast Scoreboard Duel */}
          <div className="grid grid-cols-1 items-center gap-4 px-4 py-5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-5 sm:px-6">
            {/* Player 1 */}
            <div
              className={cn(
                "rounded-lg border p-3 transition-colors",
                p1AtTable
                  ? "border-emerald-500/40 bg-emerald-500/[0.08]"
                  : "border-zinc-800/80 bg-zinc-900/40",
              )}
            >
              <div className="flex items-center gap-3">
                {liveP1.playerNo > 0 ? (
                  <Link
                    href={`/umb/players/${liveP1.playerNo}`}
                    prefetch={false}
                    className="shrink-0 hover:no-underline"
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    <UmbPlayerAvatar
                      photoUrl={liveP1.photoUrl}
                      name={name1}
                      size="md"
                      ring={p1AtTable}
                      className="border-zinc-700 bg-zinc-800 text-zinc-200"
                      priority
                    />
                  </Link>
                ) : (
                  <UmbPlayerAvatar
                    photoUrl={liveP1.photoUrl}
                    name={name1}
                    size="md"
                    ring={p1AtTable}
                    className="border-zinc-700 bg-zinc-800 text-zinc-200"
                    priority
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-block size-2.5 shrink-0 rounded-full",
                        p1AtTable ? "bg-emerald-400 ring-2 ring-emerald-400/35" : BALL_DOTS[0],
                      )}
                      title={p1AtTable ? "At the table" : "White cue ball"}
                      aria-hidden="true"
                    />
                    <UmbCountryFlag code={liveP1.nationality} />
                    {liveP1.playerNo > 0 ? (
                      <Link
                        href={`/umb/players/${liveP1.playerNo}`}
                        prefetch={false}
                        className="truncate text-base font-semibold text-white hover:underline"
                      >
                        {name1}
                      </Link>
                    ) : (
                      <span className="truncate text-base font-semibold text-white">{name1}</span>
                    )}
                    {p1AtTable && (
                      <svg
                        viewBox="0 0 8 10"
                        className="h-2.5 w-2 shrink-0 fill-amber-400"
                        aria-label="Currently at the table"
                      >
                        <title>Currently at the table</title>
                        <polygon points="8,0 0,5 8,10" />
                      </svg>
                    )}
                    {isActive && p1Run > 0 && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-300">
                        +{p1Run}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-400">
                    <span>
                      AVG <strong className="text-zinc-200">{formatAvg(liveP1.average)}</strong>
                    </span>
                    <span>
                      HR{" "}
                      <strong className="text-zinc-200">
                        {liveP1.highRun1}
                        {liveP1.highRun2 > 0 ? `/${liveP1.highRun2}` : ""}
                      </strong>
                    </span>
                    {alignedSides[0] && <TimeoutPips used={p1To} />}
                    {liveP1.brokeFirst && (
                      <span className="rounded bg-zinc-800 px-1.5 py-px text-[10px] uppercase tracking-wide text-zinc-300">
                        Break
                      </span>
                    )}
                    {pbaCode1 && (
                      <Link
                        href={`/players/${encodeURIComponent(pbaCode1)}`}
                        prefetch={false}
                        className="rounded border border-blue-500/40 bg-blue-500/15 px-1.5 py-px text-[10px] font-semibold text-blue-300 hover:underline"
                      >
                        PBA ↗
                      </Link>
                    )}
                  </div>
                </div>
              </div>

              {isActive && stageTarget && (
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-zinc-100 transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.round((liveP1.score / stageTarget) * 100))}%` }}
                  />
                </div>
              )}
            </div>

            {/* Center Score Box */}
            <div className="flex justify-center">
              <div className="flex min-w-[126px] flex-col items-center rounded-xl border border-zinc-800 bg-zinc-900/90 px-5 py-3">
                {!isActive && liveP1.score === 0 && liveP2.score === 0 ? (
                  <>
                    <span className="font-mono text-3xl font-bold leading-none tracking-wider text-zinc-400">
                      VS
                    </span>
                    <span className="mt-1.5 font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                      {kickoffIso || datetime ? (
                        <UmbKickoffTime
                          kickoffIso={kickoffIso}
                          datetime={datetime}
                          venueTimeZone={venueTimeZone}
                          mode={mode}
                        />
                      ) : (
                        "Scheduled"
                      )}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                      <span
                        className={cn(
                          "text-4xl font-bold leading-none sm:text-5xl",
                          p1AtTable ? "text-white" : "text-zinc-200",
                        )}
                      >
                        {liveP1.score}
                      </span>
                      <span className="text-xl font-medium text-zinc-500" aria-hidden="true">
                        –
                      </span>
                      <span
                        className={cn(
                          "text-4xl font-bold leading-none sm:text-5xl",
                          p2AtTable ? "text-red-400" : "text-red-400/90",
                        )}
                      >
                        {liveP2.score}
                      </span>
                    </div>
                    {hasShootout ? (
                      <span className="mt-1.5 font-mono text-[10.5px] font-semibold text-amber-300">
                        Shootout {liveP1.extScore}–{liveP2.extScore}
                      </span>
                    ) : (
                      <span className="mt-1.5 font-mono text-[10.5px] font-medium uppercase tracking-widest text-zinc-400">
                        {currentInning > 0 ? `Inning ${currentInning}` : "In play"}
                        {stageTarget ? ` · to ${stageTarget}` : ""}
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Player 2 */}
            <div
              className={cn(
                "rounded-lg border p-3 transition-colors",
                p2AtTable
                  ? "border-emerald-500/40 bg-emerald-500/[0.08]"
                  : "border-zinc-800/80 bg-zinc-900/40",
              )}
            >
              <div className="flex flex-row-reverse items-center gap-3 sm:flex-row">
                <div className="min-w-0 flex-1 sm:text-right">
                  <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                    {isActive && p2Run > 0 && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-300">
                        +{p2Run}
                      </span>
                    )}
                    {p2AtTable && (
                      <svg
                        viewBox="0 0 8 10"
                        className="h-2.5 w-2 shrink-0 fill-amber-400"
                        aria-label="Currently at the table"
                      >
                        <title>Currently at the table</title>
                        <polygon points="0,0 8,5 0,10" />
                      </svg>
                    )}
                    {liveP2.playerNo > 0 ? (
                      <Link
                        href={`/umb/players/${liveP2.playerNo}`}
                        prefetch={false}
                        className="truncate text-base font-semibold text-red-400 hover:underline"
                      >
                        {name2}
                      </Link>
                    ) : (
                      <span className="truncate text-base font-semibold text-red-400">{name2}</span>
                    )}
                    <UmbCountryFlag code={liveP2.nationality} />
                    <span
                      className={cn(
                        "inline-block size-2.5 shrink-0 rounded-full",
                        p2AtTable ? "bg-emerald-400 ring-2 ring-emerald-400/35" : BALL_DOTS[1],
                      )}
                      title={p2AtTable ? "At the table" : "Red cue ball"}
                      aria-hidden="true"
                    />
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-400 sm:justify-end">
                    {pbaCode2 && (
                      <Link
                        href={`/players/${encodeURIComponent(pbaCode2)}`}
                        prefetch={false}
                        className="rounded border border-blue-500/40 bg-blue-500/15 px-1.5 py-px text-[10px] font-semibold text-blue-300 hover:underline"
                      >
                        PBA ↗
                      </Link>
                    )}
                    {liveP2.brokeFirst && (
                      <span className="rounded bg-zinc-800 px-1.5 py-px text-[10px] uppercase tracking-wide text-zinc-300">
                        Break
                      </span>
                    )}
                    {alignedSides[1] && <TimeoutPips used={p2To} />}
                    <span>
                      AVG <strong className="text-zinc-200">{formatAvg(liveP2.average)}</strong>
                    </span>
                    <span>
                      HR{" "}
                      <strong className="text-zinc-200">
                        {liveP2.highRun1}
                        {liveP2.highRun2 > 0 ? `/${liveP2.highRun2}` : ""}
                      </strong>
                    </span>
                  </div>
                </div>
                {liveP2.playerNo > 0 ? (
                  <Link
                    href={`/umb/players/${liveP2.playerNo}`}
                    prefetch={false}
                    className="shrink-0 hover:no-underline"
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    <UmbPlayerAvatar
                      photoUrl={liveP2.photoUrl}
                      name={name2}
                      size="md"
                      ring={p2AtTable}
                      className="border-zinc-700 bg-zinc-800 text-zinc-200"
                      priority
                    />
                  </Link>
                ) : (
                  <UmbPlayerAvatar
                    photoUrl={liveP2.photoUrl}
                    name={name2}
                    size="md"
                    ring={p2AtTable}
                    className="border-zinc-700 bg-zinc-800 text-zinc-200"
                    priority
                  />
                )}
              </div>

              {isActive && stageTarget && (
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="ml-auto h-full rounded-full bg-red-500 transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.round((liveP2.score / stageTarget) * 100))}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Watch Live & Broadcast Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-900/75 px-4 py-3 sm:px-6">
            <div className="min-w-0 flex-1">
              {watchHref ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300">
                  <Tv className="size-3.5 shrink-0 text-red-400" aria-hidden="true" />
                  <span className="truncate font-medium text-white">
                    {streamTitle ||
                      (isLiveBroadcast
                        ? `Official SOOP Live (${effectiveLiveId})`
                        : `SOOP Channel · ${effectiveLiveId}`)}
                  </span>
                  {viewers > 0 && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-zinc-400">
                      <Eye className="size-3" aria-hidden="true" />
                      {grouped(viewers)}
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-xs text-zinc-400">
                  Official SOOP live stream links appear automatically when broadcast starts.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {watchHref && (
                <a
                  href={watchHref}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={cn(
                    "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors hover:no-underline",
                    isLiveBroadcast
                      ? "bg-red-600 text-white hover:bg-red-700 hover:text-white"
                      : "border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700 hover:text-white",
                  )}
                >
                  <Tv className="size-3.5" aria-hidden="true" />
                  <span>{isLiveBroadcast ? "Watch Live on SOOP" : "Open SOOP Channel"}</span>
                  <ExternalLink className="size-3 opacity-80" aria-hidden="true" />
                </a>
              )}
              <Link
                href="/umb/live"
                prefetch={false}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white hover:no-underline"
              >
                <span>Live Arena</span>
                <ArrowRight className="size-3" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        <Card className="px-4 py-3.5 text-xs text-muted-foreground">
          {isActive
            ? "Per-inning turn sheet and progression chart are published by SOOP once the referee confirms the final point — this page will load the full scorecard automatically."
            : "Live Cuesco scoring and official SOOP stream start at scheduled kickoff; the full per-inning scorecard loads automatically after completion."}
        </Card>
      </div>

      {/* Right Rail: Live Auto-Updating Match Comparison + PBA Profiles + Source */}
      <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Card className="overflow-hidden" aria-label="Live match comparison stats">
          <header className="border-b border-border bg-secondary/40 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">Live Comparison</h2>
              {isActive && (
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                  Auto-sync
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold">
              <span className={cn("inline-flex min-w-0 items-center gap-1.5", PLAYER_TONES[0])}>
                <span className="size-2 shrink-0 rounded-full border border-zinc-600/80 bg-white dark:border-white/40" aria-hidden="true" />
                <span className="truncate">{name1}</span>
              </span>
              <span className={cn("inline-flex min-w-0 items-center gap-1.5", PLAYER_TONES[1])}>
                <span className="truncate">{name2}</span>
                <span className="size-2 shrink-0 rounded-full bg-red-600 dark:bg-red-500" aria-hidden="true" />
              </span>
            </div>
          </header>

          <dl className="divide-y divide-border/60">
            {compareRows.map((row) => {
              const total = row.leftVal + row.rightVal;
              const leftPct = total > 0 ? Math.round((row.leftVal / total) * 100) : 50;
              const rightPct = 100 - leftPct;
              return (
                <div key={row.label} className="space-y-1.5 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <dd
                      className={cn(
                        "font-mono tabular-nums",
                        row.better === "left"
                          ? "font-bold text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {row.left}
                    </dd>
                    <dt className="text-[11px] font-medium text-muted-foreground">{row.label}</dt>
                    <dd
                      className={cn(
                        "font-mono tabular-nums",
                        row.better === "right"
                          ? "font-bold text-red-700 dark:text-red-400"
                          : "text-muted-foreground",
                      )}
                    >
                      {row.right}
                    </dd>
                  </div>
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full bg-zinc-900 transition-all duration-300 dark:bg-zinc-200"
                      style={{ width: `${leftPct}%` }}
                    />
                    <div
                      className="h-full bg-red-600 transition-all duration-300 dark:bg-red-500"
                      style={{ width: `${rightPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </dl>
        </Card>

        {(pbaCode1 || pbaCode2) && (
          <Card className="overflow-hidden" aria-label="PBA Tour player profiles">
            <header className="flex items-center gap-2 border-b border-border bg-secondary/40 px-4 py-3">
              <Sparkles className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-foreground">PBA Tour Profiles</h2>
            </header>
            <div className="divide-y divide-border/60">
              {[
                { code: pbaCode1, name: name1, nation: liveP1.nationality },
                { code: pbaCode2, name: name2, nation: liveP2.nationality },
              ]
                .filter((item): item is { code: string; name: string; nation: string } => Boolean(item.code))
                .map((item) => (
                  <Link
                    key={item.code}
                    href={`/players/${encodeURIComponent(item.code)}`}
                    prefetch={false}
                    className="flex items-center justify-between gap-2 px-4 py-3 text-xs font-medium text-foreground transition-colors hover:bg-accent/50 hover:no-underline"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <UmbCountryFlag code={item.nation} />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--pba)]">
                      PBA Stats
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                ))}
              {h2hHref && (
                <Link
                  href={h2hHref}
                  prefetch={false}
                  className="flex items-center justify-between bg-secondary/25 px-4 py-3 text-xs font-semibold text-[var(--pba)] transition-colors hover:bg-accent/50 hover:no-underline"
                >
                  <span>Compare Head-to-Head on PBA Hub</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          </Card>
        )}

        <Card className="p-4 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">Live Telemetry Source</p>
          <p className="mt-1 leading-relaxed">
            Real-time scoring from Cuesco table feeds &amp; official SOOP Billiards live broadcasts. Full per-inning record syncs automatically upon completion.
          </p>
          <a
            href="https://billiards.sooplive.com/"
            target="_blank"
            rel="noreferrer noopener"
            className="mt-2.5 inline-flex items-center gap-1 font-medium text-[var(--pba)] hover:underline"
          >
            <span>SOOP Billiards</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </Card>
      </aside>
    </div>
  );
}
