"use client";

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

/**
 * Convert a KST `HH:MM` kickoff string to the visitor's local time (or KST when selected).
 * Safe during SSR: falls back cleanly to `HH:MM KST` before hydration.
 */
export function formatKickoffDisplay(
  clock: string | undefined,
  options: { isoDay?: string; mode: TimeMode; hydrated: boolean },
): { primary: string; title: string } {
  const raw = (clock ?? "").trim();
  const m = /^(\d{1,2}):(\d{2})$/.exec(raw);
  if (!m) return { primary: raw || "Scheduled", title: raw || "Scheduled" };
  const hh = m[1].padStart(2, "0");
  const mm = m[2];
  const kstLabel = `${hh}:${mm} KST`;
  if (!options.hydrated) {
    return { primary: kstLabel, title: kstLabel };
  }
  try {
    const datePart =
      options.isoDay && /^\d{4}-\d{2}-\d{2}$/.test(options.isoDay)
        ? options.isoDay
        : new Date().toISOString().slice(0, 10);
    const kstDate = new Date(`${datePart}T${hh}:${mm}:00+09:00`);
    if (Number.isNaN(kstDate.getTime())) return { primary: kstLabel, title: kstLabel };
    const localHm = new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(kstDate);
    const tzShort =
      new Intl.DateTimeFormat(undefined, { timeZoneName: "short" })
        .formatToParts(kstDate)
        .find((p) => p.type === "timeZoneName")?.value ?? "local";
    const isKst = localHm === `${hh}:${mm}` && /KST|GMT\+9|UTC\+9/i.test(tzShort);
    if (options.mode === "kst" || isKst) {
      return {
        primary: kstLabel,
        title: isKst ? kstLabel : `${kstLabel} (${localHm} ${tzShort})`,
      };
    }
    return {
      primary: localHm,
      title: `${localHm} ${tzShort} · ${kstLabel}`,
    };
  } catch {
    return { primary: kstLabel, title: kstLabel };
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
