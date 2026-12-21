import { useUmbLiveMatch } from "./use-umb-live-match";
import { TimeoutPips } from "./umb-timeout-pips";
import Link from "next/link";
import { useMemo } from "react";
import { Clock, PauseCircle, Radio, RefreshCw } from "lucide-react";
import type { UmbLiveTable, UmbMatchPlayer } from "@/lib/umb/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import { UmbKickoffTime, useUmbTzMode } from "./umb-time";
import { formatAvg, formatUmbCountdown, formatUmbPlayerName, parseUmbKickoffDate } from "./umb-format";
import { BroadcastStrip } from "./umb-broadcast-strip";
import { type LiveMatchProps } from "./umb-live-match-model";

const BALL_DOTS = [
  "bg-white border border-zinc-500 shadow-xs",
  "bg-red-500 ring-1 ring-red-400/40",
];

export function LiveScoreboard({ match, live, alignedSides, liveP1, liveP2, isActive, currentInning, stageTarget }: {
  match: LiveMatchProps;
  live: ReturnType<typeof useUmbLiveMatch>;
  alignedSides: UmbLiveTable["players"];
  liveP1: UmbMatchPlayer;
  liveP2: UmbMatchPlayer;
  isActive: boolean;
  currentInning: number;
  stageTarget: number | null;
}) {
  const {
    gameNo, gameTitle, stageLabel, groupName, tableNo, kickoffIso, datetime,
    venueTimeZone, pbaCodes, isInitiallyLive, fallbackLiveId, fallbackBroadNo,
  } = match;
  const { table, stream, refreshing, elapsedSec, nowMs, syncLive } = live;
  const { mode } = useUmbTzMode(venueTimeZone);
  const [pbaCode1, pbaCode2] = pbaCodes;
  const name1 = formatUmbPlayerName(liveP1);
  const name2 = formatUmbPlayerName(liveP2);
  const isPaused = table?.status === "paused";
  const isPlaying = table ? table.status === "playing" : isInitiallyLive;
  const hasShootout = Boolean(table?.extensionMode) || liveP1.extScore > 0 || liveP2.extScore > 0;

  const effectiveTableNo = table?.tableNo ?? tableNo;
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

  return (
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

      <BroadcastStrip
        table={table}
        stream={stream}
        fallbackLiveId={fallbackLiveId}
        fallbackBroadNo={fallbackBroadNo}
      />
    </section>
  );
}
