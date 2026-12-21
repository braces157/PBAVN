"use client";

import { AlertTriangle } from "lucide-react";
import { SafeImage } from "@/components/ui/safe-image";
import { RollingNumber } from "@/components/ui/rolling-number";
import { HomeEditorialHero } from "./home-editorial-hero";
import type { HomeFixtureRow, HomeLeadStory, HomeLiveCard } from "./home-types";
import { FeaturedSide } from "./featured-side";
import { FeaturedToolbar } from "./featured-toolbar";
import { FeaturedTableRail } from "./featured-table-rail";
import { useKstCountdown } from "./use-kst-countdown";

export function HomeFeaturedLive({
  liveCards,
  featured,
  feedReachable = true,
  refreshing = false,
  onRefresh,
  onSelectKey,
  upcomingToday,
  upcomingDayLabel = "today",
  upcomingIso = "",
  leadStories,
}: {
  liveCards: HomeLiveCard[];
  featured: HomeLiveCard | null;
  feedReachable?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onSelectKey: (key: string) => void;
  upcomingToday: HomeFixtureRow[];
  upcomingDayLabel?: "today" | "tomorrow";
  upcomingIso?: string;
  leadStories: HomeLeadStory[];
}) {
  const nextClock = upcomingToday[0]?.clock ?? "";
  const countdown = useKstCountdown(!featured && upcomingDayLabel === "today" ? nextClock : null);

  if (!featured) {
    return (
      <HomeEditorialHero
        leadStories={leadStories}
        upcomingToday={upcomingToday}
        upcomingDayLabel={upcomingDayLabel}
        upcomingIso={upcomingIso}
        nextClock={nextClock}
        countdown={countdown}
        feedReachable={feedReachable}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
    );
  }

  const fA = featured.sides[0];
  const fB = featured.sides[1];
  const fScoreA = fA?.points !== null && fA?.points !== undefined ? fA.points : fA?.setsWon ?? 0;
  const fScoreB = fB?.points !== null && fB?.points !== undefined ? fB.points : fB?.setsWon ?? 0;
  const fSetsA = fA?.setsWon ?? 0;
  const fSetsB = fB?.setsWon ?? 0;
  const circuitGlow =
    featured.circuit === "LPBA"
      ? "rgba(219, 39, 119, 0.2)"
      : featured.circuit === "TEAM"
        ? "rgba(161, 161, 170, 0.14)"
        : "rgba(37, 99, 235, 0.18)";
  const hasMultipleTables = liveCards.length > 1;

  return (
    <section
      className="relative overflow-hidden rounded-xl border border-zinc-800/80 bg-[#09090b] text-zinc-50 shadow-sm"
      aria-label="Live Arena stage"
    >
      <SafeImage
        src="/arena-backdrop.webp"
        alt=""
        loading="eager"
        fallback={null}
        className="pointer-events-none absolute inset-x-0 -top-6 h-full w-full select-none object-cover object-bottom contrast-[1.06]"
      />

      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(7, 8, 11, 0.72) 0%, rgba(7, 8, 11, 0.36) 32%, rgba(7, 8, 11, 0.04) 55%, rgba(7, 8, 11, 0.06) 76%, rgba(9, 9, 11, 0.78) 91%, rgba(9, 9, 11, 0.98) 100%)",
        }}
        aria-hidden="true"
      />

      {/* Stronger mobile scrim so stacked player stats stay crisply legible over the cloth & cue ball */}
      <div
        className="pointer-events-none absolute inset-0 sm:hidden"
        style={{
          background:
            "linear-gradient(180deg, rgba(7, 8, 11, 0.45) 0%, rgba(7, 8, 11, 0.64) 48%, rgba(7, 8, 11, 0.8) 78%, rgba(9, 9, 11, 0.96) 100%)",
        }}
        aria-hidden="true"
      />

      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-28 transition-opacity duration-300"
        style={{
          background: `radial-gradient(60% 100% at 50% 0%, ${circuitGlow}, transparent 70%)`,
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col justify-between">
        <FeaturedToolbar featured={featured} refreshing={refreshing} onRefresh={onRefresh} />

        {!feedReachable && (
          <div
            role="status"
            className="mx-3.5 mt-1.5 flex items-center gap-1.5 rounded-md border border-amber-400/30 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 backdrop-blur-md sm:mx-5"
          >
            <AlertTriangle className="size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span>Connection interrupted · Retrying</span>
          </div>
        )}

        <h1 className="sr-only">
          Live: {fA?.name ?? "Player 1"} vs {fB?.name ?? "Player 2"}
        </h1>

        <div
          className={`px-3.5 pt-3 sm:px-5 sm:pt-5 ${
            hasMultipleTables ? "pb-3 sm:pb-24" : "pb-4 sm:pb-28"
          }`}
        >
          <div className="mx-auto grid max-w-[740px] grid-cols-1 items-center gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-3.5">
            <FeaturedSide featured={featured} index={0} leading={fScoreA > fScoreB} />

            <div className="flex flex-col items-center">
              <div
                className="mono flex items-center justify-center gap-1.5 drop-shadow-[0_3px_20px_rgba(0,0,0,0.72)] sm:gap-2"
                aria-live="polite"
              >
                <span
                  className={`flex w-5 flex-col items-center justify-center ${
                    featured.activeSide === 0 ? "opacity-100" : "opacity-0"
                  }`}
                  title={
                    featured.activeSide === 0
                      ? `${fA?.name ?? "Player 1"} at table (Inn ${fA?.innings || 1}${fA?.currentRun ? ` · +${fA.currentRun}` : ""})`
                      : undefined
                  }
                  aria-hidden={featured.activeSide !== 0}
                >
                  <svg viewBox="0 0 10 12" className="h-3 w-2.5 fill-[#fbfaf6] drop-shadow-[0_0_8px_rgba(255,255,255,0.65)]">
                    <polygon points="10,0 0,6 10,12" />
                  </svg>
                  {featured.activeSide === 0 && fA?.currentRun ? (
                    <span className="mt-1 text-[10px] font-bold leading-none text-[#fbfaf6]">
                      +{fA.currentRun}
                    </span>
                  ) : null}
                </span>
                <span
                  className={`text-4xl font-bold leading-none tracking-[-0.04em] sm:text-[52px] ${
                    fScoreA > fScoreB ? "text-[#e53935]" : "text-white"
                  }`}
                >
                  <RollingNumber value={fScoreA} />
                </span>
                <span className="text-xl font-light text-zinc-400 sm:text-2xl" aria-hidden="true">–</span>
                <span
                  className={`text-4xl font-bold leading-none tracking-[-0.04em] sm:text-[52px] ${
                    fScoreB > fScoreA ? "text-[#e53935]" : "text-white"
                  }`}
                >
                  <RollingNumber value={fScoreB} />
                </span>
                <span
                  className={`flex w-5 flex-col items-center justify-center ${
                    featured.activeSide === 1 ? "opacity-100" : "opacity-0"
                  }`}
                  title={
                    featured.activeSide === 1
                      ? `${fB?.name ?? "Player 2"} at table (Inn ${fB?.innings || 1}${fB?.currentRun ? ` · +${fB.currentRun}` : ""})`
                      : undefined
                  }
                  aria-hidden={featured.activeSide !== 1}
                >
                  <svg viewBox="0 0 10 12" className="h-3 w-2.5 fill-[#fbbf24] drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]">
                    <polygon points="0,0 10,6 0,12" />
                  </svg>
                  {featured.activeSide === 1 && fB?.currentRun ? (
                    <span className="mt-1 text-[10px] font-bold leading-none text-[#fbbf24]">
                      +{fB.currentRun}
                    </span>
                  ) : null}
                </span>
              </div>

              <div className="mono mt-1.5 flex flex-wrap items-center justify-center gap-2 whitespace-nowrap text-xs drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:mt-2">
                <span className="font-semibold text-zinc-100">
                  {featured.latestSetNo > 0 ? `Set ${featured.latestSetNo}: ${fScoreA}–${fScoreB}` : `Pts: ${fScoreA}–${fScoreB}`}
                </span>
                <span className="text-zinc-400" aria-hidden="true">|</span>
                <span className="font-medium tracking-[0.08em] text-zinc-200">
                  Sets: {fSetsA}–{fSetsB}
                </span>
                {(fA?.innings ?? fB?.innings) != null && (
                  <>
                    <span className="text-zinc-400" aria-hidden="true">·</span>
                    <span className="font-normal text-zinc-300">{fA?.innings ?? fB?.innings} inn</span>
                  </>
                )}
              </div>
            </div>

            <FeaturedSide featured={featured} index={1} leading={fScoreB > fScoreA} />
          </div>
          {featured.completedSets.length > 0 && (
            <div className="mono mt-2 hidden text-center text-xs font-normal text-zinc-300 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:block">
              {featured.completedSets.map((p, i) => `S${i + 1} ${p[0]}–${p[1]}`).join(" · ")}
            </div>
          )}
          <div className="mt-2.5 flex justify-center sm:hidden">
            <a
              href="#daily-fixtures"
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-white/15 bg-black/45 px-3 py-1 text-[11px] font-medium text-zinc-100 backdrop-blur-xs hover:bg-white/10 hover:no-underline"
            >
              <span>Today&apos;s matches &amp; results ↓</span>
            </a>
          </div>
        </div>

        {hasMultipleTables && (
          <FeaturedTableRail liveCards={liveCards} selectedKey={featured.key} onSelectKey={onSelectKey} />
        )}
      </div>
    </section>
  );
}
