import { hasStatData, winRate } from "@/lib/normalize";
import { SectionHeading, cn } from "@/components/ui/primitives";
import { type CompareModel, formatH2H } from "./compare-model";

export function CompareStats({ model }: { model: CompareModel }) {
  const { isAllSeasons, playerA, playerB, lineA, lineB, statsSeasonTitle, shortA, shortB } = model;
  return (
    <>
      {isAllSeasons && playerA && playerB && (
        <section className="mt-8">
          <SectionHeading
            eyebrow="All-Time Profile"
            title="Career Comparison"
            description="Career totals across registered tour appearances."
          />
          <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
            <table className="stat-table">
              <thead>
                <tr>
                  <th scope="col" className="!text-left">Metric</th>
                  <th scope="col" className="!text-emerald-700 dark:!text-emerald-400">{shortA}</th>
                  <th scope="col" className="!text-amber-700 dark:!text-amber-400">{shortB}</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["Career average", playerA.average, playerB.average, "avg", "higher"],
                    ["High run", playerA.highRun, playerB.highRun, "int", "higher"],
                    ["Win rate", winRate(playerA), winRate(playerB), "pct", "higher"],
                    ["Wins", playerA.wins, playerB.wins, "int", "higher"],
                    ["Losses", playerA.losses, playerB.losses, "int", "lower"],
                    [
                      "Matches",
                      playerA.wins + playerA.losses + playerA.draws,
                      playerB.wins + playerB.losses + playerB.draws,
                      "int",
                      "neutral",
                    ],
                    ["Bank shot", playerA.bankShotRate, playerB.bankShotRate, "pct", "higher"],
                    ["Career prize", playerA.prize, playerB.prize, "won", "higher"],
                    ["Ranking points", playerA.points, playerB.points, "int", "higher"],
                  ] as [string, number, number, "avg" | "int" | "pct" | "won", "higher" | "lower" | "neutral"][]
                ).map(([label, left, right, unit, mode]) => {
                  const l = Number(left) || 0;
                  const r = Number(right) || 0;
                  const leftWins = mode !== "neutral" && (mode === "lower" ? l < r : l > r);
                  const rightWins = mode !== "neutral" && (mode === "lower" ? r < l : r > l);
                  return (
                    <tr key={label}>
                      <td className="!text-left text-muted-foreground">{label}</td>
                      <td
                        className={cn(
                          "font-mono tabular-nums",
                          leftWins ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-foreground",
                        )}
                      >
                        {formatH2H(unit, left)}
                      </td>
                      <td
                        className={cn(
                          "font-mono tabular-nums",
                          rightWins ? "font-semibold text-amber-700 dark:text-amber-400" : "text-foreground",
                        )}
                      >
                        {formatH2H(unit, right)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {hasStatData(lineA) || hasStatData(lineB) ? (
        <section className="mt-8">
          <SectionHeading
            eyebrow={isAllSeasons ? "Current Season Snapshot" : "Season Comparison"}
            title={`Season Statistics · ${statsSeasonTitle}`}
          />
          <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
            <table className="stat-table">
              <thead>
                <tr>
                  <th scope="col" className="!text-left">Metric</th>
                  <th scope="col" className="!text-emerald-700 dark:!text-emerald-400">{shortA}</th>
                  <th scope="col" className="!text-amber-700 dark:!text-amber-400">{shortB}</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["Matches", lineA.matches, lineB.matches, "int", "neutral"],
                    ["Wins", lineA.wins, lineB.wins, "int", "higher"],
                    ["Losses", lineA.losses, lineB.losses, "int", "lower"],
                    ["Average", lineA.average, lineB.average, "avg", "higher"],
                    ["High run", lineA.highRun, lineB.highRun, "int", "higher"],
                    ["Innings", lineA.innings, lineB.innings, "int", "neutral"],
                    ["Caroms scored", lineA.points, lineB.points, "int", "higher"],
                    ["Bank shot", lineA.bankShotRate, lineB.bankShotRate, "pct", "higher"],
                    ["First shot", lineA.firstShotRate, lineB.firstShotRate, "pct", "higher"],
                    ["Attack success", lineA.attackRate, lineB.attackRate, "pct", "higher"],
                    ["Long run", lineA.longRunRate, lineB.longRunRate, "pct", "higher"],
                  ] as [string, number, number, "avg" | "int" | "pct", "higher" | "lower" | "neutral"][]
                ).map(([label, left, right, unit, mode]) => {
                  const l = Number(left) || 0;
                  const r = Number(right) || 0;
                  const bothPlayed = hasStatData(lineA) && hasStatData(lineB);
                  const leftWins = bothPlayed && mode !== "neutral" && (mode === "lower" ? l < r : l > r);
                  const rightWins = bothPlayed && mode !== "neutral" && (mode === "lower" ? r < l : r > l);
                  return (
                    <tr key={label}>
                      <td className="!text-left text-muted-foreground">{label}</td>
                      <td
                        className={cn(
                          "font-mono tabular-nums",
                          leftWins ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-foreground",
                        )}
                      >
                        {hasStatData(lineA) ? formatH2H(unit, left) : "—"}
                      </td>
                      <td
                        className={cn(
                          "font-mono tabular-nums",
                          rightWins ? "font-semibold text-amber-700 dark:text-amber-400" : "text-foreground",
                        )}
                      >
                        {hasStatData(lineB) ? formatH2H(unit, right) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}
