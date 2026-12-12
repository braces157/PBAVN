"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Calendar,
  Clock,
  ExternalLink,
  FileBarChart2,
  List,
  Loader2,
  MapPin,
  PlayCircle,
  Radio,
  Search,
  Tv,
  Users,
  X,
} from "lucide-react";
import type {
  UmbLiveFeed,
  UmbLiveTable,
  UmbMatch,
  UmbMatchPlayer,
  UmbTournament,
} from "@/lib/umb/types";
import { Card } from "@/components/ui/card";
import { Chip, EmptyState, LiveChip, cn } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbEventLogo, UmbPlayerAvatar } from "./umb-media";
import { UmbKickoffTime, UmbTzSwitcher, useUmbTzMode } from "./umb-time";
import {
  compareUmbMatchesChrono,
  compareUmbMatchesSchedule,
  describeUmbStage,
  federationLabel,
  formatAvg,
  formatInstantInTimeZone,
  formatUmbCountdown,
  formatUmbDateRange,
  formatUmbPlayerName,
  formatZonedDayHeader,
  isLiveTableActive,
  isMatchFinished,
  isMatchLive,
  isPlayerTbd,
  isTournamentLive,
  matchSearchHaystack,
  matchesSearchTokens,
  parseUmbKickoffDate,
  shiftCalendarDay,
  shortZoneBadge,
  soopStreamUrl,
  soopVodUrl,
  umbFlagCode,
  umbPlayerLookupKey,
  type UmbTzMode,
} from "./umb-format";

export type ScheduleViewMode = "chronological" | "players";

const PINNED_COUNTRIES = ["VN", "KR"] as const;
const MAX_QUICK_SECONDARY = 10;
const GAME_NO_RE = /^\d{1,6}$/;
const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseScheduleParams(sp: URLSearchParams, defaultGameNo: number | null) {
  const rawCountry = sp.get("country");
  const normCountry = rawCountry ? umbFlagCode(rawCountry) : "";
  const country = normCountry && /^[A-Z]{2}$/.test(normCountry) ? normCountry : "ALL";
  const viewMode: ScheduleViewMode = sp.get("view") === "players" ? "players" : "chronological";
  const rawDay = sp.get("day");
  const selectedDay =
    rawDay === "all"
      ? "all"
      : rawDay && ISO_DAY_RE.test(rawDay)
        ? rawDay
        : "auto";
  const rawGameNo = sp.get("gameNo");
  const gameNo =
    rawGameNo && GAME_NO_RE.test(rawGameNo) ? Number(rawGameNo) : defaultGameNo;
  return { country, viewMode, selectedDay, gameNo };
}

interface PlayerScheduleGroup {
  key: string;
  player: UmbMatchPlayer;
  iso2: string;
  pbaCode: string | null;
  hasLive: boolean;
  nextKickoffMs: number;
  matches: Array<{
    match: UmbMatch;
    self: UmbMatchPlayer;
    opponent: UmbMatchPlayer | null;
    zonedDay: string;
  }>;
}

export function UmbScheduleView({
  defaultTournament,
  tournaments,
  defaultMatches,
  pbaCodeByPlayerKey,
}: {
  defaultTournament: UmbTournament | null;
  tournaments: UmbTournament[];
  defaultMatches: UmbMatch[];
  pbaCodeByPlayerKey: Record<string, string>;
}) {
  const searchParams = useSearchParams();
  const defaultGameNo = defaultTournament?.gameNo ?? null;
  const parsedInitial = parseScheduleParams(searchParams, defaultGameNo);

  const [selectedGameNo, setSelectedGameNo] = useState<number | null>(parsedInitial.gameNo);
  const [selectedTournament, setSelectedTournament] = useState<UmbTournament | null>(
    () =>
      (parsedInitial.gameNo !== null
        ? tournaments.find((t) => t.gameNo === parsedInitial.gameNo)
        : null) ?? defaultTournament,
  );
  const [matches, setMatches] = useState<UmbMatch[]>(defaultMatches);
  const [loadingTournament, setLoadingTournament] = useState<boolean>(
    parsedInitial.gameNo !== null && parsedInitial.gameNo !== defaultGameNo,
  );
  const [liveTables, setLiveTables] = useState<UmbLiveTable[]>([]);

  const venueTimeZone = selectedTournament?.venueTimeZone ?? null;
  const { mode, setMode, hydrated, targetTimeZone } = useUmbTzMode(venueTimeZone);

  const [country, setCountry] = useState<string>(parsedInitial.country);
  const [viewMode, setViewMode] = useState<ScheduleViewMode>(parsedInitial.viewMode);
  const [selectedDay, setSelectedDay] = useState<string>(parsedInitial.selectedDay);
  const [query, setQuery] = useState<string>("");
  const [nowMs, setNowMs] = useState<number | null>(null);

  const searchKey = searchParams.toString();
  const prevSearchKeyRef = useRef(searchKey);
  useEffect(() => {
    if (prevSearchKeyRef.current === searchKey) return;
    prevSearchKeyRef.current = searchKey;
    const next = parseScheduleParams(searchParams, defaultGameNo);
    setCountry(next.country);
    setViewMode(next.viewMode);
    setSelectedDay(next.selectedDay);
    setSelectedGameNo(next.gameNo);
  }, [searchKey, searchParams, defaultGameNo]);

  // Fetch non-default tournament schedules client-side so /umb/schedule stays static ISR.
  useEffect(() => {
    if (selectedGameNo === null || selectedGameNo === defaultGameNo) {
      setSelectedTournament(defaultTournament);
      setMatches(defaultMatches);
      setLoadingTournament(false);
      return;
    }

    const fromCatalog = tournaments.find((t) => t.gameNo === selectedGameNo) ?? null;
    if (fromCatalog) setSelectedTournament(fromCatalog);

    const controller = new AbortController();
    setLoadingTournament(true);
    fetch(`/api/umb/games?gameNo=${encodeURIComponent(String(selectedGameNo))}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tournament?: UmbTournament | null; matches?: UmbMatch[] } | null) => {
        if (controller.signal.aborted || !data) return;
        if (data.tournament) setSelectedTournament(data.tournament);
        if (Array.isArray(data.matches)) setMatches(data.matches);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoadingTournament(false);
      });

    return () => controller.abort();
  }, [selectedGameNo, defaultGameNo, defaultTournament, defaultMatches, tournaments]);

  // Non-blocking Cuesco live table overlay + fresh schedule sync when viewing an active live tournament.
  const viewingLiveTournament = Boolean(selectedTournament && isTournamentLive(selectedTournament));
  const activeTournamentGameNo = selectedTournament?.gameNo ?? null;
  useEffect(() => {
    if (!viewingLiveTournament) {
      setLiveTables([]);
      return;
    }
    let cancelled = false;
    const pullLive = async (fresh = false) => {
      try {
        const res = await fetch(
          fresh ? "/api/umb/live?mode=poll&fresh=1" : "/api/umb/live?mode=poll",
          { cache: "no-store" },
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as Partial<UmbLiveFeed>;
        if (!cancelled && Array.isArray(data.tables)) {
          setLiveTables(data.tables);
        }
      } catch {
        // Non-fatal: schedule remains fully usable without live table badges.
      }
    };
    const pullScheduleMatches = async () => {
      if (!activeTournamentGameNo) return;
      try {
        const res = await fetch(
          `/api/umb/games?gameNo=${encodeURIComponent(String(activeTournamentGameNo))}&fresh=1`,
          { cache: "no-store" },
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { matches?: UmbMatch[] };
        if (!cancelled && Array.isArray(data.matches) && data.matches.length > 0) {
          setMatches(data.matches);
        }
      } catch {
        // Non-fatal
      }
    };
    void pullLive(false);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void pullLive(true);
        void pullScheduleMatches();
      }
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        void pullLive(true);
        void pullScheduleMatches();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void pullLive(false);
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [viewingLiveTournament, activeTournamentGameNo]);

  useEffect(() => {
    setNowMs(Date.now());
    const tick = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(tick);
  }, []);

  // Keep browser URL cleanly synced when tournament, country, view, or explicit day changes.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (selectedGameNo !== null && selectedGameNo !== defaultGameNo) {
      params.set("gameNo", String(selectedGameNo));
    }
    if (country && country !== "ALL") params.set("country", country);
    if (viewMode !== "chronological") params.set("view", viewMode);
    if (selectedDay && selectedDay !== "auto" && selectedDay !== "all") {
      params.set("day", selectedDay);
    }
    const qs = params.toString();
    const targetUrl = qs ? `/umb/schedule?${qs}` : "/umb/schedule";
    if (window.location.pathname + window.location.search !== targetUrl) {
      prevSearchKeyRef.current = qs;
      window.history.replaceState(null, "", targetUrl);
    }
  }, [selectedGameNo, defaultGameNo, country, viewMode, selectedDay]);

  // Index active (truly playing/paused) live tables by SOOP matchNo for real-time overlay.
  const activeTableByMatchNo = useMemo(() => {
    const map = new Map<number, UmbLiveTable>();
    for (const t of liveTables) {
      if (!isLiveTableActive(t) || !t.matchNo) continue;
      map.set(t.matchNo, t);
    }
    return map;
  }, [liveTables]);

  // Compute reference Today/Tomorrow/Yesterday ISO days in the active timezone.
  const zonedToday = useMemo(() => {
    const ref = nowMs ? new Date(nowMs) : new Date();
    const today = formatInstantInTimeZone(ref, targetTimeZone).isoDay;
    return {
      today,
      tomorrow: shiftCalendarDay(today, 1),
      yesterday: shiftCalendarDay(today, -1),
    };
  }, [nowMs, targetTimeZone]);

  // Precompute each match's calendar day in the active timezone.
  const matchDayByNo = useMemo(() => {
    const map = new Map<number, string>();
    for (const m of matches) {
      const dt = parseUmbKickoffDate(m.kickoffIso, m.datetime);
      if (dt) {
        map.set(m.matchNo, formatInstantInTimeZone(dt, targetTimeZone).isoDay);
      } else {
        map.set(m.matchNo, "tba");
      }
    }
    return map;
  }, [matches, targetTimeZone]);

  // Count matches per ISO-2 country across the tournament (each match counted once per country).
  const countryStats = useMemo(() => {
    const matchCounts = new Map<string, number>();
    const playerSets = new Map<string, Set<string>>();
    for (const m of matches) {
      const seenInMatch = new Set<string>();
      for (const p of m.players) {
        if (isPlayerTbd(p)) continue;
        const iso2 = umbFlagCode(p.nationality);
        if (!iso2) continue;
        if (!seenInMatch.has(iso2)) {
          seenInMatch.add(iso2);
          matchCounts.set(iso2, (matchCounts.get(iso2) ?? 0) + 1);
        }
        let set = playerSets.get(iso2);
        if (!set) {
          set = new Set<string>();
          playerSets.set(iso2, set);
        }
        set.add(umbPlayerLookupKey(p));
      }
    }
    const sorted = [...matchCounts.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    });
    return { matchCounts, playerSets, sorted };
  }, [matches]);

  const secondaryCountries = useMemo(
    () =>
      countryStats.sorted
        .filter(([code]) => !PINNED_COUNTRIES.includes(code as (typeof PINNED_COUNTRIES)[number]))
        .slice(0, MAX_QUICK_SECONDARY),
    [countryStats.sorted],
  );

  // Filter by country + search first (before day filter, so the Day Strip shows exact counts for the active country!).
  const countryAndSearchMatches = useMemo(() => {
    const q = query.trim();
    return matches.filter((m) => {
      if (country !== "ALL") {
        const hasCountry = m.players.some(
          (p) => !isPlayerTbd(p) && umbFlagCode(p.nationality) === country,
        );
        if (!hasCountry) return false;
      }
      if (q && !matchesSearchTokens(matchSearchHaystack(m), q)) return false;
      return true;
    });
  }, [matches, country, query]);

  // Build ordered Day Strip buckets in the selected timezone.
  const dayOptions = useMemo(() => {
    const allDays = new Set<string>();
    for (const m of matches) {
      const day = matchDayByNo.get(m.matchNo);
      if (day && day !== "tba") allDays.add(day);
    }
    const filteredCounts = new Map<string, number>();
    for (const m of countryAndSearchMatches) {
      const day = matchDayByNo.get(m.matchNo) ?? "tba";
      filteredCounts.set(day, (filteredCounts.get(day) ?? 0) + 1);
    }

    return [...allDays]
      .sort()
      .map((isoDay) => ({
        isoDay,
        count: filteredCounts.get(isoDay) ?? 0,
        header: formatZonedDayHeader(
          isoDay,
          zonedToday.today,
          zonedToday.tomorrow,
          zonedToday.yesterday,
        ),
      }));
  }, [matches, countryAndSearchMatches, matchDayByNo, zonedToday]);

  // Deterministic smart default day: show active/upcoming day on large unfiltered draws
  // (keeps initial SSR HTML fast & focused) and show all days when a country or search is active.
  const smartDefaultDay = useMemo(() => {
    if (country !== "ALL" || query.trim() || matches.length <= 40 || dayOptions.length <= 1) {
      return "all";
    }
    const activeDaySet = new Set<string>();
    for (const m of matches) {
      if (!isMatchFinished(m)) {
        const d = matchDayByNo.get(m.matchNo);
        if (d && d !== "tba") activeDaySet.add(d);
      }
    }
    const firstActive = dayOptions.find((d) => activeDaySet.has(d.isoDay));
    if (firstActive) return firstActive.isoDay;
    return dayOptions[dayOptions.length - 1]?.isoDay ?? "all";
  }, [country, query, matches, dayOptions, matchDayByNo]);

  const effectiveDay =
    selectedDay === "auto"
      ? smartDefaultDay
      : selectedDay === "all" || dayOptions.some((d) => d.isoDay === selectedDay)
        ? selectedDay
        : smartDefaultDay;

  // Final filtered matches after day filter.
  const visibleMatches = useMemo(() => {
    const list =
      effectiveDay === "all"
        ? countryAndSearchMatches
        : countryAndSearchMatches.filter((m) => matchDayByNo.get(m.matchNo) === effectiveDay);
    return [...list].sort(compareUmbMatchesSchedule);
  }, [countryAndSearchMatches, effectiveDay, matchDayByNo]);

  // Group chronologically by selected-timezone calendar day.
  const chronologicalDays = useMemo(() => {
    const byDay = new Map<string, UmbMatch[]>();
    for (const m of visibleMatches) {
      const day = matchDayByNo.get(m.matchNo) ?? "tba";
      const list = byDay.get(day) ?? [];
      list.push(m);
      byDay.set(day, list);
    }
    return [...byDay.entries()]
      .sort((a, b) => {
        if (a[0] === "tba") return 1;
        if (b[0] === "tba") return -1;
        return a[0].localeCompare(b[0]);
      })
      .map(([isoDay, list]) => ({
        isoDay,
        header:
          isoDay === "tba"
            ? { title: "Time TBA", shortLabel: "TBA", dateStr: "TBA" }
            : formatZonedDayHeader(
                isoDay,
                zonedToday.today,
                zonedToday.tomorrow,
                zonedToday.yesterday,
              ),
        matches: [...list].sort(compareUmbMatchesSchedule),
      }));
  }, [visibleMatches, matchDayByNo, zonedToday]);

  // Build "By Player" grouping for the selected country (or all matched non-TBD players).
  const playerGroups = useMemo<PlayerScheduleGroup[]>(() => {
    const map = new Map<string, PlayerScheduleGroup>();
    const q = query.trim().toLowerCase();

    for (const m of visibleMatches) {
      const zonedDay = matchDayByNo.get(m.matchNo) ?? "tba";
      const kickoffDate = parseUmbKickoffDate(m.kickoffIso, m.datetime);
      const kickoffMs = kickoffDate ? kickoffDate.getTime() : Number.MAX_SAFE_INTEGER;
      const isLiveNow = isMatchLive(m) || activeTableByMatchNo.has(m.matchNo);
      const isFinished = isMatchFinished(m);

      for (let i = 0; i < m.players.length; i += 1) {
        const self = m.players[i];
        if (isPlayerTbd(self)) continue;
        const iso2 = umbFlagCode(self.nationality);

        // In By Player mode, when a country is chosen, only create player cards for that country's players.
        if (country !== "ALL" && iso2 !== country) continue;

        // If user searched a player name while country === "ALL", prioritize matching player cards.
        if (country === "ALL" && q) {
          const selfHay = `${self.nameEn} ${self.nameKo} ${self.nick} ${self.nationality} ${iso2} ${federationLabel(iso2)}`;
          if (!matchesSearchTokens(selfHay, q)) continue;
        }

        const key = umbPlayerLookupKey(self);
        const opponent = m.players[i === 0 ? 1 : 0] ?? null;
        let group = map.get(key);
        if (!group) {
          group = {
            key,
            player: self,
            iso2,
            pbaCode: pbaCodeByPlayerKey[key] ?? null,
            hasLive: false,
            nextKickoffMs: Number.MAX_SAFE_INTEGER,
            matches: [],
          };
          map.set(key, group);
        }
        if (isLiveNow) group.hasLive = true;
        if (!isFinished && kickoffMs < group.nextKickoffMs) {
          group.nextKickoffMs = kickoffMs;
        }
        group.matches.push({ match: m, self, opponent, zonedDay });
      }
    }

    for (const g of map.values()) {
      g.matches.sort((a, b) => compareUmbMatchesChrono(a.match, b.match));
    }

    return [...map.values()].sort((a, b) => {
      if (a.hasLive !== b.hasLive) return a.hasLive ? -1 : 1;
      if (a.nextKickoffMs !== b.nextKickoffMs) return a.nextKickoffMs - b.nextKickoffMs;
      return formatUmbPlayerName(a.player).localeCompare(formatUmbPlayerName(b.player));
    });
  }, [visibleMatches, matchDayByNo, activeTableByMatchNo, country, query, pbaCodeByPlayerKey]);

  // Summary metrics for the active selection.
  const activeSummary = useMemo(() => {
    let live = 0;
    let upcoming = 0;
    let finished = 0;
    let nextKickoff: Date | null = null;
    const players = new Set<string>();

    for (const m of countryAndSearchMatches) {
      const mLive = isMatchLive(m) || activeTableByMatchNo.has(m.matchNo);
      const mFin = isMatchFinished(m);
      if (mLive) live += 1;
      else if (mFin) finished += 1;
      else {
        upcoming += 1;
        const dt = parseUmbKickoffDate(m.kickoffIso, m.datetime);
        if (dt && (!nextKickoff || dt.getTime() < nextKickoff.getTime())) {
          nextKickoff = dt;
        }
      }
      for (const p of m.players) {
        if (isPlayerTbd(p)) continue;
        if (country !== "ALL" && umbFlagCode(p.nationality) !== country) continue;
        players.add(umbPlayerLookupKey(p));
      }
    }

    return {
      live,
      upcoming,
      finished,
      total: countryAndSearchMatches.length,
      playerCount: players.size,
      nextKickoff,
    };
  }, [countryAndSearchMatches, activeTableByMatchNo, country]);

  const activeTzBadge = shortZoneBadge(mode, hydrated, venueTimeZone);
  const venueTzBadge =
    venueTimeZone && venueTimeZone !== "Asia/Seoul"
      ? shortZoneBadge("venue", true, venueTimeZone)
      : null;

  const handleTournamentChange = (nextGameNo: string) => {
    if (!GAME_NO_RE.test(nextGameNo)) return;
    setSelectedGameNo(Number(nextGameNo));
    setSelectedDay("auto");
  };

  const resetFilters = () => {
    setCountry("ALL");
    setSelectedDay("all");
    setQuery("");
  };

  const hasActiveFilter = country !== "ALL" || effectiveDay !== "all" || Boolean(query.trim());

  return (
    <div className="space-y-5">
      {/* Control Card: Tournament selector + View Mode + TZ Switcher + Country Strip + Day Strip */}
      <Card className="overflow-hidden">
        {/* Row 1: Tournament Picker + View Switcher + Timezone Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            {selectedTournament && (
              <UmbEventLogo
                logoUrl={selectedTournament.logoUrl}
                title={selectedTournament.titleEn}
                size="sm"
              />
            )}
            <div className="min-w-0">
              {tournaments.length > 1 ? (
                <label className="block">
                  <span className="sr-only">Select UMB tournament</span>
                  <select
                    value={selectedTournament ? String(selectedTournament.gameNo) : ""}
                    onChange={(e) => handleTournamentChange(e.target.value)}
                    className="h-8 max-w-[290px] rounded-md border border-input bg-card px-2.5 text-xs font-semibold text-foreground focus:border-ring focus:outline-none sm:max-w-[360px]"
                  >
                    {tournaments.slice(0, 20).map((t) => (
                      <option key={t.gameNo} value={String(t.gameNo)}>
                        {isTournamentLive(t) ? "● LIVE · " : ""}
                        {t.titleEn}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="truncate text-sm font-semibold text-foreground">
                  {selectedTournament?.titleEn ?? "UMB Schedule"}
                </p>
              )}
              {selectedTournament && (
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
                  {(selectedTournament.cityEn || selectedTournament.countryCode) && (
                    <span className="inline-flex items-center gap-1">
                      <UmbCountryFlag code={selectedTournament.countryCode} />
                      <MapPin className="size-3" aria-hidden="true" />
                      <span>
                        {selectedTournament.cityEn || selectedTournament.countryCode}
                      </span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Calendar className="size-3" aria-hidden="true" />
                    {formatUmbDateRange(selectedTournament.startDate, selectedTournament.endDate)}
                  </span>
                  <Link
                    href={`/umb/tournaments/${selectedTournament.gameNo}`}
                    prefetch={false}
                    className="font-medium text-[var(--pba)] hover:underline"
                  >
                    Bracket &amp; stages →
                  </Link>
                  {loadingTournament && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[var(--pba)]">
                      <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                      Loading…
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle: Chronological vs By Player */}
            <div
              role="group"
              aria-label="Schedule layout"
              className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-secondary/70 p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode("chronological")}
                aria-pressed={viewMode === "chronological"}
                className={cn(
                  "inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors sm:min-h-[26px]",
                  viewMode === "chronological"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <List className="size-3.5" aria-hidden="true" />
                <span>Chronological</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("players")}
                aria-pressed={viewMode === "players"}
                className={cn(
                  "inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors sm:min-h-[26px]",
                  viewMode === "players"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Users className="size-3.5" aria-hidden="true" />
                <span>By Player</span>
              </button>
            </div>

            <UmbTzSwitcher
              mode={mode}
              onChange={setMode}
              venueTimeZone={venueTimeZone}
              hydrated={hydrated}
            />
          </div>
        </div>

        {/* Row 2: Country Switcher Strip + Full Country Select + Smart Search */}
        <div className="space-y-3 border-b border-border bg-secondary/15 px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search player, opponent, or country (e.g. Vietnam, Tran)…"
                aria-label="Search UMB schedule"
                className="h-9 w-full rounded-md border border-input bg-card pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none sm:h-8"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear schedule search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <select
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
              }}
              aria-label="Filter by country"
              className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus:border-ring focus:outline-none sm:h-8"
            >
              <option value="ALL">All countries ({countryStats.sorted.length})</option>
              {countryStats.sorted.map(([code, count]) => (
                <option key={code} value={code}>
                  {code} — {federationLabel(code)} ({count} matches)
                </option>
              ))}
            </select>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>

          {/* Country Quick-Filter Chips: All + VN + KR pinned first */}
          <div
            className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
            role="group"
            aria-label="Country schedule filters"
          >
            <button
              type="button"
              onClick={() => {
                setCountry("ALL");
              }}
              aria-pressed={country === "ALL"}
              className={cn(
                "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[28px]",
                country === "ALL"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <span>All</span>
              <span className="font-mono text-[10.5px]">{matches.length}</span>
            </button>

            {PINNED_COUNTRIES.map((code) => {
              const count = countryStats.matchCounts.get(code) ?? 0;
              const active = country === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setCountry(active ? "ALL" : code);
                  }}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-semibold transition-colors sm:min-h-[28px]",
                    active
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-[var(--pba)]/35 bg-[var(--pba)]/8 text-foreground hover:bg-[var(--pba)]/15",
                  )}
                >
                  <UmbCountryFlag code={code} />
                  <span>{code}</span>
                  <span className="hidden text-[11px] font-medium sm:inline">
                    {federationLabel(code)}
                  </span>
                  <span className="font-mono text-[10.5px]">{count}</span>
                </button>
              );
            })}

            {secondaryCountries.length > 0 && (
              <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
            )}

            {secondaryCountries.map(([code, count]) => {
              const active = country === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setCountry(active ? "ALL" : code);
                  }}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-xs font-medium transition-colors sm:min-h-[28px]",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  <UmbCountryFlag code={code} />
                  <span className="font-mono text-[11px]">{code}</span>
                  <span className="font-mono text-[10px]">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3: Timezone-Aware Day Strip */}
        {dayOptions.length > 0 && (
          <div className="space-y-2 px-4 py-3 sm:px-5">
            <div
              className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
              role="tablist"
              aria-label="Filter by day"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveDay === "all"}
                onClick={() => setSelectedDay("all")}
                className={cn(
                  "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors sm:min-h-[30px]",
                  effectiveDay === "all"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <span>All days</span>
                <span className="font-mono text-[10.5px]">
                  {countryAndSearchMatches.length}
                </span>
              </button>

              {dayOptions.map((d) => {
                const active = effectiveDay === d.isoDay;
                const isToday = d.isoDay === zonedToday.today;
                return (
                  <button
                    key={d.isoDay}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedDay(d.isoDay)}
                    className={cn(
                      "inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:min-h-[30px]",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : d.count === 0
                          ? "border-border/70 bg-secondary/40 text-muted-foreground hover:text-foreground"
                          : "border-border bg-card text-foreground hover:bg-accent/50",
                    )}
                    suppressHydrationWarning
                  >
                    {isToday && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-1.5 rounded-full",
                          active ? "bg-red-400" : "bg-red-500",
                        )}
                      />
                    )}
                    <span>{d.header.shortLabel}</span>
                    <span className="font-mono text-[10.5px]">{d.count}</span>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-muted-foreground" suppressHydrationWarning>
              Day buckets &amp; kickoffs shown in{" "}
              <strong className="font-mono font-semibold text-foreground">{activeTzBadge}</strong>
              {venueTzBadge && selectedTournament?.cityEn
                ? ` · ${selectedTournament.cityEn} venue is ${venueTzBadge}`
                : ""}
              {" · "}Hover any time for Local / Venue / KST.
            </p>
          </div>
        )}
      </Card>

      {/* Country Spotlight Banner when a specific country is chosen */}
      {country !== "ALL" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--pba)]/30 bg-[var(--pba)]/6 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <UmbCountryFlag code={country} />
            <span className="text-sm font-semibold text-foreground">
              {federationLabel(country)} ({country}) Schedule
            </span>
            <span className="font-mono text-muted-foreground tabular-nums">
              {activeSummary.playerCount} {activeSummary.playerCount === 1 ? "player" : "players"} ·{" "}
              {activeSummary.total} {activeSummary.total === 1 ? "match" : "matches"}
              {activeSummary.live > 0 ? ` · ${activeSummary.live} live` : ""}
              {activeSummary.upcoming > 0 ? ` · ${activeSummary.upcoming} upcoming` : ""}
              {activeSummary.finished > 0 ? ` · ${activeSummary.finished} final` : ""}
            </span>
          </div>

          {activeSummary.nextKickoff && (
            <div className="flex items-center gap-1.5 font-mono text-xs text-foreground">
              <Clock className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
              <span className="text-muted-foreground">Next:</span>
              <UmbKickoffTime
                kickoffIso={activeSummary.nextKickoff.toISOString()}
                venueTimeZone={venueTimeZone}
                mode={mode}
                showDate
              />
            </div>
          )}
        </div>
      )}

      {/* Results Area */}
      {visibleMatches.length === 0 ? (
        (() => {
          const selectedDayLabel =
            effectiveDay !== "all"
              ? (dayOptions.find((d) => d.isoDay === effectiveDay)?.header.shortLabel ?? effectiveDay)
              : null;
          return (
            <EmptyState
              title={
                matches.length === 0
                  ? "No scheduled matches published yet"
                  : country !== "ALL" && selectedDayLabel
                    ? `No ${federationLabel(country)} matches on ${selectedDayLabel}`
                    : country !== "ALL"
                      ? `No ${federationLabel(country)} matches in this selection`
                      : selectedDayLabel
                        ? `No matches on ${selectedDayLabel}`
                        : "No matches match your filter"
              }
              description={
                matches.length === 0
                  ? "Upcoming match schedules appear here as soon as SOOP Billiards publishes the tournament draw."
                  : selectedDayLabel && countryAndSearchMatches.length > 0
                    ? `${country !== "ALL" ? federationLabel(country) : "This filter"} has ${countryAndSearchMatches.length} ${countryAndSearchMatches.length === 1 ? "match" : "matches"} on other days of this tournament. Switch to All days or pick another date above.`
                    : "Try switching to All days, choosing another country, or clearing the search."
              }
              action={
                hasActiveFilter ? (
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                    {effectiveDay !== "all" && (
                      <button
                        type="button"
                        onClick={() => setSelectedDay("all")}
                        className="inline-flex h-8 cursor-pointer items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                      >
                        Show all days
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : undefined
              }
            />
          );
        })()
      ) : viewMode === "players" ? (
        /* BY PLAYER VIEW */
        playerGroups.length === 0 ? (
          <EmptyState
            title="No players matched"
            description="Only confirmed (non-TBD) players appear in By Player mode. Switch to Chronological to inspect TBD qualifier slots."
            action={
              <button
                type="button"
                onClick={() => setViewMode("chronological")}
                className="mt-1 inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
              >
                Switch to Chronological
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {playerGroups.map((group) => (
              <PlayerScheduleCard
                key={group.key}
                group={group}
                mode={mode}
                venueTimeZone={venueTimeZone}
                activeTableByMatchNo={activeTableByMatchNo}
                nowMs={nowMs}
                selectedGameNo={selectedTournament?.gameNo ?? null}
              />
            ))}
          </div>
        )
      ) : (
        /* CHRONOLOGICAL VIEW */
        <div className="space-y-6">
          {chronologicalDays.map((dayGroup) => (
            <section key={dayGroup.isoDay} aria-label={dayGroup.header.title} className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
                <div className="flex items-center gap-2">
                  {dayGroup.isoDay === zonedToday.today && (
                    <span className="size-2 rounded-full bg-red-500" aria-hidden="true" />
                  )}
                  <h2
                    className="text-base font-semibold tracking-tight text-foreground"
                    suppressHydrationWarning
                  >
                    {dayGroup.header.title}
                  </h2>
                </div>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {dayGroup.matches.length}{" "}
                  {dayGroup.matches.length === 1 ? "match" : "matches"}
                </span>
              </div>

              <Card className="overflow-hidden">
                <ul className="divide-y divide-border/70">
                  {dayGroup.matches.map((match) => (
                    <ScheduleMatchRow
                      key={match.matchNo}
                      match={match}
                      highlightCountry={country}
                      mode={mode}
                      venueTimeZone={venueTimeZone}
                      referenceDay={dayGroup.isoDay !== "tba" ? dayGroup.isoDay : undefined}
                      liveTable={activeTableByMatchNo.get(match.matchNo) ?? null}
                      pbaCodeByPlayerKey={pbaCodeByPlayerKey}
                      nowMs={nowMs}
                    />
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function ScheduleMatchRow({
  match,
  highlightCountry,
  mode,
  venueTimeZone,
  referenceDay,
  liveTable,
  pbaCodeByPlayerKey,
  nowMs,
}: {
  match: UmbMatch;
  highlightCountry: string;
  mode: UmbTzMode;
  venueTimeZone: string | null;
  referenceDay?: string;
  liveTable: UmbLiveTable | null;
  pbaCodeByPlayerKey: Record<string, string>;
  nowMs: number | null;
}) {
  const p1 = match.players[0];
  const p2 = match.players[1];
  const isLive = isMatchLive(match) || Boolean(liveTable);
  const finished = isMatchFinished(match) && !liveTable;
  const stage = describeUmbStage(match.stageType, match.stageName);
  const vodHref = soopVodUrl(match.replayNo);
  const liveWatchHref = isLive
    ? soopStreamUrl(liveTable?.liveId || match.liveId, liveTable?.broadNo || match.broadNo)
    : null;
  const matchDetailHref =
    match.matchNo > 0 && (match.hasRecord || isLive || finished || !isPlayerTbd(p1) || !isPlayerTbd(p2))
      ? `/umb/matches/${match.matchNo}${match.gameNo > 0 ? `?game=${match.gameNo}` : ""}`
      : null;
  const kickoffDate = parseUmbKickoffDate(match.kickoffIso, match.datetime);
  const countdown =
    !isLive && !finished && kickoffDate && nowMs ? formatUmbCountdown(kickoffDate, nowMs) : null;
  const hasShootout = (p1?.extScore ?? 0) > 0 || (p2?.extScore ?? 0) > 0;
  const isDraw = finished && p1?.result === "DRAW" && p2?.result === "DRAW";

  return (
    <li
      className={cn(
        "px-4 py-3 transition-colors hover:bg-accent/40 sm:px-5",
        isLive && "bg-red-500/[0.03]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-1.5">
          {isLive ? (
            <LiveChip label={liveTable?.status === "paused" ? "Break" : match.tableNo > 0 ? `Live · T${match.tableNo}` : "Live"} />
          ) : isDraw ? (
            <Chip tone="neutral">Draw</Chip>
          ) : finished ? (
            <Chip tone="neutral">FT</Chip>
          ) : (
            <UmbKickoffTime
              kickoffIso={match.kickoffIso}
              datetime={match.datetime}
              venueTimeZone={venueTimeZone}
              mode={mode}
              referenceDay={referenceDay}
              className="font-semibold text-foreground"
            />
          )}

          {countdown && (
            <Chip tone="amber" className="font-mono text-[10.5px]">
              {countdown}
            </Chip>
          )}

          <Chip tone="carom">{stage.label}</Chip>
          {match.groupName && <span className="font-mono">Grp {match.groupName}</span>}
          {!isLive && match.tableNo > 0 && <span className="font-mono">· T{match.tableNo}</span>}
          {hasShootout && <Chip tone="amber">SO</Chip>}
          {(isLive || finished) && (
            <span className="hidden sm:inline">
              ·{" "}
              <UmbKickoffTime
                kickoffIso={match.kickoffIso}
                datetime={match.datetime}
                venueTimeZone={venueTimeZone}
                mode={mode}
                referenceDay={referenceDay}
              />
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {liveWatchHref && (
            <a
              href={liveWatchHref}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 rounded border border-red-500/35 bg-red-500/10 px-2 py-0.5 font-semibold text-red-700 hover:bg-red-500/20 hover:no-underline dark:text-red-400"
            >
              <Tv className="size-3" aria-hidden="true" />
              Watch live
              <ExternalLink className="size-2.5 opacity-75" aria-hidden="true" />
            </a>
          )}
          {isLive && (
            <Link
              href="/umb/live"
              prefetch={false}
              className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline dark:text-red-400"
            >
              <Radio className="size-3" aria-hidden="true" />
              Live arena
            </Link>
          )}
          {matchDetailHref && (
            <Link
              href={matchDetailHref}
              prefetch={false}
              className="inline-flex items-center gap-1 font-medium text-[var(--pba)] hover:underline"
            >
              <FileBarChart2 className="size-3" aria-hidden="true" />
              {match.hasRecord ? "Scorecard" : "Details"}
            </Link>
          )}
          {vodHref && (
            <a
              href={vodHref}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground hover:underline"
            >
              <PlayCircle className="size-3" aria-hidden="true" />
              VOD
              <ExternalLink className="size-2.5 opacity-70" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {/* Duel players */}
      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-3">
        {[p1, p2].map((pl, idx) => {
          const tbd = isPlayerTbd(pl);
          const other = idx === 0 ? p2 : p1;
          const liveSide = liveTable?.players[idx];
          const iso2 = pl && !tbd ? umbFlagCode(pl.nationality) : "";
          const isHighlightedCountry =
            highlightCountry !== "ALL" && Boolean(iso2) && iso2 === highlightCountry;
          const pbaCode = pl && !tbd ? pbaCodeByPlayerKey[umbPlayerLookupKey(pl)] : undefined;
          const won = finished && pl?.result === "WIN";
          const otherWon = finished && other?.result === "WIN";

          return (
            <div
              key={`${match.matchNo}-${idx}`}
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg border px-3 py-2",
                isHighlightedCountry
                  ? "border-[var(--pba)]/45 bg-[var(--pba)]/6"
                  : "border-border/60 bg-secondary/25",
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                {tbd ? (
                  <span className="inline-flex items-center gap-1.5 text-xs italic text-muted-foreground">
                    <span className="rounded border border-dashed border-border px-1.5 py-px font-mono text-[10px] not-italic">
                      TBD
                    </span>
                    <span>Qualifier</span>
                  </span>
                ) : (
                  <>
                    {liveSide?.isCurrent && liveTable?.status === "playing" && (
                      <span
                        className="size-2 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-500/30"
                        title="At the table"
                        aria-hidden="true"
                      />
                    )}
                    {pl!.playerNo > 0 ? (
                      <Link
                        href={`/umb/players/${pl!.playerNo}`}
                        prefetch={false}
                        className="group flex min-w-0 items-center gap-2 hover:no-underline"
                        title={formatUmbPlayerName(pl)}
                      >
                        <UmbPlayerAvatar
                          photoUrl={pl!.photoUrl}
                          name={formatUmbPlayerName(pl)}
                          size="xs"
                        />
                        <UmbCountryFlag code={pl!.nationality} />
                        <span
                          className={cn(
                            "truncate text-[13px] group-hover:text-[var(--pba)] group-hover:underline",
                            won || isHighlightedCountry
                              ? "font-semibold text-foreground"
                              : otherWon
                                ? "font-normal text-muted-foreground"
                                : "font-medium text-foreground",
                          )}
                        >
                          {formatUmbPlayerName(pl)}
                        </span>
                      </Link>
                    ) : (
                      <>
                        <UmbPlayerAvatar
                          photoUrl={pl!.photoUrl}
                          name={formatUmbPlayerName(pl)}
                          size="xs"
                        />
                        <UmbCountryFlag code={pl!.nationality} />
                        <span
                          className={cn(
                            "truncate text-[13px]",
                            won || isHighlightedCountry
                              ? "font-semibold text-foreground"
                              : otherWon
                                ? "font-normal text-muted-foreground"
                                : "font-medium text-foreground",
                          )}
                          title={formatUmbPlayerName(pl)}
                        >
                          {formatUmbPlayerName(pl)}
                        </span>
                      </>
                    )}
                    {liveSide && liveSide.currentRun > 0 && (
                      <span className="shrink-0 rounded bg-emerald-500/15 px-1 py-px font-mono text-[10.5px] font-semibold text-emerald-800 dark:text-emerald-300">
                        +{liveSide.currentRun}
                      </span>
                    )}
                    {pbaCode && (
                      <Link
                        href={`/players/${encodeURIComponent(pbaCode)}`}
                        prefetch={false}
                        className="shrink-0 rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--pba)] hover:underline"
                        title="View PBA Tour profile"
                      >
                        PBA ↗
                      </Link>
                    )}
                  </>
                )}
              </div>

              {!tbd && (finished || isLive) && (
                <div className="flex shrink-0 items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-[11px] text-muted-foreground">
                    {formatAvg(liveSide?.average ?? pl?.average)}
                  </span>
                  <span
                    className={cn(
                      "text-sm font-bold",
                      won || isLive ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {liveSide ? liveSide.score : (pl?.score ?? 0)}
                    {(pl?.extScore ?? 0) > 0 && (
                      <span className="ml-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        ({pl!.extScore})
                      </span>
                    )}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </li>
  );
}

function PlayerScheduleCard({
  group,
  mode,
  venueTimeZone,
  activeTableByMatchNo,
  nowMs,
  selectedGameNo,
}: {
  group: PlayerScheduleGroup;
  mode: UmbTzMode;
  venueTimeZone: string | null;
  activeTableByMatchNo: Map<number, UmbLiveTable>;
  nowMs: number | null;
  selectedGameNo: number | null;
}) {
  const name = formatUmbPlayerName(group.player);
  const nextCountdown =
    !group.hasLive && group.nextKickoffMs < Number.MAX_SAFE_INTEGER && nowMs
      ? formatUmbCountdown(new Date(group.nextKickoffMs), nowMs)
      : null;

  return (
    <Card className="flex flex-col overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-secondary/40 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {group.player.playerNo > 0 ? (
            <Link
              href={`/umb/players/${group.player.playerNo}`}
              prefetch={false}
              className="shrink-0"
              aria-label={`View ${name} UMB profile`}
            >
              <UmbPlayerAvatar photoUrl={group.player.photoUrl} name={name} size="sm" />
            </Link>
          ) : (
            <UmbPlayerAvatar photoUrl={group.player.photoUrl} name={name} size="sm" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <UmbCountryFlag code={group.player.nationality} />
              <h3 className="truncate text-sm font-semibold text-foreground" title={name}>
                {group.player.playerNo > 0 ? (
                  <Link
                    href={`/umb/players/${group.player.playerNo}`}
                    prefetch={false}
                    className="hover:text-[var(--pba)] hover:underline"
                  >
                    {name}
                  </Link>
                ) : (
                  name
                )}
              </h3>
              {group.pbaCode && (
                <Link
                  href={`/players/${encodeURIComponent(group.pbaCode)}`}
                  prefetch={false}
                  className="shrink-0 rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--pba)] hover:underline"
                >
                  PBA ↗
                </Link>
              )}
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              {federationLabel(group.iso2)} · {group.matches.length}{" "}
              {group.matches.length === 1 ? "match" : "matches"}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {group.hasLive ? (
            <LiveChip label="On table" />
          ) : nextCountdown ? (
            <Chip tone="amber" className="font-mono">
              {nextCountdown}
            </Chip>
          ) : null}
        </div>
      </header>

      <ul className="divide-y divide-border/60">
        {group.matches.map(({ match, self, opponent }) => {
          const liveTable = activeTableByMatchNo.get(match.matchNo) ?? null;
          const isLive = isMatchLive(match) || Boolean(liveTable);
          const finished = isMatchFinished(match) && !liveTable;
          const stage = describeUmbStage(match.stageType, match.stageName);
          const oppTbd = isPlayerTbd(opponent);
          const oppName = formatUmbPlayerName(opponent);
          const vodHref = soopVodUrl(match.replayNo);
          const won = finished && self.result === "WIN";
          const lost = finished && self.result === "LOSE";
          const draw = finished && self.result === "DRAW";

          return (
            <li
              key={`${group.key}-${match.matchNo}`}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs transition-colors hover:bg-accent/40"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  <UmbKickoffTime
                    kickoffIso={match.kickoffIso}
                    datetime={match.datetime}
                    venueTimeZone={venueTimeZone}
                    mode={mode}
                    showDate
                    className="font-semibold text-foreground"
                  />
                  <span>·</span>
                  <Chip tone="carom" className="px-1.5 py-0 text-[10px]">
                    {stage.label}
                  </Chip>
                  {match.groupName && <span className="font-mono">Grp {match.groupName}</span>}
                  {match.tableNo > 0 && <span className="font-mono">T{match.tableNo}</span>}
                </div>

                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="text-muted-foreground">vs</span>
                  {oppTbd ? (
                    <span className="italic text-muted-foreground">TBD (Qualifier)</span>
                  ) : opponent && opponent.playerNo > 0 ? (
                    <Link
                      href={`/umb/players/${opponent.playerNo}`}
                      prefetch={false}
                      className="group flex min-w-0 items-center gap-1.5 hover:no-underline"
                      title={oppName}
                    >
                      <UmbPlayerAvatar photoUrl={opponent.photoUrl} name={oppName} size="xs" />
                      <UmbCountryFlag code={opponent.nationality} />
                      <span className="truncate font-medium text-foreground group-hover:text-[var(--pba)] group-hover:underline">
                        {oppName}
                      </span>
                    </Link>
                  ) : (
                    <>
                      <UmbPlayerAvatar photoUrl={opponent?.photoUrl} name={oppName} size="xs" />
                      <UmbCountryFlag code={opponent?.nationality} />
                      <span className="truncate font-medium text-foreground" title={oppName}>
                        {oppName}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {isLive ? (
                  <Link
                    href="/umb/live"
                    prefetch={false}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-red-700 hover:underline dark:text-red-400"
                  >
                    <Radio className="size-3" aria-hidden="true" />
                    Live
                  </Link>
                ) : finished ? (
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[10px] font-bold uppercase",
                        won
                          ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                          : draw
                            ? "bg-secondary text-muted-foreground"
                            : lost
                              ? "bg-secondary text-muted-foreground"
                              : "bg-secondary text-muted-foreground",
                      )}
                    >
                      {won ? "W" : draw ? "D" : "L"}
                    </span>
                    <span className="font-semibold text-foreground">
                      {self.score}–{opponent?.score ?? 0}
                    </span>
                    <span className="hidden text-[10.5px] text-muted-foreground sm:inline">
                      ({formatAvg(self.average)})
                    </span>
                  </span>
                ) : (
                  <Chip tone="neutral">Upcoming</Chip>
                )}

                {match.hasRecord && (
                  <Link
                    href={`/umb/matches/${match.matchNo}${selectedGameNo ? `?game=${selectedGameNo}` : ""}`}
                    prefetch={false}
                    className="inline-flex items-center gap-0.5 font-medium text-[var(--pba)] hover:underline"
                    title="Open inning scorecard"
                  >
                    <span>Sheet</span>
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </Link>
                )}
                {vodHref && (
                  <a
                    href={vodHref}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-muted-foreground hover:text-foreground"
                    title="Watch SOOP VOD"
                    aria-label="Watch SOOP VOD"
                  >
                    <PlayCircle className="size-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
