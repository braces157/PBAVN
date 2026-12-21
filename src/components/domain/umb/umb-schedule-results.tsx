import { Clock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/primitives";
import { UmbCountryFlag } from "./umb-media";
import { UmbKickoffTime } from "./umb-time";
import { federationLabel } from "./umb-format";
import { type ScheduleViewState } from "./umb-schedule-view";
import { ScheduleMatchRow } from "./umb-schedule-row";
import { PlayerScheduleCard } from "./umb-player-schedule-card";

export function ScheduleResults({ schedule }: { schedule: ScheduleViewState }) {
  const {
    country, viewMode, setViewMode, setSelectedDay, selectedTournament,
    matches, pbaCodeByPlayerKey, loadingTournament, failed, venueTimeZone, mode, nowMs,
    activeTableByMatchNo, zonedToday, countryAndSearchMatches, dayOptions, effectiveDay,
    visibleMatches, chronologicalDays, playerGroups, activeSummary, resetFilters, hasActiveFilter,
  } = schedule;
  return (
    <>
      {/* Country Spotlight Banner when a specific country is chosen */}
      {country !== "ALL" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--pba)]/30 bg-[var(--pba)]/6 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <UmbCountryFlag code={country} />
            <span className="text-sm font-semibold text-foreground">
              {federationLabel(country)} ({country}) Schedule
            </span>
            <span className="font-mono text-muted-foreground tabular-nums">
              {activeSummary.playerCount} {activeSummary.playerCount === 1 ? "player" : "players"} ·{" "}
              {activeSummary.total} {activeSummary.total === 1 ? "match" : "matches"}
              {activeSummary.live > 0 ? ` · ${activeSummary.live} live` : ""}
              {activeSummary.upcoming > 0 ? ` · ${activeSummary.upcoming} upcoming` : ""}
              {activeSummary.finished > 0 ? ` · ${activeSummary.finished} final` : ""}
            </span>
          </div>

          {activeSummary.nextKickoff && (
            <div className="flex items-center gap-1.5 font-mono text-xs text-foreground">
              <Clock className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
              <span className="text-muted-foreground">Next:</span>
              <UmbKickoffTime
                kickoffIso={activeSummary.nextKickoff.toISOString()}
                venueTimeZone={venueTimeZone}
                mode={mode}
                showDate
              />
            </div>
          )}
        </div>
      )}

      {/* Results Area */}
      {!matches.length && (loadingTournament || failed) ? (
        <EmptyState title={loadingTournament ? "Loading schedule…" : "Schedule unavailable"} />
      ) : visibleMatches.length === 0 ? (
        (() => {
          const selectedDayLabel =
            effectiveDay !== "all"
              ? (dayOptions.find((d) => d.isoDay === effectiveDay)?.header.shortLabel ?? effectiveDay)
              : null;
          return (
            <EmptyState
              title={
                matches.length === 0
                  ? "No scheduled matches published yet"
                  : country !== "ALL" && selectedDayLabel
                    ? `No ${federationLabel(country)} matches on ${selectedDayLabel}`
                    : country !== "ALL"
                      ? `No ${federationLabel(country)} matches in this selection`
                      : selectedDayLabel
                        ? `No matches on ${selectedDayLabel}`
                        : "No matches match your filter"
              }
              description={
                matches.length === 0
                  ? "Upcoming match schedules appear here as soon as SOOP Billiards publishes the tournament draw."
                  : selectedDayLabel && countryAndSearchMatches.length > 0
                    ? `${country !== "ALL" ? federationLabel(country) : "This filter"} has ${countryAndSearchMatches.length} ${countryAndSearchMatches.length === 1 ? "match" : "matches"} on other days of this tournament. Switch to All days or pick another date above.`
                    : "Try switching to All days, choosing another country, or clearing the search."
              }
              action={
                hasActiveFilter ? (
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                    {effectiveDay !== "all" && (
                      <button
                        type="button"
                        onClick={() => setSelectedDay("all")}
                        className="inline-flex h-8 cursor-pointer items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                      >
                        Show all days
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : undefined
              }
            />
          );
        })()
      ) : viewMode === "players" ? (
        /* BY PLAYER VIEW */
        playerGroups.length === 0 ? (
          <EmptyState
            title="No players matched"
            description="Only confirmed (non-TBD) players appear in By Player mode. Switch to Chronological to inspect TBD qualifier slots."
            action={
              <button
                type="button"
                onClick={() => setViewMode("chronological")}
                className="mt-1 inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
              >
                Switch to Chronological
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {playerGroups.map((group) => (
              <PlayerScheduleCard
                key={group.key}
                group={group}
                mode={mode}
                venueTimeZone={venueTimeZone}
                activeTableByMatchNo={activeTableByMatchNo}
                nowMs={nowMs}
                selectedGameNo={selectedTournament?.gameNo ?? null}
              />
            ))}
          </div>
        )
      ) : (
        /* CHRONOLOGICAL VIEW */
        <div className="space-y-6">
          {chronologicalDays.map((dayGroup) => (
            <section key={dayGroup.isoDay} aria-label={dayGroup.header.title} className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
                <div className="flex items-center gap-2">
                  {dayGroup.isoDay === zonedToday.today && (
                    <span className="size-2 rounded-full bg-red-500" aria-hidden="true" />
                  )}
                  <h2
                    className="text-base font-semibold tracking-tight text-foreground"
                    suppressHydrationWarning
                  >
                    {dayGroup.header.title}
                  </h2>
                </div>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {dayGroup.matches.length}{" "}
                  {dayGroup.matches.length === 1 ? "match" : "matches"}
                </span>
              </div>

              <Card className="overflow-hidden">
                <ul className="divide-y divide-border/70">
                  {dayGroup.matches.map((match) => (
                    <ScheduleMatchRow
                      key={match.matchNo}
                      match={match}
                      highlightCountry={country}
                      mode={mode}
                      venueTimeZone={venueTimeZone}
                      referenceDay={dayGroup.isoDay !== "tba" ? dayGroup.isoDay : undefined}
                      liveTable={activeTableByMatchNo.get(match.matchNo) ?? null}
                      pbaCodeByPlayerKey={pbaCodeByPlayerKey}
                      nowMs={nowMs}
                    />
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
