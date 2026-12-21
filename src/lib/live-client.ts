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

type PollState =
  | { phase: "suspended" }
  | { phase: "idle" | "backoff"; timer: ReturnType<typeof setTimeout> }
  | {
      phase: "fetching";
      fresh: boolean;
      startedAt: number;
      controller: AbortController;
      request: Promise<LiveFeed | null>;
    };

let poll: PollState = { phase: "suspended" };
let generation = 0;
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
  return poll.phase === "fetching";
}

function transition(next: PollState): void {
  const wasFetching = isLiveFeedRefreshing();
  if (poll.phase === "idle" || poll.phase === "backoff") clearTimeout(poll.timer);
  poll = next;
  const fetching = isLiveFeedRefreshing();
  if (fetching !== wasFetching) {
    for (const listener of refreshListeners) listener(fetching);
  }
}

function publish(feed: LiveFeed): LiveFeed {
  currentFeed = feed;
  for (const listener of feedListeners) listener(feed);
  return feed;
}

function failedPoll(data?: LiveFeed): LiveFeed | null {
  consecutiveFailures++;
  lastSyncedAt = 0;
  const previous = currentFeed ?? data ?? {
    available: false, matches: [], lines: [], fetchedAt: "",
    source: "app.pbatour.org scoring terminal", origin: "none",
  };
  const unreachable = publish({ ...previous, reachable: false });
  return data ? unreachable : null;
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

function paused(): boolean {
  return isBrowserOffline() || (typeof document !== "undefined" && document.hidden);
}

function scheduleNextPoll(): void {
  if (typeof window === "undefined" || feedListeners.size === 0 || paused()) {
    transition({ phase: "suspended" });
    return;
  }
  const timer = setTimeout(() => {
    if (paused() || !feedListeners.size) transition({ phase: "suspended" });
    else void fetchSharedLiveFeed({ force: true });
  }, nextPollDelayMs());
  transition({ phase: consecutiveFailures ? "backoff" : "idle", timer });
}

function isOlder(feed: LiveFeed): boolean {
  return parseLiveTimestamp(feed.fetchedAt) < parseLiveTimestamp(currentFeed?.fetchedAt);
}

export function seedLiveFeed(feed: LiveFeed): LiveFeed {
  if (currentFeed && isOlder(feed)) return currentFeed;
  currentFeed = feed;
  return feed;
}

async function readFeed(id: number, fresh: boolean, controller: AbortController) {
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let data: LiveFeed | undefined;
  try {
    const res = await fetch(fresh ? "/api/live?fresh=1" : "/api/live", {
      cache: "no-store", signal: controller.signal,
    });
    if (res.ok && id === generation) data = await res.json();
  } catch {
    // Network, timeout and decode failures all keep the last known scores.
  } finally {
    clearTimeout(timer);
  }
  if (id !== generation) return currentFeed;
  if (!data || !Array.isArray(data.matches) || controller.signal.aborted) return failedPoll();
  if (data.reachable === false) return failedPoll(data);
  if (isOlder(data)) return currentFeed;

  consecutiveFailures = 0;
  lastSyncedAt = Date.now();
  return publish(data);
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

  if (!force && !fresh && (paused() || (currentFeed && Date.now() - lastSyncedAt < maxAgeMs))) {
    return currentFeed;
  }

  if (poll.phase === "fetching") {
    const timedOut = Date.now() - poll.startedAt >= FETCH_TIMEOUT_MS;
    if (!timedOut && !abortStale && !(fresh && !poll.fresh)) return poll.request;
    poll.controller.abort();
  }

  const id = ++generation;
  const controller = new AbortController();
  const request = readFeed(id, fresh, controller).finally(() => {
    if (id === generation) scheduleNextPoll();
  });
  transition({ phase: "fetching", fresh, startedAt: Date.now(), controller, request });
  return request;
}

function suspendPolling(): void {
  if (poll.phase === "fetching") {
    generation++;
    poll.controller.abort();
  }
  transition({ phase: "suspended" });
}

function handleVisibilityChange(): void {
  if (paused()) suspendPolling();
  else void fetchSharedLiveFeed({ force: true, fresh: isOnLiveSurface(), abortStale: true });
}

function handleFocus(): void {
  if (paused() || !isOnLiveSurface()) return;
  if (Date.now() - lastSyncedAt >= DEFAULT_MAX_AGE_MS || !currentFeed) {
    void fetchSharedLiveFeed({ force: true, abortStale: true });
  }
}

function handleOnline(): void {
  consecutiveFailures = 0;
  handleVisibilityChange();
}

function handlePageShow(event: PageTransitionEvent): void {
  if (paused()) return;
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
    window.addEventListener("offline", suspendPolling);
    listenersAttached = true;
  }
  if (poll.phase === "suspended") {
    scheduleNextPoll();
  }
}

function stopPollingIfIdle(): void {
  if (feedListeners.size > 0) return;
  if (poll.phase !== "fetching") suspendPolling();
  if (listenersAttached && typeof window !== "undefined") {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    window.removeEventListener("focus", handleFocus);
    window.removeEventListener("pageshow", handlePageShow);
    window.removeEventListener("online", handleOnline);
    window.removeEventListener("offline", suspendPolling);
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
