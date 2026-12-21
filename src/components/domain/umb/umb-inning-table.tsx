import { setProgress } from "./umb-match-presentation";
import type { UmbInningTurn, UmbMatchPlayer } from "@/lib/umb/types";
import { cn } from "@/components/ui/primitives";
import { formatAvg, formatUmbPlayerName } from "./umb-format";

const BALL_DOTS = [
  "bg-white border border-zinc-600/80 shadow-xs dark:border-white/40",
  "bg-red-600 ring-1 ring-red-500/30 dark:bg-red-500",
];

const PLAYER_TONES = [
  "text-zinc-900 dark:text-zinc-100",
  "text-red-700 dark:text-red-400",
];

export function UmbInningTable({
  players,
  innings,
  setNo = 1,
}: {
  players: UmbMatchPlayer[];
  innings: UmbInningTurn[];
  setNo?: number;
}) {
  if (innings.length === 0 || players.length < 2) return null;

  const [first, second] = players;
  const firstName = formatUmbPlayerName(first);
  const secondName = formatUmbPlayerName(second);

  const firstSet = setProgress(innings, 0);
  const secondSet = setProgress(innings, 1);
  const maxRun0 = firstSet.highRun;
  const maxRun1 = secondSet.highRun;

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-collapse text-[12px]">
        <caption className="sr-only">
          Per-inning scoring sheet{setNo > 1 ? ` for set ${setNo}` : ""}: {firstName} vs{" "}
          {secondName}.
        </caption>
        <thead>
          <tr className="border-b border-border bg-secondary text-[11px] font-bold">
            <th
              scope="col"
              className="sticky left-0 z-10 w-12 border-r border-border/70 bg-secondary px-2.5 py-2 text-left text-muted-foreground"
            >
              <span className="sr-only">Inning</span>
            </th>
            <th colSpan={2} scope="colgroup" className={cn("px-3 py-2 text-right", PLAYER_TONES[0])}>
              <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                <span className={cn("inline-block size-2 shrink-0 rounded-full", BALL_DOTS[0])} aria-hidden="true" />
                <span className="truncate">{firstName}</span>
              </span>
            </th>
            <th
              colSpan={2}
              scope="colgroup"
              className={cn("border-l border-border px-3 py-2 text-right", PLAYER_TONES[1])}
            >
              <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                <span className={cn("inline-block size-2 shrink-0 rounded-full", BALL_DOTS[1])} aria-hidden="true" />
                <span className="truncate">{secondName}</span>
              </span>
            </th>
          </tr>
          <tr className="bg-secondary/75 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
            <th
              scope="col"
              className="sticky left-0 z-10 border-r border-border/70 bg-secondary px-2.5 py-1.5 text-left"
            >
              Inn
            </th>
            <th scope="col" className={cn("px-3 py-1.5 text-right", PLAYER_TONES[0])}>
              Run
            </th>
            <th scope="col" className={cn("px-3 py-1.5 text-right", PLAYER_TONES[0])}>
              Tot
            </th>
            <th
              scope="col"
              className={cn("border-l border-border px-3 py-1.5 text-right", PLAYER_TONES[1])}
            >
              Run
            </th>
            <th scope="col" className={cn("px-3 py-1.5 text-right", PLAYER_TONES[1])}>
              Tot
            </th>
          </tr>
        </thead>

        <tbody className="font-mono tabular-nums">
          {innings.map((turn, idx) => {
            const p0 = turn.players[0];
            const p1 = turn.players[1];
            const r0 = p0?.addScore ?? 0;
            const r1 = p1?.addScore ?? 0;
            const blank = r0 === 0 && r1 === 0;
            const isBest0 = maxRun0 >= 3 && r0 === maxRun0;
            const isBest1 = maxRun1 >= 3 && r1 === maxRun1;

            return (
              <tr
                key={`${turn.inning}-${idx}`}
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
                  {turn.inning}
                </th>

                <td
                  className={cn(
                    "px-3 py-1.5 text-right",
                    r0 > 0 ? cn("font-bold", PLAYER_TONES[0]) : "text-muted-foreground/60",
                  )}
                >
                  {p0 ? (
                    r0 > 0 ? (
                      <span
                        className={cn(
                          isBest0 &&
                            "rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-800 dark:text-amber-300",
                        )}
                        title={isBest0 ? "Player high run" : undefined}
                      >
                        {r0}
                      </span>
                    ) : (
                      "·"
                    )
                  ) : (
                    ""
                  )}
                </td>
                <td
                  className={cn(
                    "px-3 py-1.5 text-right",
                    r0 > 0 ? "font-semibold text-foreground" : "text-muted-foreground",
                  )}
                >
                  {p0 ? p0.sumScore : ""}
                </td>

                <td
                  className={cn(
                    "border-l border-border px-3 py-1.5 text-right",
                    r1 > 0 ? cn("font-bold", PLAYER_TONES[1]) : "text-muted-foreground/60",
                  )}
                >
                  {p1 ? (
                    r1 > 0 ? (
                      <span
                        className={cn(
                          isBest1 &&
                            "rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-800 dark:text-amber-300",
                        )}
                        title={isBest1 ? "Player high run" : undefined}
                      >
                        {r1}
                      </span>
                    ) : (
                      "·"
                    )
                  ) : (
                    ""
                  )}
                </td>
                <td
                  className={cn(
                    "px-3 py-1.5 text-right",
                    r1 > 0 ? "font-semibold text-foreground" : "text-muted-foreground",
                  )}
                >
                  {p1 ? p1.sumScore : ""}
                </td>
              </tr>
            );
          })}
        </tbody>

        <tfoot>
          <tr className="border-t-2 border-border bg-secondary/60 font-mono text-[11px] font-semibold tabular-nums">
            <th
              scope="row"
              className="sticky left-0 z-10 border-r border-border/70 bg-secondary/90 px-2.5 py-2 text-left text-muted-foreground"
            >
              Total
            </th>
            <td className="px-3 py-2 text-right text-muted-foreground">
              HR {maxRun0}
            </td>
            <td className={cn("px-3 py-2 text-right font-bold", PLAYER_TONES[0])}>
              {firstSet.score} <span className="font-normal text-muted-foreground">({formatAvg(firstSet.average)})</span>
            </td>
            <td className="border-l border-border px-3 py-2 text-right text-muted-foreground">
              HR {maxRun1}
            </td>
            <td className={cn("px-3 py-2 text-right font-bold", PLAYER_TONES[1])}>
              {secondSet.score} <span className="font-normal text-muted-foreground">({formatAvg(secondSet.average)})</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
