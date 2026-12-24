import { useMemo } from "react";
import type { UmbTzMode } from "./umb-format";
import { UmbTournamentMatchCard } from "./umb-tournament-match-card";
import { groupStageMatches, type StageBucket } from "./umb-tournament-model";

export function UmbStageSection({
  stage,
  gameNo,
  venueTimeZone,
  mode,
  highlightCountry,
  pbaCodeByPlayerKey,
}: {
  stage: StageBucket;
  gameNo: number;
  venueTimeZone: string | null;
  mode: UmbTzMode;
  highlightCountry: string;
  pbaCodeByPlayerKey: Record<string, string>;
}) {
  const groups = useMemo(() => groupStageMatches(stage), [stage]);

  return (
    <section aria-label={`${stage.label} matches`} className="space-y-3">
      <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold tracking-tight text-foreground">{stage.label}</h2>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {stage.matches.length} {stage.matches.length === 1 ? "match" : "matches"}
          </span>
        </div>
      </div>

      {groups.map((grp, idx) => (
        <div key={grp.label ?? `stage-${idx}`} className="space-y-2.5">
          {grp.label && (
            <h3 className="font-mono text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
              {grp.label}
            </h3>
          )}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {grp.matches.map((match) => (
              <UmbTournamentMatchCard
                key={match.matchNo}
                match={match}
                gameNo={gameNo}
                venueTimeZone={venueTimeZone}
                mode={mode}
                highlightCountry={highlightCountry}
                pbaCodeByPlayerKey={pbaCodeByPlayerKey}
              />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
