import Link from "@/components/ui/link";
import { ArrowRight, Clock, ExternalLink, PauseCircle, Tv } from "lucide-react";
import type { UmbLiveStream, UmbLiveTable } from "@/lib/umb/types";
import { grouped } from "@/lib/format";
import { cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import { UmbKickoffTime } from "./umb-time";
import {
  formatAvg,
  formatUmbCountdown,
  parseUmbKickoffDate,
  shortZoneBadge,
  type UmbTzMode,
} from "./umb-format";
import { TimeoutPips } from "./umb-timeout-pips";
import { resolveWatchLink } from "./umb-watch-link";

export function LiveTableCard({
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
      ? shortZoneBadge("venue", true, venueTimeZone, kickoffDate ?? new Date(nowMs ?? 0))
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
            <span className="truncate text-[12px] font-medium text-zinc-400">{table.roundLabel}</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {table.kickoffIso ? (
            <UmbKickoffTime
              kickoffIso={table.kickoffIso}
              venueTimeZone={venueTimeZone}
              mode={mode}
              className="text-[12px] text-zinc-400"
            />
          ) : table.kickoff ? (
            <span className="font-mono text-[12px] tabular-nums text-zinc-500">
              {table.kickoff} {venueBadge}
            </span>
          ) : null}

          {!isScheduled && table.innings > 0 && (
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[12px] font-medium tabular-nums text-zinc-300">
              Inn {table.innings}
            </span>
          )}

          {isPaused ? (
            <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[12px] font-semibold uppercase tracking-wide text-amber-300">
              <PauseCircle className="size-3" aria-hidden="true" />
              Break
            </span>
          ) : isPlaying ? (
            <span className="inline-flex items-center gap-1 rounded border border-red-500/35 bg-red-500/15 px-1.5 py-0.5 font-mono text-[12px] font-semibold uppercase tracking-wide text-red-400">
              <span className="size-1.5 rounded-full bg-red-400" aria-hidden="true" />
              Live
            </span>
          ) : isScheduled ? (
            <span className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800/90 px-1.5 py-0.5 font-mono text-[12px] font-medium uppercase tracking-wide text-zinc-300">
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
                            : "bg-yellow-400/80",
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
                    <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[12px] font-semibold tabular-nums text-emerald-300">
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
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-4 font-mono text-[12px] tabular-nums text-zinc-400">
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
        <div className="border-t border-zinc-800/80 bg-zinc-900/50 px-3.5 py-1.5 text-[12px] text-zinc-500">
          Pre-session assignment · live scoring starts at kickoff
        </div>
      )}

      {(watchLink || matchDetailHref) && (
        <footer className="mt-auto flex items-center justify-between gap-2 border-t border-zinc-800/80 bg-zinc-900/70 px-3.5 py-2 text-[12px]">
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
                <span className="font-mono text-[12px] opacity-85">
                  · {grouped(watchLink.viewers)}
                </span>
              )}
              <ExternalLink className="size-2.5 shrink-0 opacity-75" aria-hidden="true" />
            </a>
          ) : (
            <span className="font-mono text-[12px] text-zinc-500">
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
