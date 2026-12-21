import Link from "next/link";
import { ArrowRight, ExternalLink, Film, PlayCircle, Tv } from "lucide-react";
import type { UmbLiveStream, UmbLiveTable, UmbMatch } from "@/lib/umb/types";
import { grouped } from "@/lib/format";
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
  soopVodUrl,
  umbFlagCode,
  umbPlayerLookupKey,
  type UmbTzMode,
} from "./umb-format";
import { resolveWatchLink } from "./umb-watch-link";

export function ScheduleMatchListItem({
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
