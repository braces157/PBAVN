"use client";

import { useEffect, useRef, useState } from "react";
import { Chip, cn } from "@/components/ui/primitives";
import { ballsOf, hasPublishedBalls } from "@/lib/ball";
import { BALL_TONES } from "./ball-tones";
import { InningList } from "./inning-list";
import { InningTable } from "./inning-table";
import { ProgressionChart } from "./progression-chart";
import { useHasReplays } from "./shot-vod";
import { isShootout, type AnalysedSet } from "@/lib/match";

type InningView = "simple" | "detailed";

function setFormat(set: AnalysedSet): string | null {
  if (isShootout(set)) return "Shootout";
  if (set.target === null) return set.gameType;
  const decider = (set.setNo === 5 || set.setNo === 7) && (set.target === 11 || set.target === 9);
  return `First to ${set.target}${decider ? " · Decider" : ""}`;
}

function SetPanel({ set, title, isLive, hidden, view, onView }: {
  set: AnalysedSet;
  title: string;
  isLive: boolean;
  hidden: boolean;
  view: InningView;
  onView: (view: InningView) => void;
}) {
  const hasReplays = useHasReplays();
  const winner = set.winner === null ? null : set.sides[set.winner];
  const perfectQ = set.sides.some(
    (side) => side.won && side.innings === 1 && set.target !== null && side.points >= set.target,
  );
  const format = setFormat(set);
  const balls = ballsOf(set.sides);
  const known = hasPublishedBalls(set.sides);
  const hasBanks = set.sides.some((side) => side.twos > 0);

  return (
    <section
      id={`set-${set.setNo}`}
      hidden={hidden}
      className="scroll-mt-36 overflow-hidden rounded-xl border border-border bg-card"
      aria-labelledby={`set-${set.setNo}-title`}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pb-2 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={`set-${set.setNo}-title`} className="text-base font-semibold text-foreground">{title}</h2>
          {format && <span className="text-xs text-muted-foreground">{format}</span>}
          {isLive && <Chip tone="live">Live now</Chip>}
          {perfectQ && (
            <Chip tone="gold" title="Perfect Q: cleared the entire set in 1 single inning (₩10M–₩20M special award)">
              ★ Perfect Q
            </Chip>
          )}
        </div>
        {winner && (
          <p className="text-xs text-muted-foreground">
            Won by <span className="font-semibold text-foreground">{winner.name}</span>
          </p>
        )}
      </header>

      <div className="px-4 pb-4">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Set {set.setNo} totals for each player</caption>
          <thead>
            <tr className="text-right text-xs text-muted-foreground">
              <th scope="col" className="py-1.5 text-left font-medium"><span className="sr-only">Player</span></th>
              <th scope="col" className="w-11 py-1.5 font-medium sm:w-16">Points</th>
              <th scope="col" className="w-14 py-1.5 font-medium sm:w-20">Innings</th>
              <th scope="col" className="w-14 py-1.5 font-medium sm:w-20">Average</th>
              <th scope="col" className="w-10 py-1.5 font-medium sm:w-20">Best<span className="hidden sm:inline"> run</span></th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {set.sides.map((side, index) => (
              <tr key={side.index} className="border-t border-border/60 text-right">
                <th scope="row" className="py-2.5 pr-2 text-left font-normal">
                  <span className="flex items-center gap-2">
                    <span
                      className={cn("size-3 shrink-0 rounded-full", BALL_TONES[balls[index]].dot)}
                      title={known ? BALL_TONES[balls[index]].label : undefined}
                      aria-hidden="true"
                    />
                    <span className={cn("min-w-0 break-words font-semibold leading-tight", BALL_TONES[balls[index]].text)}>
                      {side.name || `Player ${index + 1}`}
                    </span>
                    {known && <span className="sr-only">{BALL_TONES[balls[index]].label}</span>}
                    {side.broke && (
                      <span title="Took the first shot of the set" className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-[12px] text-muted-foreground">
                        Break
                      </span>
                    )}
                  </span>
                </th>
                <td className={cn("text-lg", side.won ? "font-bold text-emerald-700 dark:text-emerald-400" : "font-semibold text-foreground")}>
                  {side.points}
                </td>
                <td>{side.innings}</td>
                <td>{side.average?.toFixed(3) ?? "—"}</td>
                <td>{side.highRun ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {set.hasTurns ? (
          <>
            <h3 className="mb-2 mt-5 text-sm font-semibold text-foreground">How the score moved</h3>
            <ProgressionChart
              innings={set.innings}
              target={set.target}
              series={set.sides.map((side, index) => ({
                name: side.name || `Player ${index + 1}`,
                values: side.turns.map((turn) => turn.total),
                runs: side.turns.map((turn) => turn.scored),
                onePoints: side.turns.map((turn) => turn.onePoint),
                twoPoints: side.turns.map((turn) => turn.twoPoint),
                ball: balls[index],
              }))}
            />

            <div className="mb-2 mt-5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">Inning by inning</h3>
              <div role="group" aria-label="Inning table detail" className="inline-flex rounded-lg bg-secondary p-1">
                {(["simple", "detailed"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={view === option}
                    onClick={() => onView(option)}
                    className={cn(
                      "min-h-9 cursor-pointer rounded-md px-3 text-xs font-medium capitalize transition-colors sm:min-h-7",
                      view === option ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
            <p className="mb-2 text-xs leading-relaxed text-muted-foreground">
              {hasReplays && "Press ▶ to watch that turn. "}
              {view === "simple"
                ? `Highlighted: best run of the set.${hasBanks ? " A bank shot is worth 2 points." : ""}`
                : "1P and 2P count one-point and two-point (bank) shots. Run is the inning, Tot the running score."}
            </p>
            <div className="overflow-hidden rounded-lg border border-border">
              {view === "simple" ? <InningList set={set} /> : <InningTable set={set} showBreakdown />}
            </div>
          </>
        ) : (
          <p className="mt-3 border-t border-border/60 pt-3 text-xs text-muted-foreground">
            {isLive
              ? `Inning detail for Set ${set.setNo} has not been published yet. The current score is shown above.`
              : `Inning detail was not published for Set ${set.setNo}.`}
          </p>
        )}
      </div>
    </section>
  );
}

function setFromHash(sets: AnalysedSet[]): number | null {
  const setNo = Number(/^#set-(\d+)$/.exec(window.location.hash)?.[1]);
  return sets.some((set) => set.setNo === setNo) ? setNo : null;
}

/**
 * One set at a time, with every set one tap away. Hidden sets stay in the page,
 * so `#set-3` links work. A live match follows the set in play until the reader picks one.
 */
export function ScorecardSets({ sets, live = false }: { sets: AnalysedSet[]; live?: boolean }) {
  const liveSetNo = live
    ? ([...sets].reverse().find((set) => set.winner === null) ?? sets.at(-1))?.setNo ?? null
    : null;
  const [picked, setPicked] = useState<number | "all" | null>(null);
  const [view, setView] = useState<InningView>("simple");
  const selected = picked ?? liveSetNo ?? sets[0]?.setNo ?? 1;
  const setsRef = useRef(sets);
  setsRef.current = sets;
  const tabs = useRef<HTMLDivElement>(null);
  const scrollTo = useRef<number | null>(null);
  const [hashOpens, setHashOpens] = useState(0);

  useEffect(() => {
    const openHash = () => {
      const setNo = setFromHash(setsRef.current);
      if (setNo === null) return;
      scrollTo.current = setNo;
      setPicked(setNo);
      setHashOpens((count) => count + 1);
    };
    openHash();
    window.addEventListener("hashchange", openHash);
    return () => window.removeEventListener("hashchange", openHash);
  }, []);

  // Runs after the linked set is visible; before that it has no position to scroll to.
  useEffect(() => {
    if (scrollTo.current === null) return;
    const panel = document.getElementById(`set-${scrollTo.current}`);
    if (!panel || panel.hidden) return;
    panel.scrollIntoView({ block: "start", behavior: "instant" });
    scrollTo.current = null;
  }, [hashOpens]);

  // The address follows the tab, so a highlight link to a different set still changes the fragment.
  const pick = (choice: number | "all") => {
    setPicked(choice);
    const { pathname, search } = window.location;
    window.history.replaceState(null, "", `${pathname}${search}${choice === "all" ? "" : `#set-${choice}`}`);
  };

  // Keep the chosen tab in view when a long match overflows the strip.
  useEffect(() => {
    const strip = tabs.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (strip && tab) strip.scrollLeft = tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2;
  }, [selected]);

  const missing = live ? sets.filter((set) => !set.hasTurns).map((set) => `Set ${set.setNo}`) : [];

  return (
    <div className="space-y-4">
      {sets.length > 1 && (
        <div
          ref={tabs}
          role="group"
          aria-label="Choose a set"
          className="no-scrollbar sticky top-[101px] z-30 flex gap-1.5 overflow-x-auto rounded-xl border border-border bg-card/95 p-1.5 backdrop-blur-md sm:top-[109px] xl:top-[65px]"
        >
          {sets.map((set) => {
            const active = selected === set.setNo;
            return (
              <button
                key={set.setNo}
                type="button"
                aria-pressed={active}
                onClick={() => pick(set.setNo)}
                className={cn(
                  "flex min-h-12 min-w-[76px] flex-1 cursor-pointer flex-col items-center justify-center rounded-lg px-2 py-1 transition-colors",
                  active ? "bg-secondary ring-1 ring-inset ring-foreground/25" : "hover:bg-secondary/60",
                )}
              >
                <span className={cn("whitespace-nowrap text-[12px]", active ? "text-foreground" : "text-muted-foreground")}>
                  Set {set.setNo}
                  {set.setNo === liveSetNo && <span className="font-semibold text-red-700 dark:text-red-400"> · Live</span>}
                </span>
                <span className="text-sm tabular-nums">
                  {set.sides.map((side, index) => (
                    <span key={side.index}>
                      {index > 0 && <span className="mx-0.5 text-muted-foreground">–</span>}
                      <span className={side.won ? cn("font-bold", BALL_TONES[ballsOf(set.sides)[index]].text) : "text-muted-foreground"}>{side.points}</span>
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={selected === "all"}
            onClick={() => pick("all")}
            className={cn(
              "min-h-12 shrink-0 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors",
              selected === "all"
                ? "bg-secondary text-foreground ring-1 ring-inset ring-foreground/25"
                : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
            )}
          >
            All sets
          </button>
        </div>
      )}

      {missing.length > 0 && (
        <p className="rounded-lg border border-border bg-secondary/35 px-3.5 py-2 text-xs text-muted-foreground">
          Inning detail is not published yet for <strong className="font-semibold text-foreground">{missing.join(", ")}</strong>.
        </p>
      )}

      {sets.map((set) => (
        <SetPanel
          key={set.setNo}
          set={set}
          title={sets.length > 1 ? `Set ${set.setNo}` : "Match details"}
          isLive={set.setNo === liveSetNo}
          hidden={sets.length > 1 && selected !== "all" && selected !== set.setNo}
          view={view}
          onView={setView}
        />
      ))}
    </div>
  );
}
