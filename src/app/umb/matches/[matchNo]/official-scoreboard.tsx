import Link from "next/link";
import { ExternalLink, Film, PlayCircle, Tv } from "lucide-react";
import { Chip, LiveChip, cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbPlayerAvatar } from "@/components/domain/umb/umb-media";
import { UmbKickoffTime } from "@/components/domain/umb/umb-time";
import { formatAvg } from "@/components/domain/umb/umb-format";
import { type MatchDetail } from "./match-loader.server";
import { BALL_DOTS } from "@/components/domain/umb/umb-match-presentation";

export function OfficialScoreboard({ detail }: { detail: MatchDetail }) {
  const {
    gameNo, venueTimeZone, matchMeta, p1, p2, liveTable, isLive, isUpcoming, stageBadge,
    vodHref, highlightHref, effectiveLiveId, watchStreamHref, isActiveBroadcast, streamViewers,
    displayGameTitle, name1, name2, pbaCode1, pbaCode2, p1Won, p2Won, isDraw, hasShootout,
    totalInningsLabel,
  } = detail;

  return (
    <section
      aria-label="Match scoreboard"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-sm font-semibold text-foreground">
            {displayGameTitle ? (
              gameNo !== null ? (
                <Link href={`/umb/tournaments/${gameNo}`} prefetch={false} className="hover:underline">
                  {displayGameTitle}
                </Link>
              ) : (
                displayGameTitle
              )
            ) : (
              `${name1} vs ${name2}`
            )}
          </h1>
          <Chip tone="neutral">{stageBadge ? stageBadge.label : "UMB 3-Cushion"}</Chip>
          {matchMeta?.groupName && (
            <span className="font-mono text-xs text-muted-foreground">
              Grp {matchMeta.groupName}
            </span>
          )}
          {(matchMeta?.tableNo || liveTable?.tableNo) ? (
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              T{matchMeta?.tableNo || liveTable?.tableNo}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {matchMeta && (matchMeta.kickoffIso || matchMeta.datetime) && (
            <UmbKickoffTime
              kickoffIso={matchMeta.kickoffIso}
              datetime={matchMeta.datetime}
              venueTimeZone={venueTimeZone}
              showDate
              className="text-xs text-muted-foreground"
            />
          )}
          {hasShootout && (
            <Chip tone="amber">
              SO {p1.extScore}–{p2.extScore}
            </Chip>
          )}
          {isLive ? (
            <LiveChip label={liveTable?.status === "paused" ? "Break" : "Live"} />
          ) : isUpcoming ? (
            <Chip tone="amber">Upcoming</Chip>
          ) : (
            <Chip tone="carom">{isDraw ? "FT · Draw" : hasShootout ? "FT · SO" : "FT"}</Chip>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 items-center gap-4 px-4 py-5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-5 sm:px-6">
        {/* Player 1 */}
        <div className="flex items-center gap-3">
          {p1.playerNo > 0 ? (
            <Link
              href={`/umb/players/${p1.playerNo}`}
              prefetch={false}
              className="shrink-0 hover:no-underline"
              tabIndex={-1}
              aria-hidden="true"
            >
              <UmbPlayerAvatar photoUrl={p1.photoUrl} name={name1} size="md" ring={p1Won} priority />
            </Link>
          ) : (
            <UmbPlayerAvatar photoUrl={p1.photoUrl} name={name1} size="md" ring={p1Won} priority />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn("inline-block size-2.5 shrink-0 rounded-full", BALL_DOTS[0])}
                title="White cue ball"
                aria-hidden="true"
              />
              <UmbCountryFlag code={p1.nationality} />
              {p1.playerNo > 0 ? (
                <Link
                  href={`/umb/players/${p1.playerNo}`}
                  prefetch={false}
                  className={cn(
                    "truncate text-base hover:text-[var(--pba)] hover:underline sm:text-lg",
                    p1Won ? "font-bold text-foreground" : "font-semibold text-foreground",
                  )}
                >
                  {name1}
                </Link>
              ) : pbaCode1 ? (
                <Link
                  href={`/players/${encodeURIComponent(pbaCode1)}`}
                  prefetch={false}
                  className={cn(
                    "truncate text-base hover:underline sm:text-lg",
                    p1Won ? "font-bold text-foreground" : "font-semibold text-foreground",
                  )}
                >
                  {name1}
                </Link>
              ) : (
                <span
                  className={cn(
                    "truncate text-base sm:text-lg",
                    p1Won ? "font-bold text-foreground" : "font-semibold text-foreground",
                  )}
                >
                  {name1}
                </span>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span className="font-mono tabular-nums">
                AVG {formatAvg(p1.average)} · HR {p1.highRun1}
                {p1.highRun2 > 0 ? `/${p1.highRun2}` : ""}
              </span>
              {p1.brokeFirst && (
                <span className="rounded bg-secondary px-1.5 py-px font-mono text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Break
                </span>
              )}
              {pbaCode1 && (
                <Link
                  href={`/players/${encodeURIComponent(pbaCode1)}`}
                  prefetch={false}
                  className="rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--pba)] hover:underline"
                >
                  PBA ↗
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Center Score Box */}
        <div className="flex justify-center">
          <div className="flex flex-col items-center rounded-lg border border-border bg-secondary/50 px-4 py-2.5">
            {isUpcoming && p1.score === 0 && p2.score === 0 ? (
              <>
                <span className="font-mono text-2xl font-bold leading-none tracking-wider text-muted-foreground sm:text-3xl">
                  VS
                </span>
                <span className="mt-1 font-mono text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                  Scheduled
                </span>
              </>
            ) : (
              <>
                <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                  <span
                    className={cn(
                      "text-3xl leading-none sm:text-4xl",
                      p1Won
                        ? "font-bold text-zinc-950 dark:text-white"
                        : p2Won
                          ? "font-semibold text-muted-foreground"
                          : "font-semibold text-foreground",
                    )}
                  >
                    {p1.score}
                  </span>
                  <span className="text-lg font-medium text-muted-foreground" aria-hidden="true">
                    –
                  </span>
                  <span
                    className={cn(
                      "text-3xl leading-none sm:text-4xl",
                      p2Won
                        ? "font-bold text-red-700 dark:text-red-400"
                        : p1Won
                          ? "font-semibold text-muted-foreground"
                          : "font-semibold text-red-700 dark:text-red-400",
                    )}
                  >
                    {p2.score}
                  </span>
                </div>
                {hasShootout ? (
                  <span className="mt-1 font-mono text-[10.5px] font-semibold text-amber-800 dark:text-amber-300">
                    Shootout {p1.extScore}–{p2.extScore}
                  </span>
                ) : (
                  <span className="mt-1 font-mono text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                    {totalInningsLabel > 0
                      ? `${totalInningsLabel} innings`
                      : isLive
                        ? "Live"
                        : "Caroms"}
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Player 2 */}
        <div className="flex flex-row-reverse items-center gap-3 sm:flex-row sm:justify-end">
          <div className="min-w-0 flex-1 sm:text-right">
            <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
              {p2.playerNo > 0 ? (
                <Link
                  href={`/umb/players/${p2.playerNo}`}
                  prefetch={false}
                  className={cn(
                    "truncate text-base text-red-700 hover:underline dark:text-red-400 sm:text-lg",
                    p2Won ? "font-bold" : "font-semibold",
                  )}
                >
                  {name2}
                </Link>
              ) : pbaCode2 ? (
                <Link
                  href={`/players/${encodeURIComponent(pbaCode2)}`}
                  prefetch={false}
                  className={cn(
                    "truncate text-base text-red-700 hover:underline dark:text-red-400 sm:text-lg",
                    p2Won ? "font-bold" : "font-semibold",
                  )}
                >
                  {name2}
                </Link>
              ) : (
                <span
                  className={cn(
                    "truncate text-base text-red-700 dark:text-red-400 sm:text-lg",
                    p2Won ? "font-bold" : "font-semibold",
                  )}
                >
                  {name2}
                </span>
              )}
              <UmbCountryFlag code={p2.nationality} />
              <span
                className={cn("inline-block size-2.5 shrink-0 rounded-full", BALL_DOTS[1])}
                title="Red cue ball"
                aria-hidden="true"
              />
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground sm:justify-end">
              {pbaCode2 && (
                <Link
                  href={`/players/${encodeURIComponent(pbaCode2)}`}
                  prefetch={false}
                  className="rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--pba)] hover:underline"
                >
                  PBA ↗
                </Link>
              )}
              {p2.brokeFirst && (
                <span className="rounded bg-secondary px-1.5 py-px font-mono text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Break
                </span>
              )}
              <span className="font-mono tabular-nums">
                AVG {formatAvg(p2.average)} · HR {p2.highRun1}
                {p2.highRun2 > 0 ? `/${p2.highRun2}` : ""}
              </span>
            </div>
          </div>
          {p2.playerNo > 0 ? (
            <Link
              href={`/umb/players/${p2.playerNo}`}
              prefetch={false}
              className="shrink-0 hover:no-underline"
              tabIndex={-1}
              aria-hidden="true"
            >
              <UmbPlayerAvatar photoUrl={p2.photoUrl} name={name2} size="md" ring={p2Won} priority />
            </Link>
          ) : (
            <UmbPlayerAvatar photoUrl={p2.photoUrl} name={name2} size="md" ring={p2Won} priority />
          )}
        </div>
      </div>
      {(watchStreamHref || vodHref || highlightHref) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 bg-secondary/30 px-4 py-2.5">
          {watchStreamHref && (
            <a
              href={watchStreamHref}
              target="_blank"
              rel="noreferrer noopener"
              className={cn(
                "inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors hover:no-underline sm:min-h-[30px]",
                isActiveBroadcast
                  ? "bg-red-600 text-white hover:bg-red-700 hover:text-white"
                  : "border border-border bg-background text-foreground hover:bg-accent",
              )}
            >
              <Tv className="size-3.5" aria-hidden="true" />
              <span>
                {isActiveBroadcast
                  ? "Watch Live on SOOP"
                  : `Watch on SOOP (${effectiveLiveId})`}
              </span>
              {streamViewers > 0 && (
                <span className="font-mono text-[10.5px] opacity-85">
                  · {streamViewers.toLocaleString("en-US")}
                </span>
              )}
              <ExternalLink className="size-3 opacity-80" aria-hidden="true" />
            </a>
          )}
          {vodHref && (
            <a
              href={vodHref}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[30px]"
            >
              <PlayCircle className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
              <span>Watch SOOP VOD Replay</span>
              <ExternalLink className="size-3 text-muted-foreground" aria-hidden="true" />
            </a>
          )}
          {highlightHref && (
            <a
              href={highlightHref}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[30px]"
            >
              <Film className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
              <span>Watch Highlights</span>
              <ExternalLink className="size-3 text-muted-foreground" aria-hidden="true" />
            </a>
          )}
        </div>
      )}
    </section>
  );
}
