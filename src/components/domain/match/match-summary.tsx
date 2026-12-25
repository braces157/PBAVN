import { Fragment, type ReactNode } from "react";
import Link from "@/components/ui/link";
import { ArrowRight, BookOpen, ExternalLink, Radio } from "lucide-react";
import { Chip, LiveChip, cn } from "@/components/ui/primitives";
import { matchBalls, type Ball } from "@/lib/ball";
import { BALL_TONES } from "./ball-tones";
import { shortMatchDate } from "@/lib/match-highlights";
import { PlayerAvatar } from "@/components/ui/avatar";
import { isSingleGamePointsMatch, type AnalysedSet, type ComparisonRow, type MatchSummary } from "@/lib/match";

function parseSingleNumber(value: string): number {
  const trimmed = value.trim().replace(/%$/, "");
  if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

function HeaderPlayer({ ball, ballKnown, name, code, photo, won, average, total }: {
  ball: Ball;
  ballKnown: boolean;
  name: string;
  code: string | null;
  photo: string | null;
  won: boolean;
  average: number | null;
  total: string;
}) {
  const tone = BALL_TONES[ball];
  const label = (
    <>
      <span className={cn("mr-1.5 inline-block size-3 rounded-full align-[-1px]", tone.dot)} aria-hidden="true" />
      {name}
    </>
  );
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <PlayerAvatar path={photo} name={name} size="xl" className={cn("sm:!h-24 sm:!w-24", won && "ring-2 ring-emerald-500 ring-offset-2 ring-offset-card")} />
      <dt className={cn("mt-3 max-w-full text-sm font-semibold leading-tight [overflow-wrap:anywhere] sm:text-lg", tone.text)}>
        {code ? (
          <Link prefetch={false} href={`/players/${encodeURIComponent(code)}`} className="underline-offset-2 hover:underline">
            {label}
          </Link>
        ) : label}
      </dt>
      {won && <dd className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">Winner</dd>}
      <dd className="mt-1 text-xs leading-relaxed tabular-nums text-muted-foreground">
        {average !== null && <span className="block sm:inline">Average {average.toFixed(3)}<span className="hidden sm:inline"> · </span></span>}
        <span className="block sm:inline">{total}</span>
        {ballKnown && <span className="block">{tone.label}</span>}
      </dd>
    </div>
  );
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
  photos,
  fullNames,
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
  photos?: (string | null)[];
  fullNames?: string[];
}) {
  const sides = analysed[0]?.sides.length ?? 2;
  const names = Array.from({ length: sides }, (_, index) => fullNames?.[index] || (analysed[0]?.sides[index]?.name ?? ""));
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
  const shootout = summary.shootoutWinner !== null;
  const uniqueMaxPts = maxPts > 0 && displayScores.filter((p) => p === maxPts).length === 1;
  const pointsDecided =
    pointsFormat && analysed.length === 1 && (setsWon.some((won) => won > 0) || uniqueMaxPts);
  const decided = analysed.length > 0 && (majorityWon || shootout || pointsDecided);
  const isFinal = !live && decided;
  const uniqueMaxSets = maxWon > 0 && setsWon.filter((w) => w === maxWon).length === 1;
  const sideWon = (idx: number): boolean => {
    if (!isFinal) return false;
    if (shootout) return idx === summary.shootoutWinner;
    if (pointsFormat) return setsWon[idx] > 0 || (uniqueMaxPts && displayScores[idx] === maxPts);
    return uniqueMaxSets && setsWon[idx] === maxWon;
  };
  const h2hHref =
    sides === 2 && playerCodes?.[0] && playerCodes?.[1]
      ? `/compare?a=${encodeURIComponent(playerCodes[0])}&b=${encodeURIComponent(playerCodes[1])}`
      : null;

  const { balls, published } = matchBalls(analysed);
  const tones = names.map((_, index) => BALL_TONES[balls[index] ?? "white"]);
  const player = (index: number) => ({
    ball: balls[index] ?? "white",
    ballKnown: published,
    name: names[index] || `Player ${index + 1}`,
    code: playerCodes?.[index] ?? null,
    photo: photos?.[index] ?? null,
    won: sideWon(index),
    average: summary.average[index] ?? null,
    total: pointsFormat ? `${summary.totalInnings[index] ?? 0} innings` : `${summary.totalPoints[index] ?? 0} points`,
  });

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
          {summary.playedOn && <span className="text-xs text-muted-foreground">{shortMatchDate(summary.playedOn)}</span>}
          {live && <LiveChip label="Live" />}
          {liveControls}
          {isFinal && (
            <Chip
              tone="carom"
              title={shootout ? "Decided by sudden-death shootout" : undefined}
            >
              {shootout ? "Finished · Shootout" : "Finished"}
            </Chip>
          )}
        </div>
      </div>

      {sides === 2 ? (
        <dl className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 bg-card px-3 py-5 sm:gap-6 sm:px-6 sm:py-6">
          <HeaderPlayer {...player(0)} />
          <div className="self-center text-center">
            <dt className="text-xs text-muted-foreground">
              {pointsFormat ? "Points" : activeLiveSet ? (
                <span className="font-semibold text-red-700 dark:text-red-400">Set {activeLiveSet.setNo} points</span>
              ) : "Sets"}
            </dt>
            <dd>
              <span className="mt-1 flex items-center justify-center gap-2 sm:gap-4">
                {[0, 1].map((side) => (
                  <Fragment key={side}>
                    {side === 1 && <span className="text-2xl text-muted-foreground" aria-hidden="true">–</span>}
                    <span
                      className={cn(
                        "tnum text-5xl font-bold leading-none tabular-nums sm:text-6xl",
                        sideWon(1 - side) ? "text-muted-foreground" : "text-foreground",
                      )}
                    >
                      {displayScores[side]}
                    </span>
                  </Fragment>
                ))}
              </span>
              {activeLiveSet && !pointsFormat && (
                <span className="mt-2 block text-xs text-muted-foreground">Sets {setsWon[0]}–{setsWon[1]}</span>
              )}
            </dd>
          </div>
          <HeaderPlayer {...player(1)} />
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
                    tones[index].text,
                  )}
                >
                  <span
                    className={cn("inline-block size-2 shrink-0 rounded-full", tones[index].dot)}
                    aria-hidden="true"
                  />
                  {playerCodes?.[index] ? (
                    <Link
                      prefetch={false}
                      href={`/players/${encodeURIComponent(playerCodes[index])}`}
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
                      won ? cn("font-bold", tones[index].text) : "text-foreground",
                    )}
                  >
                    {setsWon[index]}
                  </span>
                  <span className="font-mono text-[12px] uppercase tracking-wider text-muted-foreground">sets</span>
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
                  <span className="mr-1 text-[12px] font-semibold">S{set.setNo}</span>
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
            Compare players
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          </Link>
        )}
        <a
          href={officialUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px] sm:px-2.5"
        >
          Official scoresheet
          <ExternalLink className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only"> (opens in new tab)</span>
        </a>
        <Link
          href="/about#rules"
          className="inline-flex min-h-[38px] items-center gap-1.5 px-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:no-underline sm:ml-auto sm:min-h-[32px]"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Rules &amp; terms
        </Link>
      </div>
    </section>
  );
}

/** Plain names for the published totals; the first five decide how a match went. */
const STATS: Record<string, { label: string; hint?: string; key?: boolean }> = {
  average: { label: "Average", hint: "Points per inning", key: true },
  "high run": { label: "Best run", hint: "Most points in one turn", key: true },
  "attack success": { label: "Shot success", hint: "Shots that scored", key: true },
  "long-run rate": { label: "Long runs", hint: "Innings with 5+ points", key: true },
  "bank-shot rate": { label: "Bank shots", hint: "Share of all points", key: true },
  "1-point": { label: "1-point shots" },
  "2-point": { label: "2-point (bank) shots" },
  inning: { label: "Innings" },
  point: { label: "Points" },
  "set score": { label: "Sets won" },
  sets: { label: "Sets won" },
};

export function MatchTotals({ rows, names, balls }: { rows: ComparisonRow[]; names: string[]; balls: Ball[] }) {
  if (rows.length === 0) return null;
  const tones = [0, 1].map((index) => BALL_TONES[balls[index] ?? "white"]);
  const stats = rows.map((row) => ({ row, info: STATS[row.label.toLowerCase()] ?? { label: row.label } }));
  const value = (row: ComparisonRow, side: "left" | "right") => (
    <span
      className={cn(
        "w-16 shrink-0 tabular-nums",
        side === "right" && "text-right",
        row.better === side && !/^innings?$/i.test(row.label) ? cn("font-bold", tones[side === "left" ? 0 : 1].text) : "text-muted-foreground",
      )}
    >
      {row[side]}
    </span>
  );

  return (
    <section aria-label="Match stats" className="overflow-hidden rounded-xl border border-border bg-card">
      <h2 className="px-4 pt-4 text-base font-semibold text-foreground">Match stats</h2>
      <div className="flex items-start justify-between gap-4 border-b border-border/60 px-4 pb-3 pt-2 text-xs font-semibold">
        {[0, 1].map((index) => (
          <span key={index} className={cn("min-w-0 leading-tight", tones[index].text, index === 1 && "text-right")}>
            <span className={cn("mr-1.5 inline-block size-2 rounded-full", tones[index].dot)} aria-hidden="true" />
            {names[index] || `Player ${index + 1}`}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-border/60">
        {stats.filter(({ info }) => info.key).map(({ row, info }) => {
          const left = parseSingleNumber(row.left);
          const right = parseSingleNumber(row.right);
          const share = left + right > 0 ? (left / (left + right)) * 100 : null;
          return (
            <li key={row.label} className="px-4 py-3">
              <div className="flex items-center justify-between gap-2 text-base">
                {value(row, "left")}
                <span className="text-center">
                  <span className="block text-sm font-medium leading-tight text-foreground">{info.label}</span>
                  <span className="block text-[12px] leading-tight text-muted-foreground">{info.hint}</span>
                </span>
                {value(row, "right")}
              </div>
              {share !== null && (
                <div className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                  <span className={row.better === "left" ? tones[0].bar : "bg-muted-foreground/30"} style={{ width: `${share}%` }} />
                  <span className={row.better === "right" ? tones[1].bar : "bg-muted-foreground/30"} style={{ width: `${100 - share}%` }} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <ul className="border-t border-border bg-secondary/30 py-2 text-sm">
        {stats.filter(({ info }) => !info.key).map(({ row, info }) => (
          <li key={row.label} className="flex items-center justify-between gap-2 px-4 py-1.5">
            {value(row, "left")}
            <span className="text-center text-xs text-muted-foreground">{info.label}</span>
            {value(row, "right")}
          </li>
        ))}
      </ul>
    </section>
  );
}
