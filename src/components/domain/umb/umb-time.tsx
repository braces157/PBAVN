"use client";

import { useCallback, useState } from "react";
import { Clock } from "lucide-react";
import { useTimeMode } from "@/lib/prefs";
import { cn } from "@/components/ui/primitives";
import {
  buildUmbKickoffTooltip,
  formatInstantInTimeZone,
  isoDayDiff,
  parseUmbKickoffDate,
  resolveUmbTimeZone,
  shortZoneBadge,
  type UmbTzMode,
} from "./umb-format";

/**
 * Shared UMB timezone preference hook:
 * - Syncs `"local"` <-> `"kst"` seamlessly with the global `useTimeMode()` preference
 *   (so toggling in `SiteHeader` updates every UMB screen immediately).
 * - Adds optional `"venue"` mode when a tournament's host venue is outside Korea.
 */
export function useUmbTzMode(venueTimeZone?: string | null) {
  const { timeMode, hydrated, toggleTimeMode } = useTimeMode();
  const [preferVenue, setPreferVenue] = useState(false);

  const hasDistinctVenue = Boolean(venueTimeZone && venueTimeZone !== "Asia/Seoul");
  const mode: UmbTzMode = preferVenue && hasDistinctVenue ? "venue" : timeMode;

  const setMode = useCallback(
    (next: UmbTzMode) => {
      if (next === "venue") {
        setPreferVenue(true);
        return;
      }
      setPreferVenue(false);
      if (next !== timeMode) {
        toggleTimeMode();
      }
    },
    [timeMode, toggleTimeMode],
  );

  return {
    mode,
    setMode,
    hydrated,
    hasDistinctVenue,
    targetTimeZone: resolveUmbTimeZone(mode, hydrated, venueTimeZone),
  };
}

export function UmbTzSwitcher({
  mode,
  onChange,
  venueTimeZone,
  hydrated,
  dark = false,
  className,
}: {
  mode: UmbTzMode;
  onChange: (next: UmbTzMode) => void;
  venueTimeZone?: string | null;
  hydrated: boolean;
  dark?: boolean;
  className?: string;
}) {
  const hasVenue = Boolean(venueTimeZone && venueTimeZone !== "Asia/Seoul");
  const localBadge = hydrated ? shortZoneBadge("local", true, venueTimeZone) : "Local";
  const venueBadge = hasVenue ? shortZoneBadge("venue", true, venueTimeZone) : null;

  const options: Array<{ id: UmbTzMode; label: string }> = [
    { id: "local", label: hydrated && localBadge !== "KST" ? `Local (${localBadge})` : "Local" },
    { id: "kst", label: "KST" },
    ...(hasVenue && venueBadge ? [{ id: "venue" as const, label: `Venue (${venueBadge})` }] : []),
  ];

  return (
    <div
      role="group"
      aria-label="Display timezone"
      className={cn(
        "inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border p-0.5 text-xs",
        dark
          ? "border-zinc-700 bg-zinc-900"
          : "border-border bg-secondary/70",
        className,
      )}
    >
      <span
        className={cn(
          "inline-flex items-center pl-2 pr-1",
          dark ? "text-zinc-400" : "text-muted-foreground",
        )}
        aria-hidden="true"
      >
        <Clock className="size-3" />
      </span>
      {options.map((opt) => {
        const active = hydrated ? mode === opt.id : opt.id === "kst";
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            className={cn(
              "inline-flex min-h-[30px] cursor-pointer items-center rounded-md px-2 font-mono text-[11px] font-medium transition-colors sm:min-h-[26px]",
              active
                ? dark
                  ? "bg-zinc-100 text-zinc-950"
                  : "bg-card text-foreground shadow-xs"
                : dark
                  ? "text-zinc-400 hover:text-zinc-100"
                  : "text-muted-foreground hover:text-foreground",
            )}
            suppressHydrationWarning
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Renders a canonical UMB kickoff timestamp (`kickoffIso` or fallback KST `datetime`)
 * in the viewer's selected timezone (`Local` / `KST` / `Venue`) with explicit TZ label,
 * optional `+1d`/`-1d` day-shift badge, and multi-timezone hover tooltip.
 */
export function UmbKickoffTime({
  kickoffIso,
  datetime,
  venueTimeZone,
  mode: explicitMode,
  showDate = false,
  showZone = true,
  referenceDay,
  fallback = "TBA",
  className,
}: {
  kickoffIso?: string | null;
  datetime?: string | null;
  venueTimeZone?: string | null;
  mode?: UmbTzMode;
  showDate?: boolean;
  showZone?: boolean;
  /** Optional YYYY-MM-DD of the surrounding section header to flag midnight rollover (`+1d` / `-1d`). */
  referenceDay?: string;
  fallback?: string;
  className?: string;
}) {
  const hook = useUmbTzMode(venueTimeZone);
  const effectiveMode = explicitMode ?? hook.mode;
  const hydrated = hook.hydrated;

  const date = parseUmbKickoffDate(kickoffIso, datetime);
  if (!date) {
    return <span className={cn("font-mono tabular-nums", className)}>{fallback}</span>;
  }

  const targetTz = resolveUmbTimeZone(effectiveMode, hydrated, venueTimeZone);
  const formatted = formatInstantInTimeZone(date, targetTz);
  const tooltip = buildUmbKickoffTooltip(date, venueTimeZone, hydrated);
  const delta =
    !showDate && referenceDay ? isoDayDiff(formatted.isoDay, referenceDay) : 0;

  return (
    <time
      dateTime={date.toISOString()}
      title={tooltip}
      className={cn("font-mono whitespace-nowrap tabular-nums", className)}
      suppressHydrationWarning
    >
      {showDate ? `${formatted.dateShort} · ` : ""}
      {formatted.timeHm}
      {showZone ? ` ${formatted.tzShort}` : ""}
      {delta !== 0 ? (
        <span className="ml-1 text-[10px] font-semibold opacity-80">
          {delta > 0 ? `+${delta}d` : `${delta}d`}
        </span>
      ) : null}
    </time>
  );
}
