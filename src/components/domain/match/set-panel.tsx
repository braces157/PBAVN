"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Chip, cn } from "@/components/ui/primitives";
import { InningTable } from "./inning-table";
import { ProgressionChart } from "./progression-chart";
import type { AnalysedSet } from "@/lib/match";

/** 3-cushion White Ball (P1) vs Red Ball (P2) text tones (AA-safe in Light & Dark). */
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

export function SetPanel({ set }: { set: AnalysedSet }) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const winnerIdx = set.winner;
  const winner = winnerIdx === null ? null : set.sides[winnerIdx];
  const perfectQSide = set.sides.find(
    (side) => side.won && side.innings === 1 && set.target !== null && side.points >= set.target,
  );
  const isDecider = (set.setNo === 5 || set.setNo === 7) && (set.target === 11 || set.target === 9);

  return (
    <section
      id={`set-${set.setNo}`}
      className="scroll-mt-32 overflow-hidden rounded-xl border border-border bg-card"
      aria-labelledby={`set-${set.setNo}-title`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={`set-${set.setNo}-title`} className="text-sm font-semibold text-foreground">
            Set {set.setNo}
          </h2>
          {set.gameType && (
            <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-wide text-muted-foreground">
              {set.target !== null ? `Race to ${set.target}${isDecider ? " · Decider" : ""}` : set.gameType}
            </span>
          )}
          {perfectQSide && (
            <Chip tone="gold" title="Perfect Q: cleared the entire set in 1 single inning (₩10M–₩20M special award)">
              ★ Perfect Q
            </Chip>
          )}
          {set.playedOn && <span className="font-mono text-xs tabular-nums text-muted-foreground">{set.playedOn}</span>}
        </div>
        {winner && winnerIdx !== null && (
          <Chip tone="carom">
            <span
              className={cn("inline-block size-2 shrink-0 rounded-full", BALL_DOTS[winnerIdx] ?? BALL_DOTS[0])}
              aria-hidden="true"
            />
            {winner.name} · {winner.points}
          </Chip>
        )}
      </header>

      <div className="divide-y divide-border/60">
        {set.sides.map((side, index) => (
          <div key={side.index} className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-x-3">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span
                className={cn("inline-block size-2.5 shrink-0 rounded-full", BALL_DOTS[index] ?? BALL_DOTS[0])}
                title={index === 0 ? "White cue ball" : index === 1 ? "Red cue ball" : undefined}
                aria-hidden="true"
              />
              <span className={cn("text-sm font-semibold", TONES[index] ?? "text-foreground")}>
                {side.name || `Player ${index + 1}`}
              </span>
              {side.broke && (
                <span className="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  <abbr title="First player to break in this set" className="cursor-help no-underline">
                    Break
                  </abbr>
                </span>
              )}
              {side.won && (
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider",
                    index === 1
                      ? "bg-red-700 text-white dark:bg-red-600 dark:text-white"
                      : "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950",
                  )}
                >
                  Won
                </span>
              )}
            </div>
            <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pl-4 font-mono text-xs tabular-nums text-muted-foreground sm:justify-end sm:pl-0">
              <span>
                <span className={cn("font-semibold", TONES[index] ?? "text-foreground")}>{side.points}</span> pts
              </span>
              <span>
                {side.innings}{" "}
                <abbr title="Innings" className="cursor-help no-underline">
                  inn
                </abbr>
              </span>
              <span>
                <abbr title="Points per inning (Average)" className="cursor-help no-underline">
                  avg
                </abbr>{" "}
                {side.average?.toFixed(3) ?? "—"}
              </span>
              <span>
                <abbr title="Highest consecutive scoring run" className="cursor-help no-underline">
                  HR
                </abbr>{" "}
                {side.highRun ?? "—"}
              </span>
            </span>
          </div>
        ))}
      </div>

      {set.hasTurns ? (
        <div className="border-t border-border/60 px-4 py-4">
          <ProgressionChart
            innings={set.innings}
            target={set.target}
            series={set.sides.map((side, index) => ({
              name: side.name || `Player ${index + 1}`,
              values: side.turns.map((turn) => turn.total),
              runs: side.turns.map((turn) => turn.scored),
              onePoints: side.turns.map((turn) => turn.onePoint),
              twoPoints: side.turns.map((turn) => turn.twoPoint),
              tone: TONES[index] ?? "text-foreground",
            }))}
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Inning sheet
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Gold 2P marks bank shots; Run is inning score and Tot is cumulative.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBreakdown((v) => !v)}
              aria-pressed={showBreakdown}
              className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center rounded-md border border-border bg-secondary/60 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary sm:hidden"
            >
              {showBreakdown ? "Hide 1P/2P" : "Show 1P/2P"}
            </button>
          </div>
          <div className="mt-2 overflow-hidden rounded-lg border border-border">
            <InningTable set={set} showBreakdown={showBreakdown} />
          </div>
        </div>
      ) : (
        <p className="border-t border-border/60 px-4 py-3 text-xs text-muted-foreground">
          Turn-by-turn detail was not published for this set.
        </p>
      )}
    </section>
  );
}

export function SetNav({ sets, sticky = false }: { sets: AnalysedSet[]; sticky?: boolean }) {
  const [activeSet, setActiveSet] = useState<number>(sets[0]?.setNo ?? 1);

  useEffect(() => {
    if (!sticky || sets.length < 2 || typeof IntersectionObserver === "undefined") return;
    const elements = sets
      .map((s) => document.getElementById(`set-${s.setNo}`))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const top = visible[0];
        if (top?.target.id) {
          const parsed = Number(top.target.id.replace("set-", ""));
          if (Number.isFinite(parsed)) setActiveSet(parsed);
        }
      },
      { rootMargin: "-120px 0px -60% 0px", threshold: 0 },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [sets, sticky]);

  if (sets.length < 2) return null;

  return (
    <nav
      aria-label="Sets"
      className={cn(
        "no-scrollbar flex gap-1.5 overflow-x-auto",
        sticky
          ? "sticky top-16 z-30 -mx-1 rounded-xl border border-border bg-background/95 px-3 py-2 shadow-xs backdrop-blur-md"
          : "flex-wrap",
      )}
    >
      {sets.map((set) => {
        const active = sticky && activeSet === set.setNo;
        return (
          <Link
            key={set.setNo}
            href={`#set-${set.setNo}`}
            onClick={() => setActiveSet(set.setNo)}
            aria-current={active ? "location" : undefined}
            className={cn(
              "inline-flex min-h-[38px] shrink-0 items-center rounded-md border px-3 py-1.5 font-mono text-xs font-medium tabular-nums transition-colors hover:no-underline sm:min-h-[32px] sm:px-2.5 sm:py-1",
              active
                ? "border-foreground/30 bg-card text-foreground shadow-xs"
                : "border-border bg-secondary/50 text-foreground hover:bg-secondary",
            )}
          >
            <span className="font-semibold">S{set.setNo}</span>
            <span className="ml-1.5 text-[11px]">
              {set.sides.map((side, index) => (
                <span key={side.index}>
                  {index > 0 && <span className="mx-0.5 text-muted-foreground">–</span>}
                  <span
                    className={
                      side.won
                        ? cn("font-semibold", index === 1 ? "text-red-700 dark:text-red-400" : "text-foreground")
                        : "text-muted-foreground"
                    }
                  >
                    {side.points}
                  </span>
                </span>
              ))}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
