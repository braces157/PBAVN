"use client";

import { kstDay as kstTodayIso } from "./format/dates.ts";
import { useCallback, useEffect, useState } from "react";

export type Locale = "en" | "vi";
export type TimeMode = "local" | "kst";

const LOCALE_KEY = "pba-locale-v1";
const TIME_KEY = "pba-timemode-v1";
const ALERT_KEY = "pba-live-alerts-v1";
const SYNC_EVENT = "pba-prefs-change";

const VI_DICT: Record<string, string> = {
  // Primary nav
  Matches: "Trận đấu",
  Live: "Trực tiếp",
  Tournaments: "Giải đấu",
  Schedule: "Lịch thi đấu",
  Players: "Cơ thủ",
  Rankings: "Bảng xếp hạng",
  "Team League": "Team League",
  Compare: "Đối đầu",
  Stats: "Thống kê",
  News: "Tin tức",
  Following: "Theo dõi",
  "Search players…": "Tìm cơ thủ…",
  // Match center & filters
  "Matches & Results": "Trận đấu & Kết quả",
  Yesterday: "Hôm qua",
  Today: "Hôm nay",
  Tomorrow: "Ngày mai",
  All: "Tất cả",
  Team: "Đồng đội",
  "Full day schedule →": "Xem cả ngày →",
  "Full schedule →": "Lịch đầy đủ →",
  "Live Arena": "Trực tiếp",
  "Read story": "Đọc bài",
  // 3-cushion glossary & stats
  Average: "Trung bình (AVG)",
  "High run": "Series cao (HR)",
  "Bank shot": "A-băng (2 điểm)",
  Shootout: "Luân lưu",
  "Win rate": "Tỉ lệ thắng",
  Points: "Điểm số",
  Innings: "Lượt cơ",
  // Actions & alerts
  Share: "Chia sẻ",
  Copied: "Đã chép link",
  "Local time": "Giờ địa phương",
  "KST time": "Giờ Hàn (KST)",
  "Grid view": "Xem nhiều bàn",
  "Focus view": "Xem 1 bàn",
  "Sound alerts": "Âm báo điểm",
  "Live alerts": "Thông báo trực tiếp",
};

export function tr(locale: Locale, key: string): string {
  return locale === "vi" ? (VI_DICT[key] ?? key) : key;
}

function readLocal<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw && (allowed as readonly string[]).includes(raw)) return raw as T;
  } catch {}
  return fallback;
}

function writeLocal(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
    window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  } catch {}
}

export function useLocale() {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const sync = () => setLocaleState(readLocal(LOCALE_KEY, ["en", "vi"] as const, "en"));
    sync();
    window.addEventListener(SYNC_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SYNC_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setLocale = useCallback((next: Locale) => {
    writeLocal(LOCALE_KEY, next);
    setLocaleState(next);
  }, []);

  const toggleLocale = useCallback(() => {
    const next: Locale = readLocal(LOCALE_KEY, ["en", "vi"] as const, "en") === "vi" ? "en" : "vi";
    writeLocal(LOCALE_KEY, next);
    setLocaleState(next);
  }, []);

  const t = useCallback((key: string) => tr(locale, key), [locale]);
  return { locale, setLocale, toggleLocale, t };
}

export function useTimeMode() {
  const [timeMode, setTimeModeState] = useState<TimeMode>("local");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    const sync = () => setTimeModeState(readLocal(TIME_KEY, ["local", "kst"] as const, "local"));
    sync();
    window.addEventListener(SYNC_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SYNC_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggleTimeMode = useCallback(() => {
    const next: TimeMode =
      readLocal(TIME_KEY, ["local", "kst"] as const, "local") === "local" ? "kst" : "local";
    writeLocal(TIME_KEY, next);
    setTimeModeState(next);
  }, []);

  return { timeMode, hydrated, toggleTimeMode };
}

export function useLiveAlerts() {
  const [enabled, setEnabledState] = useState(false);

  useEffect(() => {
    const sync = () => setEnabledState(readLocal(ALERT_KEY, ["0", "1"] as const, "0") === "1");
    sync();
    window.addEventListener(SYNC_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SYNC_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggleAlerts = useCallback(async () => {
    const current = readLocal(ALERT_KEY, ["0", "1"] as const, "0") === "1";
    const next = !current;
    if (next && typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {}
    }
    writeLocal(ALERT_KEY, next ? "1" : "0");
    setEnabledState(next);
  }, []);

  return { enabled, toggleAlerts };
}

export interface KickoffDisplay {
  /** Backward-compatible display string (`"18:00 KST"` in KST/SSR, `"16:00"` in local mode). */
  primary: string;
  /** Bare `HH:MM` in the active timezone (or fallback label when unparseable). */
  timeOnly: string;
  /** Short timezone badge for the active display (`"KST"` or viewer local TZ like `"GMT+7"`). */
  tzShort: string;
  /** Clock with explicit timezone and optional day-rollover marker (`"22:30 -1d GMT+7"`). */
  withZone: string;
  /** Rich tooltip showing Local, KST, and optional Venue time. */
  title: string;
  /** Calendar date (`YYYY-MM-DD`) in the active display timezone, if known. */
  displayDate: string | null;
  /** Calendar date (`YYYY-MM-DD`) in KST, if known. */
  kstDate: string | null;
  /** Day offset of local display date relative to the source schedule day (`-1`, `0`, `+1`). */
  dayDelta: number;
  /** True when the displayed time is in KST (or pre-hydration SSR). */
  isKst: boolean;
  /** Canonical UTC ISO-8601 instant when resolved. */
  iso: string | null;
}

export { kstTodayIso };

// Building an Intl formatter costs far more than using one, and every kickoff cell needs three.
const zoneFormatters = new Map<string | undefined, ReturnType<typeof createZoneFormatters>>();

function createZoneFormatters(timeZone?: string) {
  return {
    day: new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }),
    clock: new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      hourCycle: "h23",
    }),
    zone: new Intl.DateTimeFormat(timeZone ? "en-US" : undefined, { timeZone, timeZoneName: "short" }),
  };
}

function formatPartsInZone(
  date: Date,
  timeZone?: string,
): { isoDate: string; hm: string; tzShort: string } {
  let formatters = zoneFormatters.get(timeZone);
  if (!formatters) {
    formatters = createZoneFormatters(timeZone);
    zoneFormatters.set(timeZone, formatters);
  }
  const isoDate = formatters.day.format(date);
  const hm = formatters.clock.format(date).replace(/^24:/, "00:");
  const tzPart =
    formatters.zone
      .formatToParts(date)
      .find((part) => part.type === "timeZoneName")?.value ?? (timeZone === "Asia/Seoul" ? "KST" : "local");
  const tzShort = timeZone === "Asia/Seoul" ? "KST" : tzPart;
  return { isoDate, hm, tzShort };
}

function diffIsoDateDays(baseIso: string, targetIso: string): number {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseIso);
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(targetIso);
  if (!a || !b) return 0;
  const utcA = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]));
  const utcB = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
  return Math.round((utcB - utcA) / 86_400_000);
}

/** Short label for the viewer's local timezone (e.g. `GMT+7`, `EST`, `CET`). */
export function getLocalTimeZoneShort(date = new Date()): string {
  try {
    return formatPartsInZone(date, undefined).tzShort;
  } catch {
    return "Local";
  }
}

function parseKstClockToInstant(
  clock: string | null | undefined,
  isoDay?: string | null,
): { instant: Date; kstDate: string; kstHm: string; explicitDay: boolean } | null {
  const cleaned = (clock ?? "")
    .trim()
    .replace(/\s*KST$/i, "")
    .trim();
  if (!cleaned) return null;

  const fullMatch = /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})[\sT]+(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(cleaned);
  if (fullMatch) {
    const kstDate = `${fullMatch[1]}-${fullMatch[2].padStart(2, "0")}-${fullMatch[3].padStart(2, "0")}`;
    const kstHm = `${fullMatch[4].padStart(2, "0")}:${fullMatch[5]}`;
    const instant = new Date(`${kstDate}T${kstHm}:00+09:00`);
    if (Number.isNaN(instant.getTime())) return null;
    return { instant, kstDate, kstHm, explicitDay: true };
  }

  const hmMatch = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(cleaned);
  if (hmMatch) {
    const kstHm = `${hmMatch[1].padStart(2, "0")}:${hmMatch[2]}`;
    const cleanDay = (isoDay ?? "").trim();
    const explicitDay = /^\d{4}-\d{2}-\d{2}$/.test(cleanDay);
    const kstDate = explicitDay ? cleanDay : kstTodayIso();
    const instant = new Date(`${kstDate}T${kstHm}:00+09:00`);
    if (Number.isNaN(instant.getTime())) return null;
    return { instant, kstDate, kstHm, explicitDay };
  }

  return null;
}

/**
 * Convert a canonical UTC ISO instant or KST `HH:MM` kickoff string to the visitor's
 * local time (or KST when selected), with optional venue-timezone tooltip context.
 * Safe during SSR: falls back cleanly to `HH:MM KST` before hydration.
 */
export function formatKickoffDisplay(
  clock: string | null | undefined,
  options: {
    iso?: string | null;
    isoDay?: string | null;
    venueTimeZone?: string | null;
    mode: TimeMode;
    hydrated: boolean;
  },
): KickoffDisplay {
  let instant: Date | null = null;
  let kstDate: string | null = null;
  let kstHm: string | null = null;
  const cleanIsoDay = (options.isoDay ?? "").trim();
  const validIsoDay = /^\d{4}-\d{2}-\d{2}$/.test(cleanIsoDay) ? cleanIsoDay : null;

  if (options.iso) {
    const parsed = new Date(options.iso);
    if (!Number.isNaN(parsed.getTime())) {
      instant = parsed;
      const kstParts = formatPartsInZone(parsed, "Asia/Seoul");
      kstDate = kstParts.isoDate;
      kstHm = kstParts.hm;
    }
  }

  if (!instant) {
    const parsedClock = parseKstClockToInstant(clock, validIsoDay);
    if (parsedClock) {
      instant = parsedClock.instant;
      kstDate = parsedClock.kstDate;
      kstHm = parsedClock.kstHm;
    }
  }

  if (!instant || !kstDate || !kstHm) {
    const fallback = (clock ?? "").trim() || "Scheduled";
    return {
      primary: fallback,
      timeOnly: fallback,
      tzShort: "",
      withZone: fallback,
      title: fallback,
      displayDate: validIsoDay,
      kstDate: validIsoDay,
      dayDelta: 0,
      isKst: true,
      iso: null,
    };
  }

  const kstLabel = `${kstHm} KST`;
  const isoString = instant.toISOString();

  let venueParts: { isoDate: string; hm: string; tzShort: string } | null = null;
  if (options.venueTimeZone) {
    try {
      venueParts = formatPartsInZone(instant, options.venueTimeZone);
    } catch {
      venueParts = null;
    }
  }

  if (!options.hydrated) {
    const venueNote =
      venueParts && (venueParts.hm !== kstHm || venueParts.isoDate !== kstDate)
        ? ` · Venue ${venueParts.isoDate !== kstDate ? `${venueParts.isoDate} ` : ""}${venueParts.hm} ${venueParts.tzShort}`
        : "";
    return {
      primary: kstLabel,
      timeOnly: kstHm,
      tzShort: "KST",
      withZone: kstLabel,
      title: `${kstLabel}${venueNote}`,
      displayDate: kstDate,
      kstDate,
      dayDelta: 0,
      isKst: true,
      iso: isoString,
    };
  }

  try {
    const local = formatPartsInZone(instant, undefined);
    const refDay = validIsoDay ?? kstDate;
    const dayDelta = diffIsoDateDays(refDay, local.isoDate);
    const isKst =
      local.hm === kstHm &&
      local.isoDate === kstDate &&
      /KST|GMT\+9|UTC\+9/i.test(local.tzShort);

    const kstCrossed = local.isoDate !== kstDate;
    const localTitle = `${kstCrossed ? `${local.isoDate} ` : ""}${local.hm} ${local.tzShort}`;
    const kstTitle = `${kstCrossed ? `${kstDate} ` : ""}${kstLabel}`;
    const venueTitle =
      venueParts && (venueParts.hm !== kstHm || venueParts.isoDate !== kstDate)
        ? `Venue ${venueParts.isoDate !== local.isoDate ? `${venueParts.isoDate} ` : ""}${venueParts.hm} ${venueParts.tzShort}`
        : null;

    if (options.mode === "kst" || isKst) {
      const parts = [kstTitle];
      if (!isKst) parts.push(localTitle);
      if (venueTitle && !(venueParts && venueParts.hm === local.hm && venueParts.isoDate === local.isoDate && !isKst)) {
        parts.push(venueTitle);
      }
      return {
        primary: kstLabel,
        timeOnly: kstHm,
        tzShort: "KST",
        withZone: kstLabel,
        title: parts.join(" · "),
        displayDate: kstDate,
        kstDate,
        dayDelta: 0,
        isKst: true,
        iso: isoString,
      };
    }

    const parts = [localTitle, kstTitle];
    if (venueTitle) parts.push(venueTitle);
    const deltaText = dayDelta !== 0 ? ` ${dayDelta > 0 ? `+${dayDelta}d` : `${dayDelta}d`}` : "";

    return {
      primary: local.hm,
      timeOnly: local.hm,
      tzShort: local.tzShort,
      withZone: `${local.hm}${deltaText} ${local.tzShort}`,
      title: parts.join(" · "),
      displayDate: local.isoDate,
      kstDate,
      dayDelta,
      isKst: false,
      iso: isoString,
    };
  } catch {
    return {
      primary: kstLabel,
      timeOnly: kstHm,
      tzShort: "KST",
      withZone: kstLabel,
      title: kstLabel,
      displayDate: kstDate,
      kstDate,
      dayDelta: 0,
      isKst: true,
      iso: isoString,
    };
  }
}

/** Synthesizes a subtle, pleasant carom-click chime using Web Audio (zero audio files). */
export function playScoreChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
    setTimeout(() => void ctx.close().catch(() => {}), 300);
  } catch {}
}
