import { Suspense } from "react";
import Link from "next/link";
import { leagueByCode } from "@/lib/normalize";
import { EmptyState, SectionHeading, cn } from "@/components/ui/primitives";
import { H2HMeetings, H2HMeetingsSkeleton } from "@/components/domain/h2h-meetings";
import { type CompareModel, formatH2H } from "./compare-model";

export function CompareMeetings({ model }: { model: CompareModel }) {
  const {
    seasons, seasonCode, isAllSeasons, codeA, codeB, rawA, playerA,
    playerB, sharedType, h2h, seasonTitle, h2hWinsA, h2hWinsB, h2hMatchesPlayed, h2hSetsPlayed, shortA, shortB,
  } = model;
  return (
    <>
      {h2h && playerA && playerB ? (
        <section className="mt-8">
          <SectionHeading
            eyebrow="Head-to-Head Record"
            title="Direct Meetings"
            description={`${h2hMatchesPlayed} ${h2hMatchesPlayed === 1 ? "match" : "matches"}${h2hSetsPlayed > 0 ? ` (${h2hSetsPlayed} sets)` : ""} ${isAllSeasons ? "across all recorded seasons" : `in the ${seasonTitle} season`}.`}
          />

          <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
            <div className="border-b border-border bg-secondary/40 px-5 py-4">
              <div className="grid grid-cols-3 items-center gap-2">
                <div className="text-left">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {shortA}
                  </p>
                  <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {h2hWinsA}
                  </p>
                </div>
                <div className="text-center">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Matches won
                  </p>
                  <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
                    {h2hMatchesPlayed} played{h2hSetsPlayed > 0 ? ` · ${h2hSetsPlayed} sets` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {shortB}
                  </p>
                  <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                    {h2hWinsB}
                  </p>
                </div>
              </div>
              {h2hWinsA + h2hWinsB > 0 && (
                <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  {h2hWinsA > 0 && (
                    <span
                      className="bg-emerald-500"
                      style={{ width: `${(h2hWinsA / (h2hWinsA + h2hWinsB)) * 100}%` }}
                    />
                  )}
                  {h2hWinsB > 0 && (
                    <span
                      className="bg-amber-500"
                      style={{ width: `${(h2hWinsB / (h2hWinsA + h2hWinsB)) * 100}%` }}
                    />
                  )}
                </div>
              )}
            </div>

            <ul className="divide-y divide-border/60">
              {(
                [
                  ["Average", h2h.player1_average, h2h.player2_average, "avg", false],
                  ["High run", h2h.player1_hr, h2h.player2_hr, "int", false],
                  ["Innings", h2h.player1_inn, h2h.player2_inn, "int", true],
                  ["Points", h2h.player1_total_score, h2h.player2_total_score, "int", false],
                  ["Closing rate", h2h.player1_closing_rate, h2h.player2_closing_rate, "pct", false],
                  ["Attack success", h2h.player1_success_rate, h2h.player2_success_rate, "pct", false],
                  ["1-pointers", h2h.player1_1point, h2h.player2_1point, "int", false],
                  ["2-pointers", h2h.player1_2point, h2h.player2_2point, "int", false],
                  ["2-point rate", h2h.player1_2point_rate, h2h.player2_2point_rate, "pct", false],
                  ["Long runs", h2h.player1_long_cnt, h2h.player2_long_cnt, "int", false],
                  ["Long run rate", h2h.player1_long_rate, h2h.player2_long_rate, "pct", false],
                  ["First shot", h2h.player1_first_shot_rate, h2h.player2_first_shot_rate, "pct", false],
                  ["Sets won", h2h.player1_set_wins, h2h.player2_set_wins, "int", false],
                ] as [string, number, number, "avg" | "int" | "pct", boolean][]
              ).map(([label, left, right, unit, isNeutral]) => {
                const l = Number(left) || 0;
                const r = Number(right) || 0;
                const sum = l + r;
                const leftPct = sum > 0 ? (l / sum) * 100 : 0;
                const rightPct = sum > 0 ? 100 - leftPct : 0;
                return (
                  <li key={label} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-4">
                      <span
                        className={cn(
                          "w-16 text-left font-mono text-xs font-semibold tabular-nums",
                          !isNeutral && l > r
                            ? "text-emerald-700 dark:text-emerald-400"
                            : isNeutral
                              ? "text-foreground"
                              : "text-muted-foreground",
                        )}
                      >
                        {formatH2H(unit, left)}
                      </span>
                      <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        {label}
                      </span>
                      <span
                        className={cn(
                          "w-16 text-right font-mono text-xs font-semibold tabular-nums",
                          !isNeutral && r > l
                            ? "text-amber-700 dark:text-amber-400"
                            : isNeutral
                              ? "text-foreground"
                              : "text-muted-foreground",
                        )}
                      >
                        {formatH2H(unit, right)}
                      </span>
                    </div>
                    <div className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                      {sum > 0 && (
                        <>
                          <span
                            className={isNeutral ? "bg-foreground/35" : "bg-emerald-500"}
                            style={{ width: `${leftPct}%` }}
                          />
                          <span
                            className={isNeutral ? "bg-foreground/20" : "bg-amber-500"}
                            style={{ width: `${rightPct}%` }}
                          />
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {codeA && codeB && playerA && playerB && sharedType && (
            <Suspense fallback={<H2HMeetingsSkeleton />}>
              <H2HMeetings
                codeA={codeA}
                nameAEn={rawA?.PlayerNameEN}
                nameAEnShort={rawA?.PlayerNameENShort}
                nameA={playerA.name}
                codeB={codeB}
                nameB={playerB.name}
                pbaType={sharedType}
                expectedMatches={h2hMatchesPlayed}
                seasonCodes={
                  isAllSeasons ? seasons.map((s) => s.SeasonCode) : [seasonCode]
                }
              />
            </Suspense>
          )}
        </section>
      ) : (
        playerA &&
        playerB && (
          <EmptyState
            className="mt-8"
            title={sharedType ? "No recorded meetings" : "Different circuits"}
            description={
              sharedType
                ? isAllSeasons
                  ? `${playerA.name} and ${playerB.name} have no recorded meetings across all recorded seasons.`
                  : `${playerA.name} and ${playerB.name} have not met in the ${seasonTitle} season.`
                : `${playerA.name} (${leagueByCode(playerA.league).name}) and ${playerB.name} (${leagueByCode(playerB.league).name}) compete on different tours, so direct head-to-head records do not apply.`
            }
            action={
              sharedType && !isAllSeasons ? (
                <Link
                  href={`/compare?a=${encodeURIComponent(playerA.code)}&b=${encodeURIComponent(playerB.code)}&season=all`}
                  className="mt-1 inline-flex h-10 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:h-8"
                >
                  View All-Time H2H →
                </Link>
              ) : undefined
            }
          />
        )
      )}

      {playerA && playerB && !sharedType && (
        <p className="mt-6 rounded-xl border border-border bg-secondary/40 px-4 py-3 text-xs text-muted-foreground">
          <strong className="font-semibold text-foreground">Cross-tour format note:</strong> PBA plays 15-pt sets; LPBA plays 11-pt sets in R32+ and 25-pt / 50-min preliminary games — compare averages and scoring volume accordingly.
        </p>
      )}
    </>
  );
}
