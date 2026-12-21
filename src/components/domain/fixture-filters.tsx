import { Clock, Radio, Star } from "lucide-react";
import { flagClass } from "@/lib/flag";
import { useLocale, useTimeMode } from "@/lib/prefs";
import { Button } from "@/components/ui/button";
import { type CircuitFilter } from "./home-fixture-model";

export function FixtureFilters({
  circuit,
  circuitCounts,
  hasFollowing,
  activeNations,
  effectiveNation,
  liveOnly,
  liveTotal,
  onCircuitChange,
  onNationChange,
  onToggleLive,
}: {
  circuit: CircuitFilter;
  circuitCounts: Record<Exclude<CircuitFilter, "ALL">, number>;
  hasFollowing: boolean;
  activeNations: [string, number][];
  effectiveNation: string;
  liveOnly: boolean;
  liveTotal: number;
  onCircuitChange: (circuit: CircuitFilter) => void;
  onNationChange: (nation: string) => void;
  onToggleLive: () => void;
}) {
  const { timeMode, hydrated: timeHydrated, toggleTimeMode } = useTimeMode();
  const { t } = useLocale();
  return (
    <>
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filter by circuit"
          className="no-scrollbar inline-flex h-auto max-w-full items-center justify-start overflow-x-auto rounded-lg bg-secondary p-1 text-muted-foreground"
        >
          {(
            [
              { key: "ALL", label: t("All"), count: 0 },
              { key: "PBA", label: "PBA", count: circuitCounts.PBA },
              { key: "LPBA", label: "LPBA", count: circuitCounts.LPBA },
              { key: "TEAM", label: t("Team"), count: circuitCounts.TEAM },
              ...(hasFollowing
                ? [{ key: "FOLLOWING", label: t("Following"), count: circuitCounts.FOLLOWING, star: true }]
                : []),
            ] as Array<{ key: CircuitFilter; label: string; count: number; star?: boolean }>
          ).map((item) => {
            const active = circuit === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => onCircuitChange(item.key)}
                className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[32px] ${
                  active
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.star && (
                  <Star className="size-3 fill-amber-600 text-amber-600 dark:fill-amber-400 dark:text-amber-400" aria-hidden="true" />
                )}
                <span>{item.label}</span>
                {item.count > 0 && (
                  <span className="mono text-[10.5px] text-muted-foreground">{item.count}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleTimeMode}
            title={timeMode === "local" ? t("Local time") : t("KST time")}
            className="h-auto min-h-[38px] gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground sm:min-h-[32px]"
          >
            <Clock className="size-3.5" aria-hidden="true" />
            <span className="mono uppercase" suppressHydrationWarning>
              {timeHydrated ? (timeMode === "local" ? "Local" : "KST") : "KST"}
            </span>
          </Button>

          <Button
            type="button"
            variant={liveOnly ? "destructive" : "outline"}
            size="sm"
            onClick={onToggleLive}
            aria-pressed={liveOnly}
            className="h-auto min-h-[38px] gap-1.5 px-2.5 text-xs sm:min-h-[32px]"
          >
            <Radio className={`size-3.5 ${liveOnly ? "text-white" : "text-red-600 dark:text-red-400"}`} />
            <span>{t("Live")}{liveTotal > 0 ? ` (${liveTotal})` : ""}</span>
          </Button>
        </div>
      </div>

      {activeNations.length > 1 && (
        <div
          className="no-scrollbar mask-fade-r mb-3 flex items-center gap-1.5 overflow-x-auto pr-6 pb-0.5"
          role="group"
          aria-label="Filter by nation"
        >
          <button
            type="button"
            onClick={() => onNationChange("ALL")}
            aria-pressed={effectiveNation === "ALL"}
            className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center rounded-md px-2.5 text-xs font-medium transition-colors sm:min-h-[32px] sm:px-2 sm:text-[11px] ${
              effectiveNation === "ALL"
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            All nations
          </button>
          {activeNations.map(([code, count]) => (
            <button
              key={code}
              type="button"
              onClick={() => onNationChange(effectiveNation === code ? "ALL" : code)}
              aria-pressed={effectiveNation === code}
              className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors sm:min-h-[32px] sm:px-2 sm:text-[11px] ${
                effectiveNation === code
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <i className={flagClass(code)} aria-hidden="true" />
              <span className="mono">{code}</span>
              <span
                className={`mono text-[10.5px] ${
                  effectiveNation === code ? "text-background/90" : "text-muted-foreground"
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
