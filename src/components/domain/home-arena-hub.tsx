"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LiveFeed, LiveMatch } from "@/lib/pba/live";
import { normalizeNationCode } from "@/lib/flag";
import { formatPlayerName, kstDay } from "@/lib/format";
import {
  fetchSharedLiveFeed,
  getCachedLiveFeed,
  isLiveFeedRefreshing,
  parseLiveTimestamp,
  subscribeLiveFeed,
  subscribeLiveRefreshing,
} from "@/lib/live-client";
import { HomeFeaturedLive } from "./home-featured-live";
import { HomeFixturesCard } from "./home-fixtures-card";
import type { HomeDaySlice, HomeFixtureRow, HomeLeadStory, HomeLiveCard } from "./home-types";
import { anchorDays, reconcileFixtures } from "./home-fixture-model";

function liveMatchToCard(m: LiveMatch, idx: number, prev?: HomeLiveCard): HomeLiveCard {
  const isTeam = Boolean(m.competition);
  const prevRound =
    prev?.roundLabel && !/^Set \d+$|^In Play$/i.test(prev.roundLabel)
      ? prev.roundLabel
      : null;
  return {
    key: m.key,
    pstCode: m.pstCode,
    watchUrl: m.watchUrl,
    circuit: isTeam
      ? "TEAM"
      : m.circuit === "LPBA1"
        ? "LPBA"
        : m.circuit === "PBA1"
          ? "PBA"
          : prev?.circuit ?? (m.latestSet.target === 11 ? "LPBA" : "PBA"),
    tableLabel: isTeam ? m.venue || "Team Arena" : prev?.tableLabel || `Table ${idx + 1}`,
    roundLabel: isTeam
      ? "Team League"
      : prevRound || (m.latestSet.setNo > 0 ? `Set ${m.latestSet.setNo}` : "In Play"),
    latestSetNo: m.latestSet.setNo,
    raceTarget: m.latestSet.target,
    completedSets: m.completedSets,
    isTeam,
    activeSide: m.activeSide ?? null,
    sides: m.sides.map((s, si) => {
      const normName = s.name.trim().toLowerCase();
      const prevSide = prev
        ? (s.memCode ? prev.sides.find((p) => p.memCode === s.memCode) : undefined) ??
          prev.sides.find((p) => p.name.trim().toLowerCase() === normName) ??
          prev.sides[si]
        : undefined;
      return {
        name: formatPlayerName(s.name),
        memCode: s.memCode ?? prevSide?.memCode ?? null,
        nation: normalizeNationCode(s.nation) ?? normalizeNationCode(prevSide?.nation),
        photo: isTeam ? null : s.photo ?? prevSide?.photo ?? null,
        ...(isTeam ? { logo: s.logo ?? prevSide?.logo ?? null } : {}),
        setsWon: m.fixtureScore ? m.fixtureScore[si] ?? s.setsWon : s.setsWon,
        points: s.points,
        innings: s.innings,
        average: s.average ?? prevSide?.average ?? null,
        highRun: s.highRun ?? prevSide?.highRun ?? null,
        ...(s.ball ? { ball: s.ball } : {}),
        ...(s.currentRun != null && s.currentRun > 0 ? { currentRun: s.currentRun } : {}),
      };
    }),
  };
}

export function HomeArenaHub({
  initialLive,
  initialFeedReachable = true,
  initialFetchedAt = "",
  days: cachedDays,
  teamFallback,
  leadStories,
  leftRailSlot,
  rightRailSlot,
}: {
  initialLive: HomeLiveCard[];
  initialFeedReachable?: boolean;
  initialFetchedAt?: string;
  days: HomeDaySlice[];
  teamFallback: HomeFixtureRow[];
  leadStories: HomeLeadStory[];
  leftRailSlot: React.ReactNode;
  rightRailSlot: React.ReactNode;
}) {
  const router = useRouter();
  const [liveCards, setLiveCards] = useState<HomeLiveCard[]>(initialLive);
  const [feedReachable, setFeedReachable] = useState<boolean>(initialFeedReachable);
  const [focusedKey, setFocusedKey] = useState<string>(initialLive[0]?.key ?? "");
  const [refreshing, setRefreshing] = useState(false);
  const liveKeysSigRef = useRef<string>(initialLive.map((c) => c.key).sort().join("|"));
  const lastRouterRefreshRef = useRef(0);
  const cachedToday = cachedDays.find((d) => d.key === "today")?.iso ?? "";
  const [today, setToday] = useState(cachedToday);
  const days = useMemo(() => anchorDays(cachedDays, today), [cachedDays, today]);

  // The page is cached, so check the date in the browser and again on return to the tab.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "hidden") return;
      const now = kstDay();
      setToday(now);
      if (now !== cachedToday && Date.now() - lastRouterRefreshRef.current > 15_000) {
        lastRouterRefreshRef.current = Date.now();
        router.refresh();
      }
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [cachedToday, router]);

  const applyFeed = useCallback(
    (data: LiveFeed) => {
      if (data.reachable === false || !Array.isArray(data.matches)) {
        setFeedReachable(false);
        return;
      }
      setFeedReachable(true);
      setLiveCards((prev) => {
        const prevByKey = new Map(prev.map((c) => [c.key, c]));
        return data.matches.map((m, i) => liveMatchToCard(m, i, prevByKey.get(m.key)));
      });
      const nextSig = data.matches
        .map((m) => m.key)
        .sort()
        .join("|");
      if (nextSig !== liveKeysSigRef.current) {
        liveKeysSigRef.current = nextSig;
        const now = Date.now();
        if (now - lastRouterRefreshRef.current > 15_000) {
          lastRouterRefreshRef.current = now;
          router.refresh();
        }
      }
    },
    [router],
  );

  const refreshLive = useCallback((fresh = false) => {
    void fetchSharedLiveFeed({ force: true, fresh });
  }, []);

  useEffect(() => {
    let active = true;
    setRefreshing(isLiveFeedRefreshing());
    const cached = getCachedLiveFeed();
    const initialTs = parseLiveTimestamp(initialFetchedAt);
    const cachedMatchesLive = Boolean(cached && cached.matches.length > 0);
    if (
      cached &&
      cached.reachable !== false &&
      (parseLiveTimestamp(cached.fetchedAt) >= initialTs ||
        (initialLive.length === 0 && cachedMatchesLive))
    ) {
      applyFeed(cached);
    }

    const unsubFeed = subscribeLiveFeed(applyFeed);
    const unsubRefreshing = subscribeLiveRefreshing(setRefreshing);
    void fetchSharedLiveFeed({ force: true }).then((data) => {
      if (!active || !data || data.reachable === false) return;
      const incomingTs = parseLiveTimestamp(data.fetchedAt);
      if (incomingTs >= initialTs || (initialLive.length === 0 && data.matches.length > 0)) {
        applyFeed(data);
      }
    });

    return () => {
      active = false;
      unsubFeed();
      unsubRefreshing();
    };
  }, [applyFeed, initialFetchedAt, initialLive.length]);

  const featured = useMemo(
    () => liveCards.find((c) => c.key === focusedKey) ?? liveCards[0] ?? null,
    [liveCards, focusedKey],
  );

  const { reconciledDays, heroKeys } = useMemo(() => {
    const today = days.find(day => day.key === "today");
    const { rows, heroKeys } = reconcileFixtures(today?.rows ?? [], liveCards, feedReachable);
    return {
      reconciledDays: days.map(day => day === today ? { ...day, rows } : day),
      heroKeys,
    };
  }, [days, liveCards, feedReachable]);

  const todaySlice = useMemo(
    () => reconciledDays.find((d) => d.key === "today") ?? reconciledDays[0],
    [reconciledDays],
  );
  const tomorrowSlice = useMemo(
    () => reconciledDays.find((d) => d.key === "tomorrow"),
    [reconciledDays],
  );
  const { upcomingMatches, upcomingDayLabel, upcomingIso } = useMemo(() => {
    const todayNext = (todaySlice?.rows ?? []).filter((r) => r.state === "next");
    if (todayNext.length > 0) {
      return {
        upcomingMatches: todayNext,
        upcomingDayLabel: "today" as const,
        upcomingIso: todaySlice?.iso ?? "",
      };
    }
    const tomorrowNext = (tomorrowSlice?.rows ?? []).filter((r) => r.state === "next");
    if (tomorrowNext.length > 0) {
      return {
        upcomingMatches: tomorrowNext,
        upcomingDayLabel: "tomorrow" as const,
        upcomingIso: tomorrowSlice?.iso ?? "",
      };
    }
    return {
      upcomingMatches: [],
      upcomingDayLabel: "today" as const,
      upcomingIso: todaySlice?.iso ?? "",
    };
  }, [todaySlice, tomorrowSlice]);

  // On phones, results come before the news banner unless a live table or nothing at all is on.
  const matchesFirst = !featured && reconciledDays.some((day) => day.rows.length > 0);

  return (
    <div className="wrap py-5 pb-12">
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[268px_minmax(0,1fr)_332px]">
        <aside
          className="order-3 flex min-w-0 flex-col gap-7 lg:order-1"
          aria-label="Tournaments and league overview"
        >
          {leftRailSlot}
        </aside>

        <div className="order-1 flex min-w-0 flex-col gap-6 lg:order-2">
          <div className={`min-w-0 ${matchesFirst ? "max-lg:order-2" : ""}`}>
            <HomeFeaturedLive
              liveCards={liveCards}
              featured={featured}
              feedReachable={feedReachable}
              refreshing={refreshing}
              onRefresh={() => refreshLive(true)}
              onSelectKey={setFocusedKey}
              upcomingToday={upcomingMatches}
              upcomingDayLabel={upcomingDayLabel}
              upcomingIso={upcomingIso}
              leadStories={leadStories}
            />
          </div>
          <HomeFixturesCard
            days={reconciledDays}
            teamFallback={teamFallback}
            heroLiveKeys={heroKeys}
            onRequestLiveRefresh={() => refreshLive(true)}
          />
        </div>

        <aside
          className="order-2 flex min-w-0 flex-col gap-7 lg:order-3"
          aria-label="Rankings and news"
        >
          {rightRailSlot}
        </aside>
      </div>
    </div>
  );
}
