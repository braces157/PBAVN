import { setProgress, PLAYER_TONES } from "@/components/domain/umb/umb-match-presentation";
import { UmbProgressionChart } from "@/components/domain/umb/umb-progression-chart";
import { Card } from "@/components/ui/card";
import { UmbInningTable } from "@/components/domain/umb/umb-inning-table";
import { type MatchDetail } from "./match-loader.server";

export function SetScorecard({ detail }: { detail: MatchDetail }) {
  const { recordSets, isUpcoming, name1, name2, p1, p2 } = detail;
  if (!recordSets.some(set => set.innings.length)) {
    return (
      <Card className="p-6 text-center text-xs text-muted-foreground">
        {isUpcoming
          ? "This match has not started yet. Live telemetry and turn-by-turn inning details will appear once play begins."
          : "Turn-by-turn inning details were not published for this match."}
      </Card>
    );
  }

  return recordSets.map((set) => {
    if (set.innings.length === 0) return null;
    const first = setProgress(set.innings, 0);
    const second = setProgress(set.innings, 1);
    const peak = Math.max(first.score, second.score);
    const inferredTarget = peak === 30 || peak === 40 || peak === 50 ? peak : null;

    return (
      <section
        key={set.setNo}
        aria-label={recordSets.length > 1 ? `Set ${set.setNo} scorecard` : "Match scorecard"}
        className="overflow-hidden rounded-xl border border-border bg-card"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              {recordSets.length > 1 ? `Set ${set.setNo}` : "Score Progression & Inning Sheet"}
            </h2>
            {inferredTarget && (
              <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-wide text-muted-foreground">
                Race to {inferredTarget}
              </span>
            )}
          </div>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {set.innings.length} innings
          </span>
        </header>

        <div className="space-y-4 p-4">
          <UmbProgressionChart
            innings={set.innings.length}
            target={inferredTarget}
            series={[
              {
                name: name1,
                values: first.values,
                runs: first.runs,
                tone: PLAYER_TONES[0],
              },
              {
                name: name2,
                values: second.values,
                runs: second.runs,
                tone: PLAYER_TONES[1],
              },
            ]}
          />

          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Inning-by-Inning Sheet
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Amber badge highlights each player&apos;s highest run; Run is inning caroms and Tot is cumulative score.
            </p>
          </div>

          <div className="overflow-hidden rounded-lg border border-border">
            <UmbInningTable players={[p1, p2]} innings={set.innings} setNo={set.setNo} />
          </div>
        </div>
      </section>
    );
  });
}
