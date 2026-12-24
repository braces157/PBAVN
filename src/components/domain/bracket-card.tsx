import Link from "next/link";
import { Radio } from "lucide-react";
import type { BracketNode } from "@/lib/bracket-tree";
import { cn } from "@/components/ui/primitives";
import { PlayerAvatar } from "@/components/ui/avatar";
import type { PlayerCard } from "@/lib/pba/player-cards";
import { KickoffTime } from "@/components/site/kickoff-time";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatMatchDate(
  stamp: string | null | undefined,
): { dateShort?: string; clock?: string; isoDate?: string; full: string; iso?: string } | null {
  if (!stamp) return null;
  const trimmed = stamp.trim();
  const fullMatch = /^(?:(\d{2})|(\d{4}))-(\d{2})-(\d{2})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(trimmed);
  if (fullMatch) {
    const [, yy, yyyy, mm, dd, hh, min] = fullMatch;
    const year = yyyy ? Number(yyyy) : 2000 + Number(yy);
    const monthIdx = Number(mm) - 1;
    const day = Number(dd);
    const monthName = MONTHS[monthIdx];
    if (!monthName || day < 1 || day > 31) return null;
    const dateShort = `${monthName} ${day}`;
    const dateFull = `${monthName} ${day}, ${year}`;
    const isoDate = `${year}-${mm}-${dd}`;
    if (hh !== undefined && min !== undefined) {
      const clock = `${hh.padStart(2, "0")}:${min}`;
      return {
        dateShort,
        clock,
        isoDate,
        full: `${dateFull} · ${clock} KST`,
        iso: `${isoDate}T${clock}:00+09:00`,
      };
    }
    return { dateShort, isoDate, full: dateFull, iso: isoDate };
  }
  const clockOnly = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (clockOnly) {
    const clock = `${clockOnly[1].padStart(2, "0")}:${clockOnly[2]}`;
    return { clock, full: `${clock} KST` };
  }
  return null;
}

export function BracketCard({
  node,
  tourCode,
  eventSeq,
  highlighted,
  dimmed,
  isLive,
  fullWidth = false,
  compact = false,
  players,
}: {
  node: BracketNode;
  tourCode: string;
  eventSeq: string;
  highlighted: boolean;
  dimmed: boolean;
  isLive: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  players: Record<string, PlayerCard>;
}) {
  const hasScorecard = Boolean(node.match?.pstCode);
  const fixtureHref =
    node.match && !hasScorecard
      ? `/fixtures?${new URLSearchParams({
          seq: eventSeq,
          round: node.round,
          match: String(node.displayMatchNo),
          home: node.sides[0]?.name ?? "TBD",
          away: node.sides[1]?.name ?? "TBD",
          ...(node.match.scheduledAt ? { at: node.match.scheduledAt } : {}),
          ...(node.match.table ? { table: node.match.table } : {}),
          ...(node.sides[0]?.memCode ? { a: node.sides[0].memCode } : {}),
          ...(node.sides[1]?.memCode ? { b: node.sides[1].memCode } : {}),
        }).toString()}`
      : null;
  const href =
    node.match && hasScorecard
      ? `/matches/${node.match.pstCode}?tour=${encodeURIComponent(tourCode)}&seq=${encodeURIComponent(eventSeq)}&round=${encodeURIComponent(node.round)}${isLive ? "&live=1" : ""}`
      : fixtureHref;

  const hasProjected = node.sides.some((s) => s.projected);
  const allPlaceholder = node.sides.every((s) => s.placeholder);
  const winnerAvg = node.decided ? node.sides.find((s) => s.won)?.average ?? null : null;
  const matchDate = formatMatchDate(node.match?.scheduledAt);

  const inner = (
    <div
      data-traced={highlighted ? "true" : undefined}
      className={cn(
        "overflow-hidden rounded-lg border transition-all",
        fullWidth ? "w-full" : compact ? "w-[196px] shrink-0" : "w-[238px] shrink-0",
        highlighted
          ? "border-emerald-500 bg-card ring-2 ring-emerald-500/25"
          : isLive
            ? "border-red-500/60 bg-card ring-1 ring-red-500/20"
            : node.match
              ? "border-border bg-card hover:border-foreground/40"
              : hasProjected
                ? "border-border/80 bg-secondary/35"
                : "border-dashed border-border/70 bg-secondary/15",
        dimmed && "opacity-35",
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between gap-2 border-b border-border/50 bg-secondary/40 text-[12px]",
          compact ? "px-2 py-0.5" : "px-2.5 py-1",
        )}
      >
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="font-mono font-semibold tabular-nums text-muted-foreground">
            <span className="sr-only">Match </span>#{node.displayMatchNo}
          </span>
          {isLive && (
            <span className="inline-flex items-center gap-1 font-mono font-semibold text-red-700 dark:text-red-400">
              <Radio className="size-2.5" aria-hidden="true" />
              LIVE
            </span>
          )}
          {node.isShootout && (
            <span
              title="Decided by sudden-death shootout (2–2 tie)"
              className="rounded bg-amber-500/20 px-1 py-0 text-[12px] font-semibold uppercase text-amber-800 dark:text-amber-300"
            >
              SO
            </span>
          )}
        </div>
        {matchDate ? (
          matchDate.clock ? (
            <KickoffTime
              clock={matchDate.clock}
              date={matchDate.isoDate}
              iso={matchDate.iso}
              showDate={matchDate.dateShort ? "short" : false}
              className="min-w-0 truncate text-[12px] text-muted-foreground"
            />
          ) : (
            <time
              dateTime={matchDate.iso}
              title={matchDate.full}
              className="truncate font-mono tabular-nums text-muted-foreground"
            >
              {matchDate.dateShort}
            </time>
          )
        ) : (
          <span className="truncate font-mono tabular-nums text-muted-foreground">
            {node.match?.table ?? (hasProjected ? "Next round" : allPlaceholder ? "Pending" : "")}
          </span>
        )}
      </div>

      <div className="divide-y divide-border/40">
        {node.sides.map((side, idx) => {
          const player = players[side.memCode || side.name.trim().toLowerCase()];
          const name = player?.name ?? side.name;
          return (
          <div
            key={idx}
            className={cn(
              "flex items-center justify-between gap-2",
              compact ? "px-2 py-1 text-[12px]" : "px-2.5 py-1.5 text-xs",
              side.won && node.decided && "bg-emerald-500/6",
            )}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              {side.placeholder ? (
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-border" />
              ) : (
                !compact && <PlayerAvatar path={player?.photo} name={name} size="xs" className="!h-5 !w-5" />
              )}
              <span
                title={name}
                className={cn(
                  "truncate leading-tight",
                  side.placeholder
                    ? "italic text-muted-foreground"
                    : side.projected
                      ? "font-medium text-foreground"
                      : node.decided && !side.won
                        ? "text-muted-foreground"
                        : side.won
                          ? "font-semibold text-foreground"
                          : "font-medium text-foreground",
                )}
              >
                {name}
              </span>
            </div>

            <span
              className={cn(
                "shrink-0 font-mono text-xs tabular-nums",
                side.won && node.decided
                  ? "font-bold text-emerald-700 dark:text-emerald-400"
                  : "text-muted-foreground",
              )}
            >
              {side.sets !== null ? (
                <>
                  {side.sets}
                  {node.isPointsRound && <span className="ml-0.5 text-[12px] font-normal">p</span>}
                </>
              ) : (
                "–"
              )}
            </span>
          </div>
          );
        })}
      </div>

      {!compact && (
        <div className="flex items-center justify-between gap-2 border-t border-border/40 bg-secondary/20 px-2.5 py-0.5 font-mono text-[12px] tabular-nums text-muted-foreground">
          <span className="truncate">
            {node.match
              ? hasScorecard
                ? node.match.table || "Match card"
                : "Scheduled"
              : hasProjected
                ? "Awaiting schedule"
                : "TBD"}
          </span>
          {winnerAvg !== null ? (
            <span className="shrink-0">AVG {winnerAvg.toFixed(3)}</span>
          ) : isLive ? (
            <span className="shrink-0 text-red-700 dark:text-red-400">In progress</span>
          ) : fixtureHref ? (
            <span className="shrink-0">Fixture →</span>
          ) : null}
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={cn(
          "block rounded-lg hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          fullWidth && "w-full",
        )}
      >
        {inner}
      </Link>
    );
  }
  return inner;
}
