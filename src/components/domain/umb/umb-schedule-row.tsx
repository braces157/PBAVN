import Link from "next/link";
import { alignPlayers } from "./umb-match-identity";
import { ExternalLink, FileBarChart2, PlayCircle, Radio, Tv } from "lucide-react";
import type { UmbLiveTable, UmbMatch } from "@/lib/umb/types";
import { Chip, LiveChip, cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";
import { UmbKickoffTime } from "./umb-time";
import {
  describeUmbStage,
  formatAvg,
  formatUmbCountdown,
  formatUmbPlayerName,
  isMatchFinished,
  isMatchLive,
  isPlayerTbd,
  parseUmbKickoffDate,
  soopStreamUrl,
  soopVodUrl,
  umbFlagCode,
  umbPlayerLookupKey,
  type UmbTzMode,
} from "./umb-format";

export function ScheduleMatchRow({
  match,
  highlightCountry,
  mode,
  venueTimeZone,
  referenceDay,
  liveTable,
  pbaCodeByPlayerKey,
  nowMs,
}: {
  match: UmbMatch;
  highlightCountry: string;
  mode: UmbTzMode;
  venueTimeZone: string | null;
  referenceDay?: string;
  liveTable: UmbLiveTable | null;
  pbaCodeByPlayerKey: Record<string, string>;
  nowMs: number | null;
}) {
  const p1 = match.players[0];
  const p2 = match.players[1];
  const isLive = isMatchLive(match) || Boolean(liveTable);
  const finished = isMatchFinished(match) && !liveTable;
  const stage = describeUmbStage(match.stageType, match.stageName);
  const vodHref = soopVodUrl(match.replayNo);
  const liveWatchHref = isLive
    ? soopStreamUrl(liveTable?.liveId || match.liveId, liveTable?.broadNo || match.broadNo)
    : null;
  const matchDetailHref =
    match.matchNo > 0 && (match.hasRecord || isLive || finished || !isPlayerTbd(p1) || !isPlayerTbd(p2))
      ? `/umb/matches/${match.matchNo}${match.gameNo > 0 ? `?game=${match.gameNo}` : ""}`
      : null;
  const kickoffDate = parseUmbKickoffDate(match.kickoffIso, match.datetime);
  const countdown =
    !isLive && !finished && kickoffDate && nowMs ? formatUmbCountdown(kickoffDate, nowMs) : null;
  const hasShootout = (p1?.extScore ?? 0) > 0 || (p2?.extScore ?? 0) > 0;
  const isDraw = finished && p1?.result === "DRAW" && p2?.result === "DRAW";

  return (
    <li
      className={cn(
        "px-4 py-3 transition-colors hover:bg-accent/40 sm:px-5",
        isLive && "bg-red-500/[0.03]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-1.5">
          {isLive ? (
            <LiveChip label={liveTable?.status === "paused" ? "Break" : match.tableNo > 0 ? `Live · T${match.tableNo}` : "Live"} />
          ) : isDraw ? (
            <Chip tone="neutral">Draw</Chip>
          ) : finished ? (
            <Chip tone="neutral">FT</Chip>
          ) : (
            <UmbKickoffTime
              kickoffIso={match.kickoffIso}
              datetime={match.datetime}
              venueTimeZone={venueTimeZone}
              mode={mode}
              referenceDay={referenceDay}
              className="font-semibold text-foreground"
            />
          )}

          {countdown && (
            <Chip tone="amber" className="font-mono text-[10.5px]">
              {countdown}
            </Chip>
          )}

          <Chip tone="carom">{stage.label}</Chip>
          {match.groupName && <span className="font-mono">Grp {match.groupName}</span>}
          {!isLive && match.tableNo > 0 && <span className="font-mono">· T{match.tableNo}</span>}
          {hasShootout && <Chip tone="amber">SO</Chip>}
          {(isLive || finished) && (
            <span className="hidden sm:inline">
              ·{" "}
              <UmbKickoffTime
                kickoffIso={match.kickoffIso}
                datetime={match.datetime}
                venueTimeZone={venueTimeZone}
                mode={mode}
                referenceDay={referenceDay}
              />
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {liveWatchHref && (
            <a
              href={liveWatchHref}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 rounded border border-red-500/35 bg-red-500/10 px-2 py-0.5 font-semibold text-red-700 hover:bg-red-500/20 hover:no-underline dark:text-red-400"
            >
              <Tv className="size-3" aria-hidden="true" />
              Watch live
              <ExternalLink className="size-2.5 opacity-75" aria-hidden="true" />
            </a>
          )}
          {isLive && (
            <Link
              href="/umb/live"
              prefetch={false}
              className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline dark:text-red-400"
            >
              <Radio className="size-3" aria-hidden="true" />
              Live arena
            </Link>
          )}
          {matchDetailHref && (
            <Link
              href={matchDetailHref}
              prefetch={false}
              className="inline-flex items-center gap-1 font-medium text-[var(--pba)] hover:underline"
            >
              <FileBarChart2 className="size-3" aria-hidden="true" />
              {match.hasRecord ? "Scorecard" : "Details"}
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
              <ExternalLink className="size-2.5 opacity-70" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {/* Duel players */}
      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-3">
        {[p1, p2].map((pl, idx) => {
          const tbd = isPlayerTbd(pl);
          const other = idx === 0 ? p2 : p1;
          const liveSide = liveTable && alignPlayers(match.players, liveTable.players)[idx];
          const iso2 = pl && !tbd ? umbFlagCode(pl.nationality) : "";
          const isHighlightedCountry =
            highlightCountry !== "ALL" && Boolean(iso2) && iso2 === highlightCountry;
          const pbaCode = pl && !tbd ? pbaCodeByPlayerKey[umbPlayerLookupKey(pl)] : undefined;
          const won = finished && pl?.result === "WIN";
          const otherWon = finished && other?.result === "WIN";

          return (
            <div
              key={`${match.matchNo}-${idx}`}
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg border px-3 py-2",
                isHighlightedCountry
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
                    {liveSide?.isCurrent && liveTable?.status === "playing" && (
                      <span
                        className="size-2 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-500/30"
                        title="At the table"
                        aria-hidden="true"
                      />
                    )}
                    {pl!.playerNo > 0 ? (
                      <Link
                        href={`/umb/players/${pl!.playerNo}`}
                        prefetch={false}
                        className="group flex min-w-0 items-center gap-2 hover:no-underline"
                        title={formatUmbPlayerName(pl)}
                      >
                        <UmbPlayerAvatar
                          photoUrl={pl!.photoUrl}
                          name={formatUmbPlayerName(pl)}
                          size="xs"
                        />
                        <UmbCountryFlag code={pl!.nationality} />
                        <span
                          className={cn(
                            "truncate text-[13px] group-hover:text-[var(--pba)] group-hover:underline",
                            won || isHighlightedCountry
                              ? "font-semibold text-foreground"
                              : otherWon
                                ? "font-normal text-muted-foreground"
                                : "font-medium text-foreground",
                          )}
                        >
                          {formatUmbPlayerName(pl)}
                        </span>
                      </Link>
                    ) : (
                      <>
                        <UmbPlayerAvatar
                          photoUrl={pl!.photoUrl}
                          name={formatUmbPlayerName(pl)}
                          size="xs"
                        />
                        <UmbCountryFlag code={pl!.nationality} />
                        <span
                          className={cn(
                            "truncate text-[13px]",
                            won || isHighlightedCountry
                              ? "font-semibold text-foreground"
                              : otherWon
                                ? "font-normal text-muted-foreground"
                                : "font-medium text-foreground",
                          )}
                          title={formatUmbPlayerName(pl)}
                        >
                          {formatUmbPlayerName(pl)}
                        </span>
                      </>
                    )}
                    {liveSide && liveSide.currentRun > 0 && (
                      <span className="shrink-0 rounded bg-emerald-500/15 px-1 py-px font-mono text-[10.5px] font-semibold text-emerald-800 dark:text-emerald-300">
                        +{liveSide.currentRun}
                      </span>
                    )}
                    {pbaCode && (
                      <Link
                        href={`/players/${encodeURIComponent(pbaCode)}`}
                        prefetch={false}
                        className="shrink-0 rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--pba)] hover:underline"
                        title="View PBA Tour profile"
                      >
                        PBA ↗
                      </Link>
                    )}
                  </>
                )}
              </div>

              {!tbd && (finished || isLive) && (
                <div className="flex shrink-0 items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-[11px] text-muted-foreground">
                    {formatAvg(liveSide?.average ?? pl?.average)}
                  </span>
                  <span
                    className={cn(
                      "text-sm font-bold",
                      won || isLive ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {liveSide ? liveSide.score : (pl?.score ?? 0)}
                    {(pl?.extScore ?? 0) > 0 && (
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
