import Link from "@/components/ui/link";
import { Button } from "@/components/ui/button";
import type { HomeDaySlice } from "./home-types";
import { type CircuitFilter } from "./home-fixture-model";

export function FixtureEmptyState({
  activeDay,
  alternateDays,
  circuit,
  effectiveNation,
  liveOnly,
  deduplicatedHeroCount,
  selectDay,
  resetFilters,
}: {
  activeDay?: HomeDaySlice;
  alternateDays: HomeDaySlice[];
  circuit: CircuitFilter;
  effectiveNation: string;
  liveOnly: boolean;
  deduplicatedHeroCount: number;
  selectDay: (day: HomeDaySlice["key"], reset: boolean) => void;
  resetFilters: () => void;
}) {
  return (
    <div className="px-6 py-9 text-center">
      <p className="text-sm font-medium text-foreground">
        {deduplicatedHeroCount > 0
          ? `All ${deduplicatedHeroCount} active matches are live on the stage above.`
          : activeDay?.partial
            ? "Match feed did not answer completely for this date."
            : liveOnly
              ? `No live tables on ${activeDay?.shortLabel.toLowerCase() ?? "this day"} right now.`
              : circuit !== "ALL"
                ? `No ${circuit} matches scheduled for ${activeDay?.shortLabel.toLowerCase() ?? "this day"}.`
                : `No matches scheduled for ${activeDay?.label ?? "this day"}.`}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {alternateDays.length > 0
          ? "Jump to another matchday or browse the full tour calendar."
          : "Tour play resumes on the next scheduled stop."}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {(circuit !== "ALL" || effectiveNation !== "ALL" || liveOnly) && (activeDay?.rows.length ?? 0) > 0 && (
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={resetFilters}
          >
            Show all {activeDay?.rows.length} {activeDay?.shortLabel.toLowerCase()} matches
          </Button>
        )}
        {alternateDays.map((alt, i) => (
          <Button
            key={alt.key}
            type="button"
            variant={i === 0 && (activeDay?.rows.length ?? 0) === 0 ? "default" : "outline"}
            size="sm"
            onClick={() => selectDay(alt.key, true)}
          >
            {alt.shortLabel} ({alt.rows.length}) →
          </Button>
        ))}
        {alternateDays.length === 0 && (
          <Button size="sm" variant="outline" asChild>
            <Link prefetch={false} href="/schedule">Open full tour schedule →</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
