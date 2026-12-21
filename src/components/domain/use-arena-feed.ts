"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveFeed, LiveMatch } from "@/lib/pba/live";
import { fetchSharedLiveFeed, getCachedLiveFeed, isLiveFeedRefreshing, parseLiveTimestamp, seedLiveFeed, subscribeLiveFeed, subscribeLiveRefreshing } from "@/lib/live-client";
import { stillUpcoming, upcomingQueue, type LiveArenaUpcomingItem } from "./arena-model";
import { kstDay } from "@/lib/format";
import type { UpcomingLite } from "@/app/api/upcoming/route";

function useUpcoming(initial: LiveArenaUpcomingItem[], matches: LiveMatch[]) {
  const [day, setDay] = useState(() => kstDay());
  const [queue, setQueue] = useState(() => stillUpcoming(initial, matches));
  const history = useRef({ day, seen: new Map<string, LiveMatch>() });
  const membership = JSON.stringify(matches.map(m => m.pstCode || m.key).sort());

  useEffect(() => {
    const timer = setInterval(() => setDay(kstDay()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (history.current.day !== day) {
      history.current = { day, seen: new Map() };
      setQueue([]);
    }
    for (const match of matches) history.current.seen.set(match.pstCode || match.key, match);
  }, [day, matches]);

  useEffect(() => {
    // The day board can lag behind the terminal, even after the table disappears.
    const seen = [...history.current.seen.values()];
    setQueue(current => stillUpcoming(current, seen));
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const response = await fetch("/api/upcoming", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const data: { today: string; matches: UpcomingLite[] } = await response.json();
        if (!controller.signal.aborted && data.today === day && Array.isArray(data.matches)) {
          setQueue(upcomingQueue(data.matches, day, seen));
        }
      } catch {
        // Keep the filtered queue until the next schedule refresh.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 120_000);
      }
    };
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [day, membership]);

  return queue;
}

export function useArenaFeed(initial: LiveFeed, initialUpcoming: LiveArenaUpcomingItem[]) {
  const [feed, setFeed] = useState<LiveFeed>(initial);
  const [refreshing, setRefreshing] = useState(false);
  const [manualRefreshTick, setManualRefreshTick] = useState(0);
  const manualPending = useRef(false);
  const refresh = useCallback(async () => {
    manualPending.current = true;
    await fetchSharedLiveFeed({ force: true, fresh: true });
    if (manualPending.current) {
      manualPending.current = false;
      setManualRefreshTick(n => n + 1);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setRefreshing(isLiveFeedRefreshing());
    const cached = getCachedLiveFeed();
    const initialTs = parseLiveTimestamp(initial.fetchedAt);
    if (
      cached &&
      cached.reachable !== false &&
      (parseLiveTimestamp(cached.fetchedAt) >= initialTs ||
        (initial.matches.length === 0 && cached.matches.length > 0))
    ) {
      setFeed(cached);
    } else {
      const seeded = seedLiveFeed(initial);
      setFeed(seeded);
    }

    const unsubFeed = subscribeLiveFeed((next) => {
      // Publish both changes together so the feed timestamp cannot cancel a fresh detail request.
      if (manualPending.current) {
        manualPending.current = false;
        setManualRefreshTick(n => n + 1);
      }
      setFeed((prev) => {
        if (next.reachable === false && prev.matches.length > 0) {
          return { ...prev, reachable: false };
        }
        return next;
      });
    });
    const unsubRefreshing = subscribeLiveRefreshing(setRefreshing);
    void fetchSharedLiveFeed({ force: true }).then((data) => {
      if (!active || !data || data.reachable === false) return;
      if (
        parseLiveTimestamp(data.fetchedAt) >= initialTs ||
        (initial.matches.length === 0 && data.matches.length > 0)
      ) {
        setFeed(data);
      }
    });

    return () => {
      active = false;
      unsubFeed();
      unsubRefreshing();
    };
  }, [initial]);

  const upcoming = useUpcoming(initialUpcoming, feed.matches);
  return { feed, upcoming, refreshing, manualRefreshTick, refresh };
}
