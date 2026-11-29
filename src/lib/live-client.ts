"use client";

import type { LiveFeed } from "@/lib/pba/live";

const LIVE_POLL_MS = 15_000;
const DEFAULT_MAX_AGE_MS = 4_000;

type FeedListener = (feed: LiveFeed) => void;
type RefreshListener = (refreshing: boolean) => void;

let currentFeed: LiveFeed | null = null;
let lastSyncedAt = 0;
let refreshing = false;
let inFlight: Promise<LiveFeed | null> | null = null;
let inFlightFresh = false;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let listenersAttached = false;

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
}): Promise<LiveFeed | null> {
  const force = Boolean(options?.force);
  const fresh = Boolean(options?.fresh);
  const maxAgeMs = options?.maxAgeMs ?? DEFAULT_MAX_AGE_MS;

  if (!force && !fresh && typeof document !== "undefined" && document.hidden) {
    return currentFeed;
  }

  if (!force && !fresh && currentFeed && Date.now() - lastSyncedAt < maxAgeMs) {
    return currentFeed;
  }

  if (inFlight && (!fresh || inFlightFresh)) {
    return inFlight;
  }

  const url = fresh ? "/api/live?fresh=1" : "/api/live";
  inFlightFresh = fresh;
  setRefreshingState(true);

  const request = (async (): Promise<LiveFeed | null> => {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        const fallback: LiveFeed = {
          available: currentFeed?.available ?? false,
          matches: currentFeed?.matches ?? [],
          reachable: false,
          lines: currentFeed?.lines ?? [],
          fetchedAt: new Date().toISOString(),
          source: currentFeed?.source ?? "app.pbatour.org scoring terminal",
          origin: currentFeed?.origin ?? "none",
        };
        notifyFeed(fallback);
        return null;
      }

      const data = (await res.json()) as LiveFeed;
      if (!data || !Array.isArray(data.matches)) return null;

      lastSyncedAt = Date.now();
      const incomingTs = parseLiveTimestamp(data.fetchedAt);
      const existingTs = parseLiveTimestamp(currentFeed?.fetchedAt);

      if (data.reachable === false) {
        notifyFeed(data);
        return data;
      }

      if (fresh || !currentFeed || incomingTs >= existingTs) {
        currentFeed = data;
        notifyFeed(data);
      }
      return currentFeed;
    } catch {
      const fallback: LiveFeed = {
        available: currentFeed?.available ?? false,
        matches: currentFeed?.matches ?? [],
        reachable: false,
        lines: currentFeed?.lines ?? [],
        fetchedAt: new Date().toISOString(),
        source: currentFeed?.source ?? "app.pbatour.org scoring terminal",
        origin: currentFeed?.origin ?? "none",
      };
      notifyFeed(fallback);
      return null;
    }
  })();

  inFlight = request;
  request.finally(() => {
    if (inFlight === request) {
      inFlight = null;
      inFlightFresh = false;
      setRefreshingState(false);
    }
  });

  return request;
}

function handleVisibilityChange(): void {
  if (typeof document !== "undefined" && !document.hidden) {
    void fetchSharedLiveFeed({ force: true });
  }
}

function handlePageShow(event: PageTransitionEvent): void {
  if (event.persisted) {
    void fetchSharedLiveFeed({ force: true, fresh: true });
  }
}

function startPollingIfNeeded(): void {
  if (typeof window === "undefined") return;
  if (pollTimer === null) {
    pollTimer = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        void fetchSharedLiveFeed({ force: true });
      }
    }, LIVE_POLL_MS);
  }
  if (!listenersAttached) {
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pageshow", handlePageShow);
    listenersAttached = true;
  }
}

function stopPollingIfIdle(): void {
  if (feedListeners.size > 0) return;
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (listenersAttached && typeof window !== "undefined") {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    window.removeEventListener("pageshow", handlePageShow);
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
