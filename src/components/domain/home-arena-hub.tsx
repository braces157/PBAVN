"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LiveFeed, LiveMatch } from "@/lib/pba/live";
import { normalizeNationCode } from "@/lib/flag";
import { formatPlayerName } from "@/lib/format";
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

const STATE_ORDER = { live: 0, next: 1, final: 2 } as const;

function pairKey(a: string, b: string): string {
  return [a.trim().toLowerCase(), b.trim().toLowerCase()].sort().join("::");
}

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
        ...(s.currentRun != null && s.currentRun > 0 ? { currentRun: s.currentRun } : {}),
      };
    }),
  };
}

function liveCardToFixtureRow(card: HomeLiveCard): HomeFixtureRow {
  const s0 = card.sides[0];
  const s1 = card.sides[1];
  return {
    key: `live-polled-${card.key}`,
    state: "live",
    circuit: card.circuit,
    circuitLabel: card.circuit,
    eventTitle: card.tableLabel,
    round: card.roundLabel,
    clock: "LIVE",
    matchNo: "",
    href: card.pstCode ? `/matches/${encodeURIComponent(card.pstCode)}?live=1` : "/live",
    pstCode: card.pstCode,
    home: formatPlayerName(s0?.name ?? "Player 1"),
    away: formatPlayerName(s1?.name ?? "Player 2"),
    homeMemCode: s0?.memCode ?? null,
    awayMemCode: s1?.memCode ?? null,
    homeNation: normalizeNationCode(s0?.nation),
    awayNation: normalizeNationCode(s1?.nation),
    homeScore: s0?.setsWon ?? s0?.points ?? null,
    awayScore: s1?.setsWon ?? s1?.points ?? null,
    homeLivePoints: s0?.points ?? null,
    awayLivePoints: s1?.points ?? null,
    liveSetNo: card.latestSetNo > 0 ? card.latestSetNo : null,
    homeWon: false,
    awayWon: false,
    homeAvg: s0?.average ?? null,
    homeHr: s0?.highRun ?? null,
  };
}

export function HomeArenaHub({
  initialLive,
  initialFeedReachable = true,
  initialFetchedAt = "",
  days,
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

  const reconciledDays = useMemo(() => {
    const byPst = new Map<string, HomeLiveCard>();
    const byPair = new Map<string, HomeLiveCard>();
    for (const card of liveCards) {
      if (card.pstCode) byPst.set(card.pstCode, card);
      if (card.sides[0]?.name && card.sides[1]?.name) {
        byPair.set(pairKey(card.sides[0].name, card.sides[1].name), card);
      }
    }

    return days.map((slice) => {
      if (slice.key !== "today") return slice;
      const matchedKeys = new Set<string>();
      const updated = slice.rows.map((row) => {
        const card =
          (row.pstCode ? byPst.get(row.pstCode) : undefined) ?? byPair.get(pairKey(row.home, row.away));
        if (card) {
          matchedKeys.add(card.key);
          const swapped =
            Boolean(
              (card.sides[0]?.memCode &&
                row.awayMemCode &&
                card.sides[0].memCode === row.awayMemCode) ||
                (card.sides[1]?.memCode &&
                  row.homeMemCode &&
                  card.sides[1].memCode === row.homeMemCode) ||
                (card.sides[0]?.name.trim().toLowerCase() === row.away.trim().toLowerCase() &&
                  card.sides[1]?.name.trim().toLowerCase() === row.home.trim().toLowerCase()),
            );
          const hSide = swapped ? card.sides[1] : card.sides[0];
          const aSide = swapped ? card.sides[0] : card.sides[1];
          return {
            ...row,
            state: "live" as const,
            homeScore: hSide?.setsWon ?? row.homeScore,
            awayScore: aSide?.setsWon ?? row.awayScore,
            homeLivePoints: hSide?.points ?? null,
            awayLivePoints: aSide?.points ?? null,
            liveSetNo: card.latestSetNo > 0 ? card.latestSetNo : null,
            href: card.pstCode ? `/matches/${encodeURIComponent(card.pstCode)}?live=1` : row.href,
          };
        }
        if (row.state === "live" && feedReachable) {
          const hasScores = row.homeScore !== null || row.awayScore !== null;
          return {
            ...row,
            state: hasScores ? ("final" as const) : ("next" as const),
            href: row.href.replace(/\?live=1$/, ""),
          };
        }
        return row;
      });

      const extraLive = liveCards
        .filter((card) => !matchedKeys.has(card.key))
        .map(liveCardToFixtureRow);

      const combined = [...extraLive, ...updated].sort(
        (a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state],
      );

      return { ...slice, rows: combined };
    });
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
      upcomingMatches: [] as HomeFixtureRow[],
      upcomingDayLabel: "today" as const,
      upcomingIso: todaySlice?.iso ?? "",
    };
  }, [todaySlice, tomorrowSlice]);

  const heroLivePairs = useMemo(() => {
    const keys = new Set<string>();
    for (const card of liveCards) {
      if (card.pstCode) keys.add(`pst:${card.pstCode}`);
      if (card.sides[0]?.name && card.sides[1]?.name) {
        keys.add(`pair:${pairKey(card.sides[0].name, card.sides[1].name)}`);
      }
    }
    return keys;
  }, [liveCards]);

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
          <HomeFixturesCard
            days={reconciledDays}
            teamFallback={teamFallback}
            heroLiveKeys={heroLivePairs}
            heroLiveCount={liveCards.length}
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
