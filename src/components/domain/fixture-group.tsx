import { ChevronDown } from "lucide-react";
import { circuitTone } from "@/lib/circuit-tone";
import { type groupFixtures } from "./home-fixture-model";
import { HomeFixtureLine } from "./home-fixture-row";

export function FixtureGroup({ group, isExpanded, hasMainDrawGroup, date, toggleGroup }: {
  group: ReturnType<typeof groupFixtures>[number];
  isExpanded: boolean;
  hasMainDrawGroup: boolean;
  date?: string;
  toggleGroup: (key: string) => void;
}) {
  const defaultVisible =
    group.isQualifying && group.rows.length > 4
      ? hasMainDrawGroup
        ? 0
        : 8
      : 10;
  const shownRows = isExpanded ? group.rows : group.rows.slice(0, defaultVisible);
  const hiddenCount = group.rows.length - shownRows.length;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 bg-secondary/50 px-3.5 py-2 text-xs md:px-4">
        <div className="flex items-center gap-2">
          <span
            className={`size-1.5 shrink-0 rounded-full ${circuitTone(group.circuit).dot}`}
            aria-hidden="true"
          />
          <span className={`font-semibold ${circuitTone(group.circuit).text}`}>
            {group.circuitLabel}
          </span>
          <span className="text-muted-foreground">·</span>
          <span className="font-medium text-muted-foreground">{group.roundLabel}</span>
          <span className="mono text-[12px] text-muted-foreground">
            ({group.rows.length})
          </span>
          {group.isPointsFormat && (
            <span className="hidden text-[12px] text-muted-foreground sm:inline">
              · {group.circuit === "LPBA" ? "25 pts · 50 min" : "Points"}
            </span>
          )}
        </div>
        {group.rows.length > defaultVisible && (
          <button
            type="button"
            onClick={() => toggleGroup(group.key)}
            className="-my-1.5 inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:-my-1 sm:min-h-[32px] sm:text-[12px]"
          >
            <span>
              {isExpanded
                ? "Collapse"
                : defaultVisible === 0
                  ? `Show ${group.rows.length} matches`
                  : `Show all ${group.rows.length}`}
            </span>
            <ChevronDown
              className={`size-3.5 transition-transform ${isExpanded ? "rotate-180" : ""}`}
            />
          </button>
        )}
      </div>

      {shownRows.length > 0 && (
        <div className="divide-y divide-border/70">
          {shownRows.map(row => (
            <HomeFixtureLine key={row.key} row={row} roundLabel={group.roundLabel} date={date} />
          ))}
        </div>
      )}

      {hiddenCount > 0 && shownRows.length > 0 && (
        <button
          type="button"
          onClick={() => toggleGroup(group.key)}
          className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 border-t border-border/60 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground sm:min-h-[36px] sm:py-2"
        >
          <span>
            Show {hiddenCount} more {group.roundLabel.toLowerCase()} matches
          </span>
          <ChevronDown className="size-3.5" />
        </button>
      )}
    </div>
  );
}
