"use client";

import type React from "react";
import { formatKickoffDisplay, useTimeMode } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export interface KickoffTimeProps {
  /** KST clock string like "14:30" or full "YYYY-MM-DD HH:MM" */
  clock: string;
  /** Optional ISO date "YYYY-MM-DD" when clock is "HH:MM" */
  date?: string | null;
  /** Show explicit TZ badge ("KST" or local TZ abbrev) — default true */
  showZone?: boolean;
  className?: string;
}

interface ParsedClock {
  hm: string;
  isoDay?: string;
  hasDatePrefix: boolean;
}

function parseClockInput(clock: string, date?: string | null): ParsedClock | null {
  const cleaned = (clock ?? "")
    .trim()
    .replace(/\s*KST$/i, "")
    .trim();
  if (!cleaned) return null;

  const fullMatch = /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})[\sT]+(\d{1,2}):(\d{2})$/.exec(cleaned);
  if (fullMatch) {
    const isoDay = `${fullMatch[1]}-${fullMatch[2].padStart(2, "0")}-${fullMatch[3].padStart(2, "0")}`;
    const hm = `${fullMatch[4].padStart(2, "0")}:${fullMatch[5]}`;
    return { hm, isoDay, hasDatePrefix: true };
  }

  const hmMatch = /^(\d{1,2}):(\d{2})$/.exec(cleaned);
  if (hmMatch) {
    const hm = `${hmMatch[1].padStart(2, "0")}:${hmMatch[2]}`;
    const cleanDate = (date ?? "").trim();
    const isoDay = /^\d{4}-\d{2}-\d{2}$/.test(cleanDate) ? cleanDate : undefined;
    return { hm, isoDay, hasDatePrefix: false };
  }

  return null;
}

function localZoneAndDate(isoDay: string | undefined, hm: string): { tzShort: string; localDate: string | null } {
  try {
    const datePart = isoDay ?? new Date().toISOString().slice(0, 10);
    const kstDate = new Date(`${datePart}T${hm}:00+09:00`);
    if (Number.isNaN(kstDate.getTime())) return { tzShort: "KST", localDate: null };
    const tzShort =
      new Intl.DateTimeFormat(undefined, { timeZoneName: "short" })
        .formatToParts(kstDate)
        .find((part) => part.type === "timeZoneName")?.value ?? "local";
    const localDate = isoDay
      ? new Intl.DateTimeFormat("en-CA", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(kstDate)
      : null;
    return { tzShort, localDate };
  } catch {
    return { tzShort: "KST", localDate: null };
  }
}

export function KickoffTime({
  clock,
  date,
  showZone = true,
  className,
}: KickoffTimeProps): React.JSX.Element {
  const { timeMode, hydrated } = useTimeMode();
  const parsed = parseClockInput(clock, date);

  if (!parsed) {
    const fallback = (clock ?? "").trim() || "Scheduled";
    return <span className={cn("mono whitespace-nowrap", className)}>{fallback}</span>;
  }

  const { hm, isoDay, hasDatePrefix } = parsed;
  const display = formatKickoffDisplay(hm, {
    isoDay,
    mode: timeMode,
    hydrated,
  });

  const isKstOutput = !hydrated || timeMode === "kst" || display.primary.endsWith("KST");
  let label: string;

  if (isKstOutput) {
    const base = hasDatePrefix && isoDay ? `${isoDay} ${hm}` : hm;
    label = showZone ? `${base} KST` : base;
  } else {
    const { tzShort, localDate } = localZoneAndDate(isoDay, hm);
    const base = hasDatePrefix && localDate ? `${localDate} ${display.primary}` : display.primary;
    label = showZone ? `${base} ${tzShort}` : base;
  }

  const dateTime = isoDay ? `${isoDay}T${hm}:00+09:00` : hm;

  return (
    <time
      dateTime={dateTime}
      title={display.title}
      className={cn("mono whitespace-nowrap", className)}
      suppressHydrationWarning
    >
      {label}
    </time>
  );
}
