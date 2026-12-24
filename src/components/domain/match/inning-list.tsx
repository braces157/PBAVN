import type { AnalysedSet, SetSide } from "@/lib/match";
import { cn } from "@/components/ui/primitives";
import { ballsOf } from "@/lib/ball";
import { BALL_TONES, type BallTone } from "./ball-tones";
import { TurnVideo } from "./shot-vod";

function Run({ set, side, index, player, tone }: { tone: BallTone; set: AnalysedSet; side: SetSide; index: number; player: 0 | 1 }) {
  const turn = side.turns[index];
  const scored = turn?.scored ?? 0;
  // The set can end before the second player's last turn.
  if (scored === 0 && index >= side.innings) return <span className="sr-only">No turn</span>;
  const best = scored > 0 && index === side.turns.findIndex((t) => t.scored === side.highRun);
  const banks = turn?.twoPoint ?? 0;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5", player === 0 && "flex-row-reverse")}>
      <TurnVideo set={set} inning={turn?.inning ?? index + 1} player={player}>
        {scored > 0 ? (
          <span
            title={best ? `${side.name}'s best run this set` : undefined}
            className={cn(
              "inline-grid h-6 min-w-8 place-items-center rounded-md px-1.5 font-semibold",
              best ? tone.chip : cn("bg-secondary", tone.text),
            )}
          >
            +{scored}
          </span>
        ) : (
          <span className="inline-grid h-6 min-w-8 place-items-center text-muted-foreground">0</span>
        )}
      </TurnVideo>
      {banks > 0 && (
        <span className="whitespace-nowrap text-[12px] font-medium text-sky-800 dark:text-sky-300">
          {banks} bank{banks > 1 ? "s" : ""}
        </span>
      )}
    </span>
  );
}

/** Each inning as one row, with the running score in the middle. */
export function InningList({ set }: { set: AnalysedSet }) {
  if (!set.hasTurns || set.sides.length < 2) return null;
  const [first, second] = set.sides;
  const tones = ballsOf(set.sides).map((ball) => BALL_TONES[ball]);
  const rows = Math.max(first.turns.length, second.turns.length);
  const total = (side: SetSide, index: number) => side.turns[index]?.total ?? side.turns.at(-1)?.total ?? 0;

  return (
    <table className="w-full table-fixed border-collapse text-sm">
      <caption className="sr-only">
        Points scored in each inning of set {set.setNo}, with the running score.
      </caption>
      <thead>
        <tr className="border-b border-border bg-secondary/60 text-xs">
          <th scope="col" className={cn("w-[36%] px-3 py-2 text-right font-semibold sm:px-4", tones[0].text)}>{first.name}</th>
          <th scope="col" className="px-1 py-2 text-center font-medium text-muted-foreground">Score</th>
          <th scope="col" className={cn("w-[36%] px-3 py-2 text-left font-semibold sm:px-4", tones[1].text)}>{second.name}</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {Array.from({ length: rows }, (_, index) => {
          const a = first.turns[index]?.scored ?? 0;
          const b = second.turns[index]?.scored ?? 0;
          return (
            <tr key={index} className="border-t border-border/60 first:border-t-0">
              <td className="px-3 py-1.5 text-right sm:px-4"><Run set={set} side={first} index={index} player={0} tone={tones[0]} /></td>
              <th scope="row" className="px-1 py-1.5 text-center font-normal">
                <span className="block text-[12px] leading-tight text-muted-foreground">Inning {index + 1}</span>
                <span className="block leading-tight">
                  <span className={a > 0 ? "font-semibold text-foreground" : "text-muted-foreground"}>{total(first, index)}</span>
                  <span className="mx-1 text-muted-foreground">–</span>
                  <span className={b > 0 ? "font-semibold text-foreground" : "text-muted-foreground"}>{total(second, index)}</span>
                </span>
              </th>
              <td className="px-3 py-1.5 sm:px-4"><Run set={set} side={second} index={index} player={1} tone={tones[1]} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
