"use client";

import { useMemo, useState } from "react";
import type { UmbMatch } from "@/lib/umb/types";
import { EmptyState } from "@/components/ui/primitives";
import { UmbStageSection } from "./umb-stage-section";
import { useUmbTzMode } from "./umb-time";
import { UmbTournamentFilters } from "./umb-tournament-filters";
import {
  buildStages,
  tournamentOptions,
  tournamentResults,
  type TournamentFilters,
} from "./umb-tournament-model";

const DEFAULT_FILTERS: TournamentFilters = {
  selectedStage: "ALL",
  country: "ALL",
  query: "",
  vodOnly: false,
};

export function UmbTournamentMatches({
  gameNo,
  venueTimeZone,
  matches,
  pbaCodeByPlayerKey,
}: {
  gameNo: number;
  venueTimeZone: string | null;
  matches: UmbMatch[];
  pbaCodeByPlayerKey: Record<string, string>;
}) {
  const timeZone = useUmbTzMode(venueTimeZone);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [showAllStages, setShowAllStages] = useState(false);

  const stages = useMemo(() => buildStages(matches), [matches]);
  const options = useMemo(() => tournamentOptions(matches), [matches]);
  const { renderedStages, totalShown, renderedCount } = useMemo(
    () => tournamentResults(stages, filters, showAllStages),
    [stages, filters, showAllStages],
  );

  if (matches.length === 0) {
    return (
      <EmptyState
        title="No matches published yet"
        description="Match draws and results will appear here once SOOP Billiards publishes the tournament schedule."
      />
    );
  }

  return (
    <div className="space-y-5">
      <UmbTournamentFilters
        gameNo={gameNo}
        venueTimeZone={venueTimeZone}
        timeZone={timeZone}
        stages={stages}
        matchCount={matches.length}
        totalShown={totalShown}
        options={options}
        filters={filters}
        onChange={setFilters}
      />

      {renderedStages.length === 0 ? (
        <EmptyState
          title="No matches found"
          description="Try clearing the player/country search or switching back to All Stages."
          action={
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="mt-1 inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
            >
              Reset filters
            </button>
          }
        />
      ) : (
        <div className="space-y-7">
          {renderedStages.map((stage) => (
            <UmbStageSection
              key={stage.key}
              stage={stage}
              gameNo={gameNo}
              venueTimeZone={venueTimeZone}
              mode={timeZone.mode}
              highlightCountry={filters.country}
              pbaCodeByPlayerKey={pbaCodeByPlayerKey}
            />
          ))}
          {totalShown > renderedCount && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setShowAllStages(true)}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:bg-accent"
              >
                <span>
                  Show all {totalShown} matches ({totalShown - renderedCount} earlier qualification
                  matches)
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
