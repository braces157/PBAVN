import Link from "@/components/ui/link";
import { average, grouped, percent } from "@/lib/format";
import { EmptyState, Panel } from "@/components/ui/primitives";
import { FilterRow } from "@/components/domain/filter-bar";
import { DataStatus } from "@/components/site/data-status";
import type { ProfileModel } from "./profile-model";
import { HeadlineStat, RecordBar, RateRow, VolumeCell } from "./stat-primitives";

export function SeasonStats({ model }: { model: ProfileModel }) {
  const {
    memCode, seasons, seasonCode, seasonUnavailable, fieldSize, failures, league,
    hasData, line, seasonTitle, autoFallbackFrom,
  } = model;
  return (
    <div id="season" className="scroll-mt-24 space-y-4">
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
            Season statistics
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">{seasonTitle}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Official PBA season aggregate across all recorded events.
          </p>
        </div>
        <FilterRow
          label="Season"
          basePath={`/players/${memCode}`}
          paramKey="season"
          active={seasonCode}
          params={{}}
          options={seasons.map((s) => ({
            value: s.SeasonCode,
            label: s.SeasonTitle || s.SeasonCode,
          }))}
        />
      </div>

      {autoFallbackFrom && (
        <p className="rounded-lg border border-border bg-secondary/50 px-3.5 py-2 text-xs text-muted-foreground">
          No <span className="font-medium text-foreground">{autoFallbackFrom}</span> matches logged yet — showing most recent active season (<span className="font-medium text-foreground">{seasonTitle}</span>).
        </p>
      )}

      {hasData ? (
        <>
          <Panel>
            <div className="grid grid-cols-2 md:grid-cols-4">
              <HeadlineStat label="Average" value={average(line.average)} rank={line.ranks.average} field={fieldSize} accent />
              <HeadlineStat label="High run" value={grouped(line.highRun)} rank={line.ranks.highRun} field={fieldSize} />
              <HeadlineStat label="Win rate" value={percent(line.winRate)} rank={line.ranks.winRate} field={fieldSize} />
              <HeadlineStat label="Caroms scored" value={grouped(line.points)} rank={line.ranks.points} field={fieldSize} />
            </div>
            <div className="grid gap-x-8 gap-y-4 border-t border-border bg-secondary/40 px-4 py-4 md:grid-cols-2">
              <RecordBar label="Match record" wins={line.wins} losses={line.losses} />
              <RecordBar label="Set record" wins={line.setWins} losses={line.setLosses} />
            </div>
          </Panel>

          <div className="grid gap-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <Panel title="Shot profile" meta="success rate · circuit rank">
              <ul className="divide-y divide-border/60">
                <RateRow
                  label="Bank shot"
                  shortHint="2-pt bank share"
                  hint="Share of total points scored via 2-point bank shots."
                  value={line.bankShotRate}
                  rank={line.ranks.bankShotRate}
                  field={fieldSize}
                />
                <RateRow
                  label="First shot"
                  shortHint="Opening break"
                  hint="Success rate on the opening break/first shot of an inning."
                  value={line.firstShotRate}
                  rank={line.ranks.firstShotRate}
                  field={fieldSize}
                />
                <RateRow
                  label="Attack success"
                  shortHint="Shots scored"
                  hint="Percentage of all shot attempts scored."
                  value={line.attackRate}
                  rank={line.ranks.attackRate}
                  field={fieldSize}
                />
                <RateRow
                  label="Long run"
                  shortHint="5+ pt streaks"
                  hint="Frequency of high-scoring 5+ point runs."
                  value={line.longRunRate}
                  rank={line.ranks.longRunRate}
                  field={fieldSize}
                />
                <RateRow
                  label="Shootout"
                  shortHint="2–2 sudden death"
                  hint="Win rate in sudden-death 2–2 shootouts (R128/R64)."
                  value={line.shootoutRate}
                  rank={line.ranks.shootoutRate}
                  field={fieldSize}
                />
              </ul>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 bg-secondary/40 px-4 py-2 text-[12px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-1.5 w-3 rounded-full bg-amber-500" />
                  Top 3
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-1.5 w-3 rounded-full bg-emerald-500" />
                  Top 25%
                </span>
                <span className="ml-auto">
                  <Link href="/about#rules" className="font-medium text-[var(--pba)] hover:underline">
                    Glossary →
                  </Link>
                </span>
              </p>
            </Panel>

            <Panel title="Volume">
              <div className="grid grid-cols-2 gap-px bg-border/60">
                <VolumeCell label="Matches" value={grouped(line.matches)} />
                <VolumeCell label="Innings" value={grouped(line.innings)} />
                <VolumeCell
                  label="Innings / match"
                  value={line.matches ? (line.innings / line.matches).toFixed(1) : "—"}
                />
                <VolumeCell
                  label="Sets played"
                  value={line.setWins + line.setLosses > 0 ? grouped(line.setWins + line.setLosses) : "—"}
                />
                <VolumeCell label="One-point scores" value={grouped(line.onePoint)} />
                <VolumeCell label="Two-point scores" value={grouped(line.twoPoint)} />
              </div>
            </Panel>
          </div>
        </>
      ) : seasonUnavailable ? (
        <DataStatus failures={failures.length > 0 ? failures : ["season statistics"]} />
      ) : (
        <EmptyState
          title="No recorded statistics"
          description={`This player has no ${league.name} match data logged for the selected season. Try an earlier season above.`}
        />
      )}
    </div>
  );
}
