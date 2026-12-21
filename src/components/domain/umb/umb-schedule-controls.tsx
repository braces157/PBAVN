import Link from "next/link";
import { Calendar, List, Loader2, MapPin, Search, Users, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbEventLogo } from "./umb-media";
import { UmbTzSwitcher } from "./umb-time";
import { federationLabel, formatUmbDateRange, isTournamentLive, shortZoneBadge } from "./umb-format";
import { PINNED_COUNTRIES } from "./umb-country-index";
import { type ScheduleViewState } from "./umb-schedule-view";

export function ScheduleControls({ schedule }: { schedule: ScheduleViewState }) {
  const {
    nowMs, matches, tournaments, selectedGameNo, country, setCountry, viewMode, setViewMode, setSelectedDay,
    selectedTournament, loadingTournament, venueTimeZone, mode, setMode, hydrated, query,
    setQuery, zonedToday, countryStats, countryAndSearchMatches, dayOptions, effectiveDay,
    handleTournamentChange, resetFilters, hasActiveFilter,
  } = schedule;
  const { secondaryCountries } = countryStats;
  const reference = new Date(nowMs ?? (Date.parse(selectedTournament?.startDate ?? "") || 0));
  const activeTzBadge = shortZoneBadge(mode, hydrated, venueTimeZone, reference);
  const venueTzBadge =
    venueTimeZone && venueTimeZone !== "Asia/Seoul"
      ? shortZoneBadge("venue", true, venueTimeZone, reference)
      : null;

  return (
    <Card className="overflow-hidden">
      {/* Row 1: Tournament Picker + View Switcher + Timezone Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          {selectedTournament && (
            <UmbEventLogo
              logoUrl={selectedTournament.logoUrl}
              title={selectedTournament.titleEn}
              size="sm"
            />
          )}
          <div className="min-w-0">
            {tournaments.length > 1 ? (
              <label className="block">
                <span className="sr-only">Select UMB tournament</span>
                <select
                  value={selectedGameNo ?? ""}
                  onChange={(e) => handleTournamentChange(e.target.value)}
                  className="h-8 max-w-[290px] rounded-md border border-input bg-card px-2.5 text-xs font-semibold text-foreground focus:border-ring focus:outline-none sm:max-w-[360px]"
                >
                  {selectedGameNo && !tournaments.some(t => t.gameNo === selectedGameNo) && (
                    <option value={selectedGameNo}>{selectedTournament?.titleEn || `Tournament #${selectedGameNo}`}</option>
                  )}
                  {tournaments.slice(0, 20).map((t) => (
                    <option key={t.gameNo} value={String(t.gameNo)}>
                      {isTournamentLive(t) ? "● LIVE · " : ""}
                      {t.titleEn}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="truncate text-sm font-semibold text-foreground">
                {selectedTournament?.titleEn ?? "UMB Schedule"}
              </p>
            )}
            {selectedTournament && (
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
                {(selectedTournament.cityEn || selectedTournament.countryCode) && (
                  <span className="inline-flex items-center gap-1">
                    <UmbCountryFlag code={selectedTournament.countryCode} />
                    <MapPin className="size-3" aria-hidden="true" />
                    <span>
                      {selectedTournament.cityEn || selectedTournament.countryCode}
                    </span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Calendar className="size-3" aria-hidden="true" />
                  {formatUmbDateRange(selectedTournament.startDate, selectedTournament.endDate)}
                </span>
                <Link
                  href={`/umb/tournaments/${selectedTournament.gameNo}`}
                  prefetch={false}
                  className="font-medium text-[var(--pba)] hover:underline"
                >
                  Bracket &amp; stages →
                </Link>
                {loadingTournament && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[var(--pba)]">
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                    Loading…
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Toggle: Chronological vs By Player */}
          <div
            role="group"
            aria-label="Schedule layout"
            className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-secondary/70 p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode("chronological")}
              aria-pressed={viewMode === "chronological"}
              className={cn(
                "inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors sm:min-h-[26px]",
                viewMode === "chronological"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <List className="size-3.5" aria-hidden="true" />
              <span>Chronological</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("players")}
              aria-pressed={viewMode === "players"}
              className={cn(
                "inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors sm:min-h-[26px]",
                viewMode === "players"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Users className="size-3.5" aria-hidden="true" />
              <span>By Player</span>
            </button>
          </div>

          <UmbTzSwitcher
            mode={mode}
            onChange={setMode}
            venueTimeZone={venueTimeZone}
            hydrated={hydrated}
          />
        </div>
      </div>

      {/* Row 2: Country Switcher Strip + Full Country Select + Smart Search */}
      <div className="space-y-3 border-b border-border bg-secondary/15 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search player, opponent, or country (e.g. Vietnam, Tran)…"
              aria-label="Search UMB schedule"
              className="h-9 w-full rounded-md border border-input bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none sm:h-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear schedule search"
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <select
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
            }}
            aria-label="Filter by country"
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus:border-ring focus:outline-none sm:h-8"
          >
            <option value="ALL">All countries ({countryStats.sorted.length})</option>
            {countryStats.sorted.map(([code, count]) => (
              <option key={code} value={code}>
                {code} — {federationLabel(code)} ({count} matches)
              </option>
            ))}
          </select>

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

        {/* Country Quick-Filter Chips: All + VN + KR pinned first */}
        <div
          className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="group"
          aria-label="Country schedule filters"
        >
          <button
            type="button"
            onClick={() => {
              setCountry("ALL");
            }}
            aria-pressed={country === "ALL"}
            className={cn(
              "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px]",
              country === "ALL"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <span>All</span>
            <span className="font-mono text-[10.5px]">{matches.length}</span>
          </button>

          {PINNED_COUNTRIES.map((code) => {
            const count = countryStats.matchCounts.get(code) ?? 0;
            const active = country === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setCountry(active ? "ALL" : code);
                }}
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
                <span className="hidden text-[11px] font-medium sm:inline">
                  {federationLabel(code)}
                </span>
                <span className="font-mono text-[10.5px]">{count}</span>
              </button>
            );
          })}

          {secondaryCountries.length > 0 && (
            <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
          )}

          {secondaryCountries.map(([code, count]) => {
            const active = country === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setCountry(active ? "ALL" : code);
                }}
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
                <span className="font-mono text-[10px]">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 3: Timezone-Aware Day Strip */}
      {dayOptions.length > 0 && (
        <div className="space-y-2 px-4 py-3 sm:px-5">
          <div
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
            role="group"
            aria-label="Filter by day"
          >
            <button
              type="button"
              aria-pressed={effectiveDay === "all"}
              onClick={() => setSelectedDay("all")}
              className={cn(
                "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors sm:min-h-[30px]",
                effectiveDay === "all"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <span>All days</span>
              <span className="font-mono text-[10.5px]">
                {countryAndSearchMatches.length}
              </span>
            </button>

            {dayOptions.map((d) => {
              const active = effectiveDay === d.isoDay;
              const isToday = d.isoDay === zonedToday.today;
              return (
                <button
                  key={d.isoDay}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedDay(d.isoDay)}
                  className={cn(
                    "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[30px]",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : d.count === 0
                        ? "border-border/70 bg-secondary/40 text-muted-foreground hover:text-foreground"
                        : "border-border bg-card text-foreground hover:bg-accent/50",
                  )}
                  suppressHydrationWarning
                >
                  {isToday && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 rounded-full",
                        active ? "bg-red-400" : "bg-red-500",
                      )}
                    />
                  )}
                  <span>{d.header.shortLabel}</span>
                  <span className="font-mono text-[10.5px]">{d.count}</span>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-muted-foreground" suppressHydrationWarning>
            Day buckets &amp; kickoffs shown in{" "}
            <strong className="font-mono font-semibold text-foreground">{activeTzBadge}</strong>
            {venueTzBadge && selectedTournament?.cityEn
              ? ` · ${selectedTournament.cityEn} venue is ${venueTzBadge}`
              : ""}
            {" · "}Hover any time for Local / Venue / KST.
          </p>
        </div>
      )}
    </Card>
  );
}
