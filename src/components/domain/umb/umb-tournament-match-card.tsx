import Link from "next/link";
import { ArrowRight, ExternalLink, FileBarChart2, Film, PlayCircle } from "lucide-react";
import type { UmbMatch } from "@/lib/umb/types";
import { Chip, LiveChip, cn } from "@/components/ui/primitives";
import {
  isMatchFinished,
  isMatchLive,
  isPlayerTbd,
  soopVodUrl,
  umbPlayerLookupKey,
  type UmbTzMode,
} from "./umb-format";
import { UmbMatchPlayerRow } from "./umb-match-player-row";
import { UmbKickoffTime } from "./umb-time";

export function UmbTournamentMatchCard({
  match,
  gameNo,
  venueTimeZone,
  mode,
  highlightCountry,
  pbaCodeByPlayerKey,
}: {
  match: UmbMatch;
  gameNo: number;
  venueTimeZone: string | null;
  mode: UmbTzMode;
  highlightCountry: string;
  pbaCodeByPlayerKey: Record<string, string>;
}) {
  const live = isMatchLive(match);
  const finished = isMatchFinished(match);
  const vodHref = soopVodUrl(match.replayNo);
  const highlightHref = soopVodUrl(match.highlightNo);
  const p1 = match.players[0];
  const p2 = match.players[1];
  const hasShootout = (p1?.extScore ?? 0) > 0 || (p2?.extScore ?? 0) > 0;
  const isDraw = finished && p1?.result === "DRAW" && p2?.result === "DRAW";

  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border bg-card transition-colors",
        live ? "border-red-500/40" : "border-border hover:border-foreground/20",
      )}
    >
      {/* Top meta strip */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-secondary/35 px-3.5 py-2 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-1.5">
          {live ? (
            <LiveChip label="Live" />
          ) : isDraw ? (
            <Chip tone="neutral">Draw</Chip>
          ) : finished ? (
            <Chip tone="neutral">FT</Chip>
          ) : (
            <Chip tone="amber">Scheduled</Chip>
          )}
          {hasShootout && (
            <Chip tone="amber" title="Penalty shootout">
              SO {p1?.extScore ?? 0}–{p2?.extScore ?? 0}
            </Chip>
          )}
          {match.tableNo > 0 && (
            <span className="font-mono tabular-nums">T{match.tableNo}</span>
          )}
          {match.groupName && (
            <span className="font-mono">· Grp {match.groupName}</span>
          )}
        </div>

        {(match.kickoffIso || match.datetime) && (
          <UmbKickoffTime
            kickoffIso={match.kickoffIso}
            datetime={match.datetime}
            venueTimeZone={venueTimeZone}
            mode={mode}
            showDate
          />
        )}
      </header>

      {/* Player rows */}
      <div className="divide-y divide-border/60">
        {[p1, p2].map((player, idx) => {
          if (!player) return null;
          const other = idx === 0 ? p2 : p1;
          const pbaCode = !isPlayerTbd(player)
            ? (pbaCodeByPlayerKey[umbPlayerLookupKey(player)] ?? null)
            : null;
          return (
            <UmbMatchPlayerRow
              key={`${match.matchNo}-${idx}-${player.playerNo}`}
              player={player}
              otherWon={other?.result === "WIN"}
              showStats={finished || live}
              highlightCountry={highlightCountry}
              pbaCode={pbaCode}
            />
          );
        })}
      </div>

      {/* Action footer */}
      {(match.hasRecord || vodHref || highlightHref) && (
        <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-secondary/20 px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {vodHref && (
              <a
                href={vodHref}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline"
              >
                <PlayCircle className="size-3.5" aria-hidden="true" />
                <span>SOOP VOD</span>
                <ExternalLink className="size-3 opacity-70" aria-hidden="true" />
              </a>
            )}
            {highlightHref && (
              <a
                href={highlightHref}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline"
              >
                <Film className="size-3.5" aria-hidden="true" />
                <span>Highlight</span>
                <ExternalLink className="size-3 opacity-70" aria-hidden="true" />
              </a>
            )}
          </div>

          {match.hasRecord && (
            <Link
              href={`/umb/matches/${match.matchNo}?game=${gameNo}`}
              prefetch={false}
              className="ml-auto inline-flex items-center gap-1 font-semibold text-[var(--pba)] hover:underline"
            >
              <FileBarChart2 className="size-3.5" aria-hidden="true" />
              <span>Inning Scorecard</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          )}
        </footer>
      )}
    </article>
  );
}
