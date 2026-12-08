"use client";

import type { LiveFeed } from "@/lib/pba/live";

const LIVE_ACTIVE_MS = 15_000;
const LIVE_SURFACE_IDLE_MS = 30_000;
const LIVE_IDLE_MS = 60_000;
const BACKOFF_STEPS_MS = [5_000, 15_000, 30_000] as const;
const DEFAULT_MAX_AGE_MS = 4_000;
const FETCH_TIMEOUT_MS = 18_000;

type FeedListener = (feed: LiveFeed) => void;
type RefreshListener = (refreshing: boolean) => void;

let currentFeed: LiveFeed | null = null;
let lastSyncedAt = 0;
let refreshing = false;
let inFlight: Promise<LiveFeed | null> | null = null;
let inFlightFresh = false;
let inFlightStartedAt = 0;
let inFlightController: AbortController | null = null;
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let listenersAttached = false;
let consecutiveFailures = 0;

const feedListeners = new Set<FeedListener>();
const refreshListeners = new Set<RefreshListener>();

export function parseLiveTimestamp(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function getCachedLiveFeed(): LiveFeed | null {
  return currentFeed;
}

export function isLiveFeedRefreshing(): boolean {
  return refreshing;
}

function setRefreshingState(next: boolean): void {
  if (refreshing === next) return;
  refreshing = next;
  for (const listener of refreshListeners) {
    listener(next);
  }
}

function notifyFeed(feed: LiveFeed): void {
  for (const listener of feedListeners) {
    listener(feed);
  }
}

function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function isOnLiveSurface(): boolean {
  if (typeof window === "undefined") return true;
  const p = window.location.pathname;
  return p === "/" || p === "/live";
}

function nextPollDelayMs(): number {
  if (consecutiveFailures > 0) {
    const idx = Math.min(consecutiveFailures - 1, BACKOFF_STEPS_MS.length - 1);
    return BACKOFF_STEPS_MS[idx];
  }
  const hasLive = (currentFeed?.matches.length ?? 0) > 0;
  if (!isOnLiveSurface()) return LIVE_IDLE_MS;
  return hasLive ? LIVE_ACTIVE_MS : LIVE_SURFACE_IDLE_MS;
}

function clearPollTimer(): void {
  if (pollTimer !== null) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
}

function scheduleNextPoll(): void {
  clearPollTimer();
  if (typeof window === "undefined" || feedListeners.size === 0) return;
  if (isBrowserOffline()) return;
  if (typeof document !== "undefined" && document.hidden) return;

  pollTimer = setTimeout(() => {
    pollTimer = null;
    if (feedListeners.size === 0 || isBrowserOffline()) return;
    if (typeof document !== "undefined" && document.hidden) return;
    void fetchSharedLiveFeed({ force: true }).finally(() => {
      scheduleNextPoll();
    });
  }, nextPollDelayMs());
}

export function seedLiveFeed(feed: LiveFeed): LiveFeed {
  if (!currentFeed) {
    currentFeed = feed;
    return feed;
  }
  const incomingTs = parseLiveTimestamp(feed.fetchedAt);
  const existingTs = parseLiveTimestamp(currentFeed.fetchedAt);
  if (incomingTs >= existingTs) {
    currentFeed = feed;
    return feed;
  }
  return currentFeed;
}

export async function fetchSharedLiveFeed(options?: {
  force?: boolean;
  fresh?: boolean;
  maxAgeMs?: number;
  abortStale?: boolean;
}): Promise<LiveFeed | null> {
  const force = Boolean(options?.force);
  const fresh = Boolean(options?.fresh);
  const abortStale = Boolean(options?.abortStale);
  const maxAgeMs = options?.maxAgeMs ?? DEFAULT_MAX_AGE_MS;

  if (!force && !fresh && typeof document !== "undefined" && document.hidden) {
    return currentFeed;
  }

  if (!force && !fresh && isBrowserOffline()) {
    return currentFeed;
  }

  if (!force && !fresh && currentFeed && Date.now() - lastSyncedAt < maxAgeMs) {
    return currentFeed;
  }

  const inFlightTimedOut = inFlight !== null && Date.now() - inFlightStartedAt >= FETCH_TIMEOUT_MS;
  const shouldSupersede =
    inFlight !== null && (inFlightTimedOut || abortStale || (fresh && !inFlightFresh));

  if (inFlight && !shouldSupersede) {
    return inFlight;
  }

  if (shouldSupersede && inFlightController) {
    try {
      inFlightController.abort();
    } catch {}
    inFlightController = null;
  }

  const url = fresh ? "/api/live?fresh=1" : "/api/live";
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  inFlightFresh = fresh;
  inFlightStartedAt = Date.now();
  inFlightController = controller;
  setRefreshingState(true);

  const timeoutId =
    controller !== null
      ? setTimeout(() => {
          try {
            controller.abort();
          } catch {}
        }, FETCH_TIMEOUT_MS)
      : null;

  let request!: Promise<LiveFeed | null>;
  request = (async (): Promise<LiveFeed | null> => {
    try {
      const res = await fetch(url, {
        cache: "no-store",
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (inFlight !== request) return currentFeed;
      if (!res.ok) {
        consecutiveFailures += 1;
        const fallback: LiveFeed = {
          available: currentFeed?.available ?? false,
          matches: currentFeed?.matches ?? [],
          reachable: false,
          lines: currentFeed?.lines ?? [],
          fetchedAt: currentFeed?.fetchedAt ?? "",
          source: currentFeed?.source ?? "app.pbatour.org scoring terminal",
          origin: currentFeed?.origin ?? "none",
        };
        notifyFeed(fallback);
        return null;
      }

      const data = (await res.json()) as LiveFeed;
      if (inFlight !== request) return currentFeed;
      if (!data || !Array.isArray(data.matches)) return null;

      if (data.reachable === false) {
        consecutiveFailures += 1;
        const unreachableFeed: LiveFeed = currentFeed
          ? { ...currentFeed, reachable: false }
          : data;
        notifyFeed(unreachableFeed);
        return unreachableFeed;
      }

      consecutiveFailures = 0;
      lastSyncedAt = Date.now();
      const incomingTs = parseLiveTimestamp(data.fetchedAt);
      const existingTs = parseLiveTimestamp(currentFeed?.fetchedAt);
      const gainedLive = (currentFeed?.matches.length ?? 0) === 0 && data.matches.length > 0;

      if (fresh || !currentFeed || incomingTs >= existingTs || gainedLive) {
        currentFeed = data;
        notifyFeed(data);
      }
      return currentFeed;
    } catch {
      if (inFlight !== request) return currentFeed;
      consecutiveFailures += 1;
      const fallback: LiveFeed = {
        available: currentFeed?.available ?? false,
        matches: currentFeed?.matches ?? [],
        reachable: false,
        lines: currentFeed?.lines ?? [],
        fetchedAt: currentFeed?.fetchedAt ?? "",
        source: currentFeed?.source ?? "app.pbatour.org scoring terminal",
        origin: currentFeed?.origin ?? "none",
      };
      notifyFeed(fallback);
      return null;
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId);
    }
  })();

  inFlight = request;
  request.finally(() => {
    if (inFlight === request) {
      inFlight = null;
      inFlightFresh = false;
      inFlightStartedAt = 0;
      inFlightController = null;
      setRefreshingState(false);
      if (feedListeners.size > 0) {
        scheduleNextPoll();
      }
    }
  });

  return request;
}

function handleVisibilityChange(): void {
  if (typeof document === "undefined") return;
  if (document.hidden) {
    clearPollTimer();
    return;
  }
  if (!isBrowserOffline()) {
    const onLive = isOnLiveSurface();
    void fetchSharedLiveFeed({ force: true, fresh: onLive, abortStale: true });
  }
  scheduleNextPoll();
}

function handleFocus(): void {
  if (typeof document !== "undefined" && document.hidden) return;
  if (isBrowserOffline() || !isOnLiveSurface()) return;
  if (Date.now() - lastSyncedAt >= DEFAULT_MAX_AGE_MS || !currentFeed) {
    void fetchSharedLiveFeed({ force: true, abortStale: true });
  }
  scheduleNextPoll();
}

function handleOnline(): void {
  consecutiveFailures = 0;
  if (typeof document === "undefined" || !document.hidden) {
    void fetchSharedLiveFeed({ force: true, fresh: isOnLiveSurface(), abortStale: true });
  }
  scheduleNextPoll();
}

function handleOffline(): void {
  clearPollTimer();
}

function handlePageShow(event: PageTransitionEvent): void {
  if (isBrowserOffline()) return;
  if (event.persisted) {
    void fetchSharedLiveFeed({ force: true, fresh: true, abortStale: true });
  } else if (isOnLiveSurface() && Date.now() - lastSyncedAt >= DEFAULT_MAX_AGE_MS) {
    void fetchSharedLiveFeed({ force: true, abortStale: true });
  }
}

function startPollingIfNeeded(): void {
  if (typeof window === "undefined") return;
  if (!listenersAttached) {
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    listenersAttached = true;
  }
  if (pollTimer === null) {
    scheduleNextPoll();
  }
}

function stopPollingIfIdle(): void {
  if (feedListeners.size > 0) return;
  clearPollTimer();
  if (listenersAttached && typeof window !== "undefined") {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    window.removeEventListener("focus", handleFocus);
    window.removeEventListener("pageshow", handlePageShow);
    window.removeEventListener("online", handleOnline);
    window.removeEventListener("offline", handleOffline);
    listenersAttached = false;
  }
}

export function subscribeLiveFeed(listener: FeedListener): () => void {
  feedListeners.add(listener);
  startPollingIfNeeded();
  return () => {
    feedListeners.delete(listener);
    stopPollingIfIdle();
  };
}

export function subscribeLiveRefreshing(listener: RefreshListener): () => void {
  refreshListeners.add(listener);
  return () => {
    refreshListeners.delete(listener);
  };
}
