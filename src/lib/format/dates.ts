import type { PbaDate } from "../pba/types.ts";

/** Anything date-shaped the API or our own models can hand us. */
export type DateLike = PbaDate | Date;

export function toDate(value: DateLike): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "string") {
    // A date-only key is a calendar day, not a UTC instant: `new Date` would
    // read it as UTC midnight and push a host west of UTC to the previous day.
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return parseIsoDay(value);
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value === "object" && "year" in value && "monthValue" in value) {
    return new Date(value.year, value.monthValue - 1, value.dayOfMonth ?? 1, 12, 0, 0);
  }
  return null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDate(value: DateLike, withYear = true): string {
  const date = toDate(value);
  if (!date) return "—";
  const base = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  return withYear ? `${base}, ${date.getFullYear()}` : base;
}

export function fmtDateShort(value: DateLike): string {
  const date = toDate(value);
  if (!date) return "—";
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

/** "31 Oct – 8 Nov 2026", collapsing the year when both ends share it. */
export function fmtRange(start: DateLike, end: DateLike): string {
  const a = toDate(start);
  const b = toDate(end);
  if (!a && !b) return "Dates to be announced";
  if (!a) return fmtDate(end);
  if (!b) return fmtDate(start);
  if (a.getTime() === b.getTime()) return fmtDate(a);
  if (a.getFullYear() === b.getFullYear()) {
    return `${fmtDateShort(a)} – ${fmtDate(b)}`;
  }
  return `${fmtDate(a)} – ${fmtDate(b)}`;
}

/** Local midnight copy — never mutates the caller's Date. */
function atMidnight(date: Date): Date {
  const copy = new Date(date.getTime());
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function dayCount(start: DateLike, end: DateLike): number | null {
  const a = toDate(start);
  const b = toDate(end);
  if (!a || !b) return null;
  return Math.round((atMidnight(b).getTime() - atMidnight(a).getTime()) / 86_400_000) + 1;
}

/** Whole-day difference between two YYYY-MM-DD keys (positive when `b` is later). */
function diffIsoDays(aKey: string, bKey: string): number | null {
  const a = parseIsoDay(aKey);
  const b = parseIsoDay(bKey);
  if (!a || !b) return null;
  const aUtc = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const bUtc = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((bUtc - aUtc) / 86_400_000);
}

export function daysUntil(value: DateLike, now = new Date()): number | null {
  const key = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : isoDay(value);
  if (!key) return null;
  return diffIsoDays(kstDay(now), key);
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The first day of the week containing `value`, Monday. */
export function startOfWeek(value: DateLike): Date | null {
  const date = toDate(value);
  if (!date) return null;
  const monday = atMidnight(date);
  const offset = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - offset);
  return monday;
}

export interface RailDayGroup {
  key: string;
  monthKey: string;
  label: string;
  days: string[];
}

/**
 * Group ISO `YYYY-MM-DD` days into Monday-first week blocks split at calendar
 * month boundaries so cross-month weeks (e.g. Nov 30 – Dec 6) render Dec 1
 * under the new month heading instead of the previous month.
 */
export function groupDaysByWeekAndMonth(days: string[]): RailDayGroup[] {
  const groups: RailDayGroup[] = [];
  for (const day of days) {
    const monday = startOfWeek(day);
    const weekKey = monday ? (isoDay(monday) ?? day) : day;
    const monthKey = day.slice(0, 7);
    const key = `${weekKey}::${monthKey}`;
    const existing = groups.find((group) => group.key === key);
    if (existing) {
      existing.days.push(day);
    } else {
      const label =
        parseIsoDay(day)?.toLocaleDateString("en-GB", { month: "short", year: "numeric" }) ?? "";
      groups.push({ key, monthKey, label, days: [day] });
    }
  }
  return groups;
}

/** Index of a day within its Monday-first week: 0 = Monday. */
export function weekIndex(value: DateLike): number {
  const date = toDate(value);
  if (!date) return 0;
  return (date.getDay() + 6) % 7;
}

/** `2026-10-20`, in local time, as the rail's stable key. */
export function isoDay(value: DateLike): string | null {
  const date = toDate(value);
  if (!date) return null;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** A `YYYY-MM-DD` string read back as local noon (DST-safe), rejecting rolled-over dates. */
export function parseIsoDay(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const parsed = new Date(year, month - 1, day, 12, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/** Midnight today — the anchor every "today" test uses. */
export function startOfToday(now = new Date()): Date {
  return atMidnight(now);
}

const KST_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The calendar date in Korea, the clock the association schedules on. A UTC
 * server would otherwise open "today" nine hours early. */
export function kstDay(now = new Date()): string {
  return KST_DAY.format(now);
}

/** Shift a day key by whole days, staying on local midnight across DST. */
export function shiftIsoDay(day: string, days: number): string {
  const base = parseIsoDay(day) ?? atMidnight(new Date());
  base.setDate(base.getDate() + days);
  return isoDay(base) as string;
}

/** "Tue" / "Tuesday" for a day key. */
export function weekdayOf(value: DateLike, long = false): string {
  const date = toDate(value);
  if (!date) return "—";
  return (long ? WEEKDAYS_LONG : WEEKDAYS)[date.getDay()];
}

/** The small two-line date block used by rails and row gutters. */
export function dateParts(value: DateLike): { day: string; month: string; weekday: string } {
  const date = toDate(value);
  if (!date) return { day: "—", month: "", weekday: "" };
  return {
    day: String(date.getDate()).padStart(2, "0"),
    month: MONTHS[date.getMonth()].toUpperCase(),
    weekday: WEEKDAYS[date.getDay()],
  };
}

/** "Today", "Tomorrow", "Yesterday", else "Tue 17 Nov". */
export function relativeDay(value: DateLike): string {
  const date = toDate(value);
  if (!date) return "Date to be announced";
  const diff = daysUntil(date) ?? 0;
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return `${weekdayOf(date)} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** Inclusive list of day keys from start to end, capped so a long event cannot run away. */
export function dayKeys(start: DateLike, end: DateLike, cap = 40): string[] {
  const first = startOfToday(toDate(start) ?? parseIsoDay(kstDay()) ?? new Date());
  const last = startOfToday(toDate(end) ?? first);
  const keys: string[] = [];
  const cursor = new Date(first.getTime());
  while (cursor.getTime() <= last.getTime() && keys.length < cap) {
    keys.push(isoDay(cursor) as string);
    cursor.setDate(cursor.getDate() + 1);
  }
  return keys;
}

/** How far through an event a day key sits: 1-based day number, or null outside it. */
export function dayOfEvent(day: string, start: DateLike, end: DateLike): number | null {
  const target = parseIsoDay(day);
  const first = toDate(start);
  const last = toDate(end);
  if (!target || !first || !last) return null;
  const from = atMidnight(first).getTime();
  const to = atMidnight(last).getTime();
  const at = atMidnight(target).getTime();
  if (at < from || at > to) return null;
  return Math.round((at - from) / 86_400_000) + 1;
}

/** "18:30", from a local `YYYY-MM-DD HH:MM(:SS)` stamp or a Date. */
export function clockLabel(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") {
    const match = value.match(/(?:^|\s|T)(\d{1,2}):(\d{2})(?::\d{2})?\s*$/);
    if (match) return `${match[1].padStart(2, "0")}:${match[2]}`;
    return null;
  }
  if (value instanceof Date) {
    return `${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`;
  }
  return null;
}

/** The date half of a local `YYYY-MM-DD HH:MM` stamp. */
export function stampDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}
