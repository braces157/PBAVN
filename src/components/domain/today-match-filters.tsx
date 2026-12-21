import { Search, X } from "lucide-react";
import { cn } from "@/components/ui/primitives";
import { flagClass } from "@/lib/flag";
import { countryLabel } from "./today-match-model";

export function TodayMatchFilters({
  query,
  setQuery,
  activeCountry,
  setSelectedCountry,
  countryCounts,
  total,
  visible,
}: {
  query: string;
  setQuery: (query: string) => void;
  activeCountry: string;
  setSelectedCountry: React.Dispatch<React.SetStateAction<string>>;
  countryCounts: [string, number][];
  total: number;
  visible: number;
}) {
  const hasFilters = activeCountry !== "ALL" || query.trim().length > 0;
  return (
    <div className="space-y-2.5 border-b border-border bg-secondary/25 px-3.5 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search player or country…"
            aria-label="Filter matches by player or country"
            className="h-9 w-full rounded-md border border-border bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSelectedCountry("ALL");
              setQuery("");
            }}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-md border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:h-8"
          >
            Reset ({visible}/{total})
          </button>
        )}
      </div>

      {countryCounts.length > 0 && (
        <div
          className="no-scrollbar mask-fade-r flex items-center gap-1.5 overflow-x-auto pr-4"
          role="group"
          aria-label="Filter matches by country"
        >
          <button
            type="button"
            onClick={() => setSelectedCountry("ALL")}
            aria-pressed={activeCountry === "ALL"}
            className={cn(
              "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px] sm:text-[11px]",
              activeCountry === "ALL"
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            <span>All</span>
            <span
              className={cn(
                "mono text-[10.5px]",
                activeCountry === "ALL" ? "text-background/85" : "text-muted-foreground",
              )}
            >
              {total}
            </span>
          </button>
          {countryCounts.map(([iso2, count]) => {
            const selected = activeCountry === iso2;
            const pinned = iso2 === "VN" || iso2 === "KR";
            return (
              <button
                key={iso2}
                type="button"
                onClick={() => setSelectedCountry((prev) => (prev === iso2 ? "ALL" : iso2))}
                aria-pressed={selected}
                title={`Filter ${countryLabel(iso2)} players`}
                className={cn(
                  "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px] sm:text-[11px]",
                  selected
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                <i className={flagClass(iso2)} aria-hidden="true" />
                <span className="mono font-semibold">{iso2}</span>
                {pinned && <span className="hidden sm:inline">{countryLabel(iso2)}</span>}
                <span
                  className={cn(
                    "mono text-[10.5px]",
                    selected ? "text-background/85" : "text-muted-foreground",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
