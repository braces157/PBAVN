import Link from "next/link";
import { PlayCircle, Search, Users, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/primitives";
import { federationLabel } from "./umb-format";
import { UmbCountryFlag } from "./umb-media";
import { UmbTzSwitcher, type useUmbTzMode } from "./umb-time";
import {
  PINNED_COUNTRIES,
  type StageBucket,
  type TournamentFilters,
  type tournamentOptions,
} from "./umb-tournament-model";

export function UmbTournamentFilters({
  gameNo,
  venueTimeZone,
  timeZone: { mode, setMode, hydrated },
  stages,
  matchCount,
  totalShown,
  options: { countryCounts, secondaryCountries, vodCount },
  filters,
  onChange,
}: {
  gameNo: number;
  venueTimeZone: string | null;
  timeZone: ReturnType<typeof useUmbTzMode>;
  stages: StageBucket[];
  matchCount: number;
  totalShown: number;
  options: ReturnType<typeof tournamentOptions>;
  filters: TournamentFilters;
  onChange: (filters: TournamentFilters) => void;
}) {
  const { selectedStage, country, query, vodOnly } = filters;
  const scheduleHref = `/umb/schedule?gameNo=${gameNo}${
    country !== "ALL" ? `&country=${encodeURIComponent(country)}` : ""
  }`;

  return (
    <Card className="overflow-hidden">
      <div className="space-y-3 bg-secondary/30 px-4 py-3.5 sm:px-5">
        {/* Stage filters */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5"
            role="group"
            aria-label="Tournament stages"
          >
            <button
              type="button"
              aria-pressed={selectedStage === "ALL"}
              onClick={() => onChange({ ...filters, selectedStage: "ALL" })}
              className={cn(
                "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors sm:min-h-[30px]",
                selectedStage === "ALL"
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <span>All Stages</span>
              <span className="font-mono text-[10.5px] opacity-80">{matchCount}</span>
            </button>

            {stages.map((stage) => {
              const active = selectedStage === stage.key;
              return (
                <button
                  key={stage.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChange({ ...filters, selectedStage: stage.key })}
                  className={cn(
                    "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors sm:min-h-[30px]",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span>{stage.label}</span>
                  <span className="font-mono text-[10.5px] opacity-75">{stage.matches.length}</span>
                </button>
              );
            })}
          </div>

          <UmbTzSwitcher
            mode={mode}
            onChange={setMode}
            venueTimeZone={venueTimeZone}
            hydrated={hydrated}
          />
        </div>

        {/* Country Quick-Filter Chips */}
        {countryCounts.size > 0 && (
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter tournament matches by country"
          >
            <button
              type="button"
              onClick={() => onChange({ ...filters, country: "ALL" })}
              aria-pressed={country === "ALL"}
              className={cn(
                "inline-flex min-h-[30px] cursor-pointer items-center rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[26px]",
                country === "ALL"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              All countries
            </button>

            {PINNED_COUNTRIES.map((code) => {
              const count = countryCounts.get(code) ?? 0;
              const active = country === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChange({ ...filters, country: active ? "ALL" : code })}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs font-semibold transition-colors sm:min-h-[26px]",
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
                  <span className="font-mono text-[10px] opacity-80">{count}</span>
                </button>
              );
            })}

            {secondaryCountries.map(([code, count]) => {
              const active = country === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChange({ ...filters, country: active ? "ALL" : code })}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[26px]",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  <UmbCountryFlag code={code} />
                  <span className="font-mono text-[10.5px]">{code}</span>
                  <span className="font-mono text-[10px] opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Search, VOD filter, and Country Schedule link */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64 max-w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => onChange({ ...filters, query: e.target.value })}
                placeholder="Search player or country (e.g. Vietnam)…"
                aria-label="Search matches in tournament"
                className="h-8 w-full rounded-md border border-input bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => onChange({ ...filters, query: "" })}
                  aria-label="Clear match search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            {vodCount > 0 && (
              <button
                type="button"
                onClick={() => onChange({ ...filters, vodOnly: !vodOnly })}
                aria-pressed={vodOnly}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors",
                  vodOnly
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <PlayCircle className="size-3.5" aria-hidden="true" />
                <span>With VOD</span>
                <span className="font-mono text-[10.5px] opacity-80">{vodCount}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-mono tabular-nums text-muted-foreground">
              {totalShown} {totalShown === 1 ? "match" : "matches"} shown
            </span>
            <Link
              href={scheduleHref}
              prefetch={false}
              className="inline-flex items-center gap-1 font-medium text-[var(--pba)] hover:underline"
            >
              <Users className="size-3.5" aria-hidden="true" />
              <span>View By Player</span>
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
