import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ExternalLink, Radio } from "lucide-react";
import { Chip, LiveChip, cn } from "@/components/ui/primitives";
import { isSingleGamePointsMatch, type AnalysedSet, type ComparisonRow, type MatchSummary } from "@/lib/match";

const TONES = [
  "text-zinc-900 dark:text-zinc-100",
  "text-red-700 dark:text-red-400",
  "text-sky-700 dark:text-sky-400",
  "text-amber-700 dark:text-amber-400",
];

const BALL_DOTS = [
  "bg-white border border-zinc-600/80 shadow-xs dark:border-white/40",
  "bg-red-600 ring-1 ring-red-500/30 dark:bg-red-500",
  "bg-sky-600 dark:bg-sky-400",
  "bg-amber-600 dark:bg-amber-400",
];

function parseSingleNumber(value: string): number {
  const trimmed = value.trim().replace(/%$/, "");
  if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

export function MatchHeader({
  analysed,
  summary,
  round,
  eventTitle,
  eventHref,
  officialUrl,
  watchUrl,
  live = false,
  liveControls,
  setNav,
  playerCodes,
}: {
  analysed: AnalysedSet[];
  summary: MatchSummary;
  round: string | null;
  eventTitle: string | null;
  eventHref: string | null;
  officialUrl: string;
  watchUrl: string | null;
  live?: boolean;
  liveControls?: ReactNode;
  setNav?: ReactNode;
  playerCodes?: (string | null)[];
}) {
  const sides = analysed[0]?.sides.length ?? 2;
  const names = Array.from({ length: sides }, (_, index) => analysed[0]?.sides[index]?.name ?? "");
  const setsWon = Array.from({ length: sides }, (_, index) => summary.setsWon[index] ?? 0);
  const pointsFormat = isSingleGamePointsMatch(analysed);
  const raceTarget = analysed[0]?.target ?? null;
  const activeLiveSet =
    live && !pointsFormat && analysed.length > 0
      ? ([...analysed].reverse().find((s) => s.winner === null) ?? analysed[analysed.length - 1])
      : null;
  const liveSetPoints = activeLiveSet
    ? Array.from({ length: sides }, (_, index) => activeLiveSet.sides[index]?.points ?? 0)
    : null;
  const displayScores = pointsFormat
    ? Array.from({ length: sides }, (_, index) => summary.totalPoints[index] ?? 0)
    : liveSetPoints ?? setsWon;
  const maxWon = setsWon.length > 0 ? Math.max(...setsWon) : 0;
  const maxPts = displayScores.length > 0 ? Math.max(...displayScores) : 0;
  const majorityWon = setsWon.some((won) => won * 2 > analysed.length);
  const isShootoutTie =
    !pointsFormat && sides === 2 && analysed.length === 4 && setsWon[0] === 2 && setsWon[1] === 2;
  const uniqueMaxPts = maxPts > 0 && displayScores.filter((p) => p === maxPts).length === 1;
  const pointsDecided =
    pointsFormat && analysed.length === 1 && (setsWon.some((won) => won > 0) || uniqueMaxPts);
  const decided = analysed.length > 0 && (majorityWon || isShootoutTie || pointsDecided);
  const isFinal = !live && decided;
  const uniqueMaxSets = maxWon > 0 && setsWon.filter((w) => w === maxWon).length === 1;
  const sideWon = (idx: number): boolean => {
    if (!isFinal || isShootoutTie) return false;
    if (pointsFormat) return setsWon[idx] > 0 || (uniqueMaxPts && displayScores[idx] === maxPts);
    return uniqueMaxSets && setsWon[idx] === maxWon;
  };
  const h2hHref =
    sides === 2 && playerCodes?.[0] && playerCodes?.[1]
      ? `/compare?a=${encodeURIComponent(playerCodes[0])}&b=${encodeURIComponent(playerCodes[1])}`
      : null;

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card" aria-label="Match scorecard">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-sm font-semibold text-foreground">
            {eventTitle ? (
              eventHref ? (
                <Link href={eventHref} className="transition-colors hover:underline">
                  {eventTitle}
                </Link>
              ) : (
                eventTitle
              )
            ) : (
              names.filter(Boolean).join(" vs ") || "Match Scorecard"
            )}
          </h1>
          {round && <Chip tone="neutral">{round}</Chip>}
          {pointsFormat && (
            <Chip tone="neutral">
              {raceTarget === 25 ? "25 pts · 50 min" : `${raceTarget} pts`}
            </Chip>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {summary.playedOn && <span className="font-mono text-xs tabular-nums text-muted-foreground">{summary.playedOn}</span>}
          {live && <LiveChip label="Live" />}
          {liveControls}
          {isFinal && (
            <Chip
              tone="carom"
              title={isShootoutTie ? "Decided by sudden-death shootout (2–2 tie)" : undefined}
            >
              {isShootoutTie ? "FT · SO" : "FT"}
            </Chip>
          )}
        </div>
      </div>

      {sides === 2 ? (
        <dl className="grid grid-cols-1 items-center gap-3 bg-card px-4 py-5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-5 sm:px-6">
          <div className="min-w-0">
            <dt
              className={cn(
                "flex min-w-0 items-center gap-2 text-base font-semibold leading-snug sm:text-lg",
                sideWon(0) ? "font-bold text-zinc-950 dark:text-white" : "text-zinc-900 dark:text-zinc-100",
              )}
            >
              <span
                className={cn("inline-block size-2.5 shrink-0 rounded-full", BALL_DOTS[0])}
                title="White cue ball"
                aria-hidden="true"
              />
              {playerCodes?.[0] ? (
                <Link
                  prefetch={false}
                  href={`/players/${encodeURIComponent(playerCodes[0])}`}
                  className="break-words underline-offset-2 transition-colors hover:underline"
                >
                  {names[0] || "Player 1"}
                </Link>
              ) : (
                <span className="break-words">{names[0] || "Player 1"}</span>
              )}
            </dt>
            {summary.average[0] !== null && summary.average[0] !== undefined && (
              <dd className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
                <abbr title="Points per inning (Average)" className="cursor-help no-underline">
                  AVG
                </abbr>{" "}
                {summary.average[0].toFixed(3)} ·{" "}
                {pointsFormat ? (
                  <>
                    {summary.totalInnings[0] ?? 0}{" "}
                    <abbr title="Innings" className="cursor-help no-underline">
                      inn
                    </abbr>
                  </>
                ) : (
                  `${summary.totalPoints[0] ?? 0} pts`
                )}
              </dd>
            )}
          </div>
          <div>
            <dt className="sr-only">
              {pointsFormat
                ? "Points score"
                : activeLiveSet
                  ? `Set ${activeLiveSet.setNo} points and sets won`
                  : "Sets score"}
            </dt>
            <dd className="flex flex-col items-center rounded-lg border border-border bg-secondary/50 px-3.5 py-2 sm:px-4">
              {activeLiveSet && (
                <span className="mb-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                  Set {activeLiveSet.setNo}
                </span>
              )}
              <div className="flex items-center gap-2 sm:gap-3">
                <span
                  className={cn(
                    "tnum font-mono text-3xl font-semibold leading-none tabular-nums sm:text-4xl",
                    sideWon(0)
                      ? "font-bold text-zinc-950 dark:text-white"
                      : sideWon(1)
                        ? "text-muted-foreground"
                        : "text-foreground",
                  )}
                >
                  {displayScores[0]}
                </span>
                <span className="text-lg font-medium text-muted-foreground" aria-hidden="true">–</span>
                <span
                  className={cn(
                    "tnum font-mono text-3xl font-semibold leading-none tabular-nums sm:text-4xl",
                    sideWon(1)
                      ? "font-bold text-red-700 dark:text-red-400"
                      : sideWon(0)
                        ? "text-muted-foreground"
                        : "text-red-700 dark:text-red-400",
                  )}
                >
                  {displayScores[1]}
                </span>
              </div>
              {pointsFormat ? (
                <span className="mt-1 font-mono text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                  Points
                </span>
              ) : activeLiveSet ? (
                <span className="mt-1 font-mono text-[11px] font-medium text-muted-foreground">
                  Sets: {setsWon[0]}–{setsWon[1]}
                </span>
              ) : (
                <span className="mt-1 font-mono text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                  Sets
                </span>
              )}
            </dd>
          </div>
          <div className="min-w-0 sm:text-right">
            <dt
              className={cn(
                "flex min-w-0 items-center gap-2 text-base font-semibold leading-snug sm:justify-end sm:text-lg",
                sideWon(1) ? "font-bold text-red-700 dark:text-red-400" : "text-red-700 dark:text-red-400",
              )}
            >
              {playerCodes?.[1] ? (
                <Link
                  prefetch={false}
                  href={`/players/${encodeURIComponent(playerCodes[1])}`}
                  className="break-words underline-offset-2 transition-colors hover:underline"
                >
                  {names[1] || "Player 2"}
                </Link>
              ) : (
                <span className="break-words">{names[1] || "Player 2"}</span>
              )}
              <span
                className={cn("inline-block size-2.5 shrink-0 rounded-full", BALL_DOTS[1])}
                title="Red cue ball"
                aria-hidden="true"
              />
            </dt>
            {summary.average[1] !== null && summary.average[1] !== undefined && (
              <dd className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
                <abbr title="Points per inning (Average)" className="cursor-help no-underline">
                  AVG
                </abbr>{" "}
                {summary.average[1].toFixed(3)} ·{" "}
                {pointsFormat ? (
                  <>
                    {summary.totalInnings[1] ?? 0}{" "}
                    <abbr title="Innings" className="cursor-help no-underline">
                      inn
                    </abbr>
                  </>
                ) : (
                  `${summary.totalPoints[1] ?? 0} pts`
                )}
              </dd>
            )}
          </div>
        </dl>
      ) : (
        <dl className="grid grid-cols-2 divide-x divide-border/60 bg-card">
          {names.map((name, index) => {
            const won = sideWon(index);
            const avg = summary.average[index];
            return (
              <div
                key={`${name}-${index}`}
                className={cn(
                  "flex flex-col justify-between px-4 py-4 sm:px-5",
                  index % 2 === 1 ? "items-end text-right" : "items-start text-left",
                )}
              >
                <dt
                  className={cn(
                    "inline-flex max-w-full items-center gap-1.5 text-base font-semibold",
                    TONES[index] ?? "text-foreground",
                  )}
                >
                  <span
                    className={cn("inline-block size-2 shrink-0 rounded-full", BALL_DOTS[index] ?? BALL_DOTS[0])}
                    aria-hidden="true"
                  />
                  {playerCodes?.[index] ? (
                    <Link
                      prefetch={false}
                      href={`/players/${encodeURIComponent(playerCodes[index]!)}`}
                      className="truncate underline-offset-2 transition-colors hover:underline"
                    >
                      {name || `Player ${index + 1}`}
                    </Link>
                  ) : (
                    <span className="truncate">{name || `Player ${index + 1}`}</span>
                  )}
                </dt>
                <dd className="mt-2 flex items-baseline gap-2">
                  <span
                    className={cn(
                      "font-mono text-3xl font-semibold leading-none tabular-nums",
                      won ? cn("font-bold", TONES[index] ?? "text-foreground") : "text-foreground",
                    )}
                  >
                    {setsWon[index]}
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">sets</span>
                </dd>
                {avg !== null && avg !== undefined && (
                  <dd className="mt-1.5 font-mono text-xs tabular-nums text-muted-foreground">
                    <abbr title="Points per inning (Average)" className="cursor-help no-underline">
                      AVG
                    </abbr>{" "}
                    {avg.toFixed(3)} · {summary.totalPoints[index] ?? 0} pts
                  </dd>
                )}
              </div>
            );
          })}
        </dl>
      )}

      {analysed.length > 0 && setNav !== null && (
        <div className="border-t border-border/60 px-4 py-3">
          {setNav ? (
            setNav
          ) : (
            <ol className="flex flex-wrap gap-1.5 font-mono tabular-nums">
              {analysed.map((set) => (
                <li
                  key={set.setNo}
                  className="rounded-md border border-border bg-secondary/50 px-2.5 py-1 text-xs text-muted-foreground"
                >
                  <span className="mr-1 text-[10px] font-semibold">S{set.setNo}</span>
                  {set.sides.map((side, index) => (
                    <span key={side.index} className={index > 0 ? "ml-1" : undefined}>
                      {index > 0 && <span className="mr-1 text-muted-foreground">–</span>}
                      <span className={side.won ? "font-semibold text-foreground" : "text-muted-foreground"}>
                        {side.points}
                      </span>
                    </span>
                  ))}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 bg-secondary/30 px-4 py-2.5">
        {watchUrl ? (
          <a
            href={watchUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-500/20 hover:no-underline sm:min-h-[32px] sm:px-2.5 dark:text-rose-400"
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            Watch broadcast
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            <span className="sr-only"> (opens in new tab)</span>
          </a>
        ) : null}
        {h2hHref && (
          <Link
            href={h2hHref}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px] sm:px-2.5"
          >
            Compare H2H
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          </Link>
        )}
        <a
          href={officialUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px] sm:px-2.5"
        >
          Official sheet
          <ExternalLink className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only"> (opens in new tab)</span>
        </a>
        <Link
          href="/about#rules"
          className="inline-flex min-h-[38px] items-center gap-1.5 px-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:no-underline sm:ml-auto sm:min-h-[32px]"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Rules &amp; Glossary
        </Link>
      </div>
    </section>
  );
}

export function MatchTotals({
  rows,
  names,
}: {
  rows: ComparisonRow[];
  names: string[];
}) {
  if (rows.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border bg-secondary/40 px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">Match Stats</h2>
      </div>
      <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-card px-4 py-2 text-xs font-semibold text-foreground">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-zinc-900 dark:text-zinc-100">
          <span className={cn("inline-block size-2.5 shrink-0 rounded-full", BALL_DOTS[0])} aria-hidden="true" />
          <span className="truncate">{names[0] || "Player 1"}</span>
        </span>
        <span className="inline-flex min-w-0 items-center justify-end gap-1.5 text-right text-red-700 dark:text-red-400">
          <span className="truncate">{names[1] || "Player 2"}</span>
          <span className={cn("inline-block size-2.5 shrink-0 rounded-full", BALL_DOTS[1])} aria-hidden="true" />
        </span>
      </div>
      <ul className="divide-y divide-border/60">
        {rows.map((row) => {
          const isCategorical = /result|win|lose|outcome/i.test(row.label);
          const leftNum = isCategorical ? Number.NaN : parseSingleNumber(String(row.left));
          const rightNum = isCategorical ? Number.NaN : parseSingleNumber(String(row.right));
          const bothNumeric = Number.isFinite(leftNum) && Number.isFinite(rightNum) && leftNum + rightNum > 0;
          const leftPct = bothNumeric ? (leftNum / (leftNum + rightNum)) * 100 : 50;

          return (
            <li key={row.label} className="px-4 py-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span
                  className={cn(
                    "w-16 text-left font-mono tabular-nums",
                    row.better === "left"
                      ? "font-semibold text-zinc-900 dark:text-zinc-100"
                      : "text-muted-foreground",
                  )}
                >
                  {row.left}
                </span>
                <span className="text-center text-xs font-medium text-muted-foreground">{row.label}</span>
                <span
                  className={cn(
                    "w-16 text-right font-mono tabular-nums",
                    row.better === "right"
                      ? "font-semibold text-red-700 dark:text-red-400"
                      : "text-muted-foreground",
                  )}
                >
                  {row.right}
                </span>
              </div>
              {bothNumeric && (
                <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <span
                    className={
                      row.better === "left" ? "bg-zinc-800 dark:bg-zinc-100" : "bg-muted-foreground/30"
                    }
                    style={{ width: `${leftPct}%` }}
                  />
                  <span
                    className={
                      row.better === "right" ? "bg-red-600 dark:bg-red-500" : "bg-muted-foreground/30"
                    }
                    style={{ width: `${100 - leftPct}%` }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
