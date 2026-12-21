import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { UmbLiveFeed } from "@/lib/umb/types";
import { initialFeedState, reconcileFeed } from "./umb-live-board-model";

const POLL_INTERVAL_MS = 15_000;
const SCHEDULE_SYNC_EVERY_N_POLLS = 4;

export function useUmbLiveFeed(initial: UmbLiveFeed) {
  const [state, dispatch] = useReducer(reconcileFeed, initial, initialFeedState);
  const { feed, generation, syncSchedule } = state;
  const request = useRef<AbortController | null>(null);
  const latest = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const pollCountRef = useRef<number>(0);
  const lastSyncAtRef = useRef<number>(Date.parse(initial.fetchedAt || "") || 0);
  const lastFetchedAtRef = useRef<number>(Date.parse(initial.fetchedAt || "") || 0);

  const fetchFeed = useCallback(async (opts?: { fresh?: boolean; includeSchedule?: boolean }) => {
    const full = opts?.includeSchedule ?? Boolean(opts?.fresh);
    const generation = ++latest.current;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setRefreshing(true);
    try {
      const params = new URLSearchParams();
      if (!full) params.set("mode", "poll");
      if (opts?.fresh) params.set("fresh", "1");
      const url = "/api/umb/live" + (params.size ? "?" + params : "");
      const response = await fetch(url, { cache: "no-store", signal });
      if (!response.ok) throw new Error("Live feed unavailable");
      const payload: Partial<UmbLiveFeed> = await response.json();
      if (signal.aborted) return;
      dispatch({ generation, full, payload });
      if (payload.reachable !== false) {
        const incomingAt = payload.fetchedAt ? Date.parse(payload.fetchedAt) : Number.NaN;
        if (!Number.isFinite(incomingAt) || incomingAt >= lastFetchedAtRef.current) {
          if (Number.isFinite(incomingAt)) lastFetchedAtRef.current = incomingAt;
          setElapsedSec(0);
          lastSyncAtRef.current = Date.now();
        }
      }
    } catch {
      if (!signal.aborted) dispatch({ generation, full, payload: { reachable: false } });
    } finally {
      if (!signal.aborted) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    dispatch({ generation: ++latest.current, reset: initial });
    pollCountRef.current = 0;
    const initialAt = Date.parse(initial.fetchedAt) || 0;
    lastSyncAtRef.current = initialAt;
    lastFetchedAtRef.current = initialAt;
    setElapsedSec(0);
    setRefreshing(false);
    const now = Date.now();
    setNowMs(now);
    const initialAgeMs = now - Date.parse(initial.fetchedAt || "");
    if (!Number.isFinite(initialAgeMs) || initialAgeMs > 5_000) {
      void fetchFeed({ fresh: true, includeSchedule: true });
    }

    const syncOnReturn = () => {
      if (Date.now() - lastSyncAtRef.current < 5_000) return;
      void fetchFeed({ fresh: true, includeSchedule: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncOnReturn();
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) void fetchFeed({ fresh: true, includeSchedule: true });
    };
    const onFocus = () => {
      if (Date.now() - lastSyncAtRef.current > 10_000) {
        void fetchFeed({ fresh: true, includeSchedule: true });
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onFocus);

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      pollCountRef.current += 1;
      const includeSchedule = pollCountRef.current % SCHEDULE_SYNC_EVERY_N_POLLS === 0;
      void fetchFeed({ includeSchedule });
    }, POLL_INTERVAL_MS);
    return () => {
      request.current?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchFeed, initial]);

  // Only a committed transition may launch a full request.
  useEffect(() => {
    if (syncSchedule && generation === latest.current) void fetchFeed({ includeSchedule: true });
  }, [syncSchedule, generation, fetchFeed]);

  useEffect(() => {
    const tick = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(tick);
  }, [feed.fetchedAt]);

  return { feed, refreshing, elapsedSec, nowMs, fetchFeed };
}
