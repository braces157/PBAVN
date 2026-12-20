import { TurnVideo } from "./shot-vod";
import { cn } from "@/components/ui/primitives";
import type { AnalysedSet } from "@/lib/match";

const BALL_DOTS = [
  "bg-white border border-zinc-600/80 shadow-xs dark:border-white/40",
  "bg-red-600 ring-1 ring-red-500/30 dark:bg-red-500",
];

export function InningTable({
  set,
  showBreakdown = false,
}: {
  set: AnalysedSet;
  /** When true on `<sm` mobile, reveals 1P and 2P bank-shot columns inline with horizontal scroll. */
  showBreakdown?: boolean;
}) {
  if (!set.hasTurns || set.sides.length < 2) return null;

  const [first, second] = set.sides;
  // White Ball (P1) vs Red Ball (P2) AA-safe text tones
  const tone = [
    "text-zinc-900 dark:text-zinc-100",
    "text-red-700 dark:text-red-400",
  ];

  const columns = [
    { key: "1P", label: "1P", hiddenOnCompact: true },
    { key: "2P", label: "2P", hiddenOnCompact: true },
    { key: "run", label: "Run", hiddenOnCompact: false },
    { key: "total", label: "Tot", hiddenOnCompact: false },
  ];

  const rowCount = Math.max(first.turns.length, second.turns.length);
  const compactColClass = showBreakdown ? "table-cell" : "hidden sm:table-cell";

  return (
    <div className="relative">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11.5px]">
          <caption className="sr-only">
            Turn by turn scoring for set {set.setNo}: {first.name} against {second.name}, one row per
            inning.
          </caption>
          <thead>
            <tr className="border-b border-border bg-secondary text-[10.5px] font-bold">
              <th
                scope="col"
                className="sticky left-0 z-10 border-r border-border/70 bg-secondary px-2.5 py-1.5 text-left text-muted-foreground"
              >
                <span className="sr-only">Player</span>
              </th>
              {showBreakdown ? (
                <>
                  <th colSpan={4} scope="colgroup" className={cn("px-2 py-1.5 text-right", tone[0])}>
                    <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                      <span className={cn("inline-block size-2 shrink-0 rounded-full", BALL_DOTS[0])} aria-hidden="true" />
                      <span className="truncate">{first.name}</span>
                    </span>
                  </th>
                  <th
                    colSpan={4}
                    scope="colgroup"
                    className={cn("border-l border-border px-2 py-1.5 text-right", tone[1])}
                  >
                    <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                      <span className={cn("inline-block size-2 shrink-0 rounded-full", BALL_DOTS[1])} aria-hidden="true" />
                      <span className="truncate">{second.name}</span>
                    </span>
                  </th>
                </>
              ) : (
                <>
                  <th colSpan={2} scope="colgroup" className={cn("px-2 py-1.5 text-right sm:hidden", tone[0])}>
                    <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                      <span className={cn("inline-block size-2 shrink-0 rounded-full", BALL_DOTS[0])} aria-hidden="true" />
                      <span className="truncate">{first.name}</span>
                    </span>
                  </th>
                  <th colSpan={4} scope="colgroup" className={cn("hidden px-2 py-1.5 text-right sm:table-cell", tone[0])}>
                    <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                      <span className={cn("inline-block size-2 shrink-0 rounded-full", BALL_DOTS[0])} aria-hidden="true" />
                      <span className="truncate">{first.name}</span>
                    </span>
                  </th>
                  <th
                    colSpan={2}
                    scope="colgroup"
                    className={cn("border-l border-border px-2 py-1.5 text-right sm:hidden", tone[1])}
                  >
                    <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                      <span className={cn("inline-block size-2 shrink-0 rounded-full", BALL_DOTS[1])} aria-hidden="true" />
                      <span className="truncate">{second.name}</span>
                    </span>
                  </th>
                  <th
                    colSpan={4}
                    scope="colgroup"
                    className={cn("hidden border-l border-border px-2 py-1.5 text-right sm:table-cell", tone[1])}
                  >
                    <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                      <span className={cn("inline-block size-2 shrink-0 rounded-full", BALL_DOTS[1])} aria-hidden="true" />
                      <span className="truncate">{second.name}</span>
                    </span>
                  </th>
                </>
              )}
            </tr>
            <tr className="bg-secondary/75 text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
              <th
                scope="col"
                className="sticky left-0 z-10 border-r border-border/70 bg-secondary px-2.5 py-2 text-left"
              >
                <abbr title="Inning" className="cursor-help no-underline">
                  Inn
                </abbr>
              </th>
              {columns.map((column) => (
                <th
                  key={`first-${column.key}`}
                  scope="col"
                  className={cn(
                    "px-2 py-2 text-right font-bold",
                    column.hiddenOnCompact && compactColClass,
                    tone[0],
                  )}
                >
                  {column.label}
                </th>
              ))}
              {columns.map((column) => (
                <th
                  key={`second-${column.key}`}
                  scope="col"
                  className={cn(
                    "px-2 py-2 text-right font-bold",
                    column.hiddenOnCompact && compactColClass,
                    column.key === "1P" && "border-l border-border",
                    column.key === "run" && !showBreakdown && "border-l border-border sm:border-l-0",
                    tone[1],
                  )}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tnum">
            {Array.from({ length: rowCount }, (_, index) => {
              const turn = first.turns[index];
              const other = second.turns[index];
              const inning = turn?.inning ?? other?.inning ?? index + 1;
              const blank = (turn?.empty ?? true) && (other?.empty ?? true);
              const firstScored = Boolean(turn && !turn.empty);
              const secondScored = Boolean(other && !other.empty);
              return (
                <tr
                  key={inning}
                  className={cn(
                    "group border-t border-border/70 transition-colors hover:bg-accent/50",
                    blank && "bg-secondary/25",
                  )}
                >
                  <th
                    scope="row"
                    className={cn(
                      "sticky left-0 z-10 border-r border-border/60 px-2.5 py-1.5 text-left font-semibold text-muted-foreground transition-colors group-hover:bg-accent/50",
                      blank ? "bg-secondary/25" : "bg-card",
                    )}
                  >
                    {inning}
                  </th>
                  <td
                    className={cn(
                      "px-2 py-1.5 text-right",
                      turn?.onePoint ? "text-foreground" : "text-muted-foreground",
                      compactColClass,
                    )}
                  >
                    {turn?.onePoint || "·"}
                  </td>
                  <td
                    className={cn(
                      "px-2 py-1.5 text-right",
                      turn?.twoPoint
                        ? "font-semibold text-amber-800 dark:text-amber-300"
                        : "text-muted-foreground",
                      compactColClass,
                    )}
                  >
                    {turn?.twoPoint || "·"}
                  </td>
                  <td
                    className={cn(
                      "whitespace-nowrap px-2 py-1.5 text-right font-bold",
                      firstScored ? tone[0] : "font-normal text-muted-foreground",
                    )}
                  >
                    <TurnVideo set={set} inning={inning} player={0}>
                      {firstScored && turn ? (
                        <>
                          {turn.scored}
                          {!showBreakdown && turn.twoPoint > 0 && (
                            <sup
                              className="ml-0.5 rounded bg-amber-500/15 px-1 py-px text-[9px] font-bold text-amber-800 sm:hidden dark:text-amber-300"
                              title={`${turn.twoPoint} two-point bank shot${turn.twoPoint > 1 ? "s" : ""}`}
                            >
                              {turn.twoPoint > 1 ? `${turn.twoPoint}×2P` : "2P"}
                            </sup>
                          )}
                        </>
                      ) : (
                        "—"
                      )}
                    </TurnVideo>
                  </td>
                  <td
                    className={cn(
                      "px-2 py-1.5 text-right",
                      firstScored ? "font-semibold text-foreground" : "font-normal text-muted-foreground",
                    )}
                  >
                    {turn?.total ?? first.turns.at(-1)?.total ?? 0}
                  </td>
                  <td
                    className={cn(
                      "border-l border-border px-2 py-1.5 text-right",
                      other?.onePoint ? "text-foreground" : "text-muted-foreground",
                      compactColClass,
                    )}
                  >
                    {other?.onePoint || "·"}
                  </td>
                  <td
                    className={cn(
                      "px-2 py-1.5 text-right",
                      other?.twoPoint
                        ? "font-semibold text-amber-800 dark:text-amber-300"
                        : "text-muted-foreground",
                      compactColClass,
                    )}
                  >
                    {other?.twoPoint || "·"}
                  </td>
                  <td
                    className={cn(
                      "whitespace-nowrap px-2 py-1.5 text-right font-bold",
                      !showBreakdown && "border-l border-border sm:border-l-0",
                      secondScored ? tone[1] : "font-normal text-muted-foreground",
                    )}
                  >
                    <TurnVideo set={set} inning={inning} player={1}>
                      {secondScored && other ? (
                        <>
                          {other.scored}
                          {!showBreakdown && other.twoPoint > 0 && (
                            <sup
                              className="ml-0.5 rounded bg-amber-500/15 px-1 py-px text-[9px] font-bold text-amber-800 sm:hidden dark:text-amber-300"
                              title={`${other.twoPoint} two-point bank shot${other.twoPoint > 1 ? "s" : ""}`}
                            >
                              {other.twoPoint > 1 ? `${other.twoPoint}×2P` : "2P"}
                            </sup>
                          )}
                        </>
                      ) : (
                        "—"
                      )}
                    </TurnVideo>
                  </td>
                  <td
                    className={cn(
                      "px-2 py-1.5 text-right",
                      secondScored ? "font-semibold text-foreground" : "font-normal text-muted-foreground",
                    )}
                  >
                    {other?.total ?? second.turns.at(-1)?.total ?? 0}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-border bg-secondary/75 text-[10.5px] font-bold text-foreground">
              <th
                scope="row"
                className="sticky left-0 z-10 border-r border-border/70 bg-secondary px-2.5 py-2 text-left text-muted-foreground"
              >
                Sum
              </th>
              <td className={cn("px-2 py-2 text-right", compactColClass)}>{first.ones}</td>
              <td className={cn("px-2 py-2 text-right text-amber-800 dark:text-amber-300", compactColClass)}>
                {first.twos}
              </td>
              <td className={cn("px-2 py-2 text-right", tone[0])}>{first.points}</td>
              <td
                className="whitespace-nowrap px-2 py-2 text-right font-medium text-muted-foreground"
                title={`${first.innings} innings`}
              >
                {first.innings} inn
              </td>
              <td className={cn("border-l border-border px-2 py-2 text-right", compactColClass)}>
                {second.ones}
              </td>
              <td className={cn("px-2 py-2 text-right text-amber-800 dark:text-amber-300", compactColClass)}>
                {second.twos}
              </td>
              <td
                className={cn(
                  "px-2 py-2 text-right",
                  !showBreakdown && "border-l border-border sm:border-l-0",
                  tone[1],
                )}
              >
                {second.points}
              </td>
              <td
                className="whitespace-nowrap px-2 py-2 text-right font-medium text-muted-foreground"
                title={`${second.innings} innings`}
              >
                {second.innings} inn
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {showBreakdown && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-card to-transparent sm:hidden"
        />
      )}
    </div>
  );
}
