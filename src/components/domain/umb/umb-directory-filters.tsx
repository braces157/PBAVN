import { ArrowDown, ArrowUp, Search, Sparkles, X } from "lucide-react";
import { grouped } from "@/lib/format";
import { cn } from "@/components/ui/primitives";
import { federationLabel } from "./umb-format";
import { UmbCountryFlag } from "./umb-media";
import type { UmbDirectoryState } from "./use-umb-directory-state";

const PINNED_COUNTRIES = ["VN", "KR"] as const;

export function UmbDirectoryFilters({
  filters: { query, country, pbaOnly, sortKey, sortDir },
  options: { countryCounts, allCountries, quickSecondary, crossoverCount },
  playerCount,
  matchCount,
  selectSort,
  updateFilters,
  resetFilters,
}: Pick<
  UmbDirectoryState,
  "filters" | "options" | "playerCount" | "matchCount" | "selectSort" | "updateFilters" | "resetFilters"
>) {
  const hasActiveFilter = Boolean(query.trim()) || country !== "ALL" || pbaOnly;

  return (
    <>
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            UMB Player Directory
          </h2>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {grouped(matchCount)}
            {hasActiveFilter ? ` of ${grouped(playerCount)}` : ""} players
          </span>
        </div>

        <div className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible" role="group" aria-label="Sort players">
          <span className="shrink-0 text-[11px] font-medium text-muted-foreground">Sort:</span>
          {(
            [
              { id: "rank", label: "World Rank" },
              { id: "avg", label: "Career AVG" },
              { id: "hr", label: "Best HR" },
              { id: "matches", label: "Matches" },
              { id: "wins", label: "Wins" },
            ] as const
          ).map((opt) => {
            const active = sortKey === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => selectSort(opt.id)}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-[28px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 text-[11px] font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{opt.label}</span>
                {active &&
                  (sortDir === "asc" ? (
                    <ArrowUp className="size-3" aria-hidden="true" />
                  ) : (
                    <ArrowDown className="size-3" aria-hidden="true" />
                  ))}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search + Country Select + Quick Chips */}
      <div className="space-y-3 border-b border-border bg-secondary/20 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => updateFilters({ query: e.target.value })}
              placeholder={`Search ${grouped(playerCount)} UMB players (e.g. Merckx, Quyet Chien)…`}
              aria-label="Search UMB players"
              className="h-9 w-full rounded-md border border-input bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none sm:h-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => updateFilters({ query: "" })}
                aria-label="Clear player search"
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <select
            value={country}
            onChange={(e) => updateFilters({ country: e.target.value })}
            aria-label="Filter by country"
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus:border-ring focus:outline-none sm:h-8"
          >
            <option value="ALL">All countries ({allCountries.length})</option>
            {allCountries.map(([code, count]) => (
              <option key={code} value={code}>
                {code} — {federationLabel(code)} ({count})
              </option>
            ))}
          </select>

          {crossoverCount > 0 && (
            <button
              type="button"
              onClick={() => updateFilters({ pbaOnly: !pbaOnly })}
              aria-pressed={pbaOnly}
              className={cn(
                "inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[32px]",
                pbaOnly
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-border bg-card text-foreground hover:bg-accent",
              )}
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>PBA Crossover</span>
              <span className="font-mono text-[10.5px] opacity-80">{crossoverCount}</span>
            </button>
          )}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>

        {/* Highlighted Quick Country Filter Chips */}
        <div
          className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="group"
          aria-label="Quick country filters"
        >
          <button
            type="button"
            onClick={() => updateFilters({ country: "ALL" })}
            aria-pressed={country === "ALL"}
            className={cn(
              "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px]",
              country === "ALL"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <span>All</span>
            <span className="font-mono text-[10.5px] opacity-75">{grouped(playerCount)}</span>
          </button>

          {PINNED_COUNTRIES.map((code) => {
            const count = countryCounts.get(code) ?? 0;
            const active = country === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => updateFilters({ country: active ? "ALL" : code })}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-semibold transition-colors sm:min-h-[28px]",
                  active
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-[var(--pba)]/35 bg-[var(--pba)]/8 text-foreground hover:bg-[var(--pba)]/15",
                )}
              >
                <UmbCountryFlag code={code} />
                <span>{code}</span>
                <span className="hidden text-[11px] font-medium opacity-85 sm:inline">
                  {federationLabel(code)}
                </span>
                <span className="font-mono text-[10.5px] opacity-80">{count}</span>
              </button>
            );
          })}

          {quickSecondary.length > 0 && (
            <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
          )}

          {quickSecondary.map((code) => {
            const count = countryCounts.get(code) ?? 0;
            const active = country === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => updateFilters({ country: active ? "ALL" : code })}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[28px]",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <UmbCountryFlag code={code} />
                <span className="font-mono text-[11px]">{code}</span>
                <span className="font-mono text-[10px] opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
