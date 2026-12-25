"use client";

import Link from "@/components/ui/link";
import { useMemo, useState } from "react";
import { ArrowRight, Calendar, MapPin, Search, X } from "lucide-react";
import type { UmbTournament } from "@/lib/umb/types";
import { Card } from "@/components/ui/card";
import { Chip, EmptyState, LiveChip, cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbEventLogo } from "./umb-media";
import {
  extractYear,
  formatUmbDateRange,
  isTournamentLive,
  tournamentCategoryLabel,
} from "./umb-format";

type StatusFilter = "all" | "live" | "finished";
const INITIAL_STOPS = 12;

export function UmbHubCatalog({ tournaments }: { tournaments: UmbTournament[] }) {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [year, setYear] = useState<string>("all");
  const [query, setQuery] = useState<string>("");
  const [expanded, setExpanded] = useState(false);

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const t of tournaments) {
      const y = extractYear(t.startDate) || extractYear(t.endDate);
      if (y) set.add(y);
    }
    return [...set].sort((a, b) => (a < b ? 1 : -1));
  }, [tournaments]);

  const counts = useMemo(() => {
    let live = 0;
    let finished = 0;
    for (const t of tournaments) {
      if (isTournamentLive(t)) live += 1;
      else finished += 1;
    }
    return { all: tournaments.length, live, finished };
  }, [tournaments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tournaments.filter((t) => {
      if (status === "live" && !isTournamentLive(t)) return false;
      if (status === "finished" && isTournamentLive(t)) return false;
      if (year !== "all") {
        const ty = extractYear(t.startDate) || extractYear(t.endDate);
        if (ty !== year) return false;
      }
      if (q) {
        const hay = `${t.titleEn} ${t.titleKo} ${t.cityEn} ${t.countryCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tournaments, status, year, query]);

  const showPreview = !expanded && status === "all" && year === "all" && !query.trim();
  const visible = showPreview ? filtered.slice(0, INITIAL_STOPS) : filtered;

  if (tournaments.length === 0) {
    return (
      <EmptyState
        title="No UMB tournaments available"
        description="The UMB tournament catalog from SOOP Billiards is currently empty or offline."
      />
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="space-y-3 border-b border-border bg-secondary/35 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
            {(
              [
                { id: "all", label: "All", count: counts.all },
                { id: "live", label: "Live", count: counts.live },
                { id: "finished", label: "Finished", count: counts.finished },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatus(opt.id)}
                aria-pressed={status === opt.id}
                className={cn(
                  "inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors sm:min-h-[28px]",
                  status === opt.id
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{opt.label}</span>
                <span
                  className={cn(
                    "font-mono text-[12px]",
                    status === opt.id ? "text-primary-foreground/90" : "text-muted-foreground",
                  )}
                >
                  {opt.count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search stop or city…"
              aria-label="Search UMB tournaments"
              className="h-9 w-full rounded-md border border-input bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none sm:h-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear tournament search"
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {years.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by year">
            <span className="mr-1 text-[12px] font-medium text-muted-foreground">Year</span>
            <button
              type="button"
              onClick={() => setYear("all")}
              aria-pressed={year === "all"}
              className={cn(
                "inline-flex min-h-[32px] cursor-pointer items-center rounded-md px-2.5 font-mono text-xs font-medium transition-colors sm:min-h-[26px]",
                year === "all"
                  ? "bg-foreground text-background"
                  : "border border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              All
            </button>
            {years.map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setYear(y)}
                aria-pressed={year === y}
                className={cn(
                  "inline-flex min-h-[32px] cursor-pointer items-center rounded-md px-2.5 font-mono text-xs font-medium transition-colors sm:min-h-[26px]",
                  year === y
                    ? "bg-foreground text-background"
                    : "border border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {y}
              </button>
            ))}
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="p-5">
          <EmptyState
            title="No matching tournaments"
            description="Try clearing the year, status, or search filter."
            action={
              <button
                type="button"
                onClick={() => {
                  setStatus("all");
                  setYear("all");
                  setQuery("");
                }}
                className="mt-1 inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
              >
                Reset filters
              </button>
            }
          />
        </div>
      ) : (
        <ul className="divide-y divide-border/70">
          {visible.map((t) => {
            const live = isTournamentLive(t);
            const category = tournamentCategoryLabel(t.eventCode, t.titleEn);
            return (
              <li key={t.gameNo}>
                <Link
                  href={`/umb/tournaments/${t.gameNo}`}
                  prefetch={false}
                  className="group flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-accent/45 hover:no-underline sm:px-5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <UmbEventLogo logoUrl={t.logoUrl} title={t.titleEn} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {live ? <LiveChip label="Live" /> : <Chip tone="neutral">{category}</Chip>}
                        <span className="inline-flex items-center gap-1 font-mono text-[12px] tabular-nums text-muted-foreground">
                          <Calendar className="size-3" aria-hidden="true" />
                          {formatUmbDateRange(t.startDate, t.endDate)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold text-foreground group-hover:text-[var(--pba)]">
                        {t.titleEn}
                      </p>
                      {(t.cityEn || t.countryCode) && (
                        <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          <UmbCountryFlag code={t.countryCode} />
                          <MapPin className="size-3" aria-hidden="true" />
                          <span>
                            {t.cityEn ? `${t.cityEn}${t.countryCode ? `, ${t.countryCode}` : ""}` : t.countryCode}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-[var(--pba)]">
                    <span>Matches</span>
                    <ArrowRight
                      className="size-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {visible.length < filtered.length && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="w-full cursor-pointer border-t border-border px-4 py-3 text-sm font-medium text-[var(--pba)] hover:bg-accent/45"
        >
          Show all {filtered.length} tournaments
        </button>
      )}
    </Card>
  );
}
