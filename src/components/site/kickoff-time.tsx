"use client";

import type React from "react";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatKickoffDisplay, getLocalTimeZoneShort, useTimeMode } from "@/lib/prefs";
import { cn } from "@/lib/utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface KickoffTimeProps {
  /** KST clock string like "14:30" or full "YYYY-MM-DD HH:MM" (optional when `iso` is provided) */
  clock?: string | null;
  /** Canonical UTC ISO-8601 instant (e.g. "2026-12-06T09:00:00.000Z") */
  iso?: string | null;
  /** Optional ISO date "YYYY-MM-DD" when clock is "HH:MM" (anchor day for rollover delta) */
  date?: string | null;
  /** Optional IANA venue timezone (e.g. "Africa/Cairo") shown in the hover tooltip */
  venueTimeZone?: string | null;
  /** Include converted date in the active timezone ("short" = "Dec 6 · ", "iso" = "2026-12-06 ") */
  showDate?: boolean | "short" | "iso";
  /** Show explicit TZ badge ("KST" or local TZ abbrev) — default true */
  showZone?: boolean;
  className?: string;
}

function hasClockDatePrefix(clock: string | null | undefined): boolean {
  const cleaned = (clock ?? "")
    .trim()
    .replace(/\s*KST$/i, "")
    .trim();
  return /^\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}[\sT]+\d{1,2}:\d{2}(?::\d{2})?$/.test(cleaned);
}

function formatShortIsoDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const monthName = MONTHS[Number(m[2]) - 1];
  const day = Number(m[3]);
  return monthName && day >= 1 && day <= 31 ? `${monthName} ${day}` : isoDate;
}

export function KickoffTime({
  clock,
  iso,
  date,
  venueTimeZone,
  showDate = false,
  showZone = true,
  className,
}: KickoffTimeProps): React.JSX.Element {
  const { timeMode, hydrated } = useTimeMode();
  const display = formatKickoffDisplay(clock, {
    iso,
    isoDay: date,
    venueTimeZone,
    mode: timeMode,
    hydrated,
  });

  if (!display.iso) {
    return (
      <span className={cn("mono whitespace-nowrap", className)} suppressHydrationWarning>
        {display.primary}
      </span>
    );
  }

  const clockHasDate = hasClockDatePrefix(clock);
  const dateStyle: "none" | "short" | "iso" =
    showDate === "short"
      ? "short"
      : showDate === "iso" || showDate === true || clockHasDate
        ? "iso"
        : "none";

  const datePrefix =
    dateStyle === "short" && display.displayDate
      ? `${formatShortIsoDate(display.displayDate)} · `
      : dateStyle === "iso" && display.displayDate
        ? `${display.displayDate} `
        : "";

  const deltaLabel =
    dateStyle === "none" && !display.isKst && display.dayDelta !== 0
      ? display.dayDelta > 0
        ? `+${display.dayDelta}d`
        : `${display.dayDelta}d`
      : null;

  return (
    <time
      dateTime={display.iso}
      title={display.title}
      className={cn("mono inline-flex items-baseline whitespace-nowrap", className)}
      suppressHydrationWarning
    >
      <span>
        {datePrefix}
        {display.timeOnly}
      </span>
      {deltaLabel && (
        <span
          className="ml-1 rounded bg-amber-500/15 px-1 py-px text-[9.5px] font-semibold leading-none text-amber-800 dark:text-amber-300"
          title={`Crosses midnight relative to ${display.kstDate ?? "schedule"} KST`}
        >
          {deltaLabel}
        </span>
      )}
      {showZone && display.tzShort && <span className="ml-1">{display.tzShort}</span>}
    </time>
  );
}

export function TimeModeToggle({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}): React.JSX.Element {
  const { timeMode, hydrated, toggleTimeMode } = useTimeMode();
  const localTz = hydrated ? getLocalTimeZoneShort() : "KST";
  const isLocal = hydrated && timeMode === "local";
  const shortLocalTz =
    localTz && localTz.length <= 6 && !/^local$/i.test(localTz) ? localTz : null;

  const label = !hydrated
    ? "KST"
    : isLocal
      ? compact
        ? "Local"
        : shortLocalTz
          ? `Local · ${shortLocalTz}`
          : "Local"
      : "KST";

  const tooltip = !hydrated
    ? "Match timezone — click to switch between Local and KST"
    : isLocal
      ? `Showing local time (${localTz}) — click to switch to KST`
      : `Showing Korea Standard Time (KST) — click to switch to local time (${localTz})`;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={toggleTimeMode}
      aria-pressed={hydrated && timeMode === "kst"}
      aria-label={tooltip}
      title={tooltip}
      className={cn(
        "h-10 touch-manipulation gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground sm:h-9",
        compact && "px-2",
        className,
      )}
    >
      <Clock className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="mono font-medium uppercase tracking-tight" suppressHydrationWarning>
        {label}
      </span>
    </Button>
  );
}
