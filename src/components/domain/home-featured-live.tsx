"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, ChevronLeft, ChevronRight, ExternalLink, RefreshCw } from "lucide-react";
import { normalizeNationCode } from "@/lib/flag";
import { initials, splitPlayerName } from "@/lib/format";
import { SafeImage } from "@/components/ui/safe-image";
import { TeamLogo } from "@/components/ui/avatar";
import { RollingNumber } from "@/components/ui/rolling-number";
import { Button } from "@/components/ui/button";
import { HomeEditorialHero } from "./home-editorial-hero";
import type { HomeFixtureRow, HomeLeadStory, HomeLiveCard } from "./home-types";

function kstMinutesNow(): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Seoul",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const h = Number(parts.find((p) => p.type === "hour")?.value);
    const m = Number(parts.find((p) => p.type === "minute")?.value);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
  } catch {
    return null;
  }
}

function formatCountdown(clock: string): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!match) return null;
  const nowMin = kstMinutesNow();
  if (nowMin === null) return null;
  const diff = Number(match[1]) * 60 + Number(match[2]) - nowMin;
  if (diff <= 0 && diff > -15) return "Starting now";
  if (diff <= 0) return "Delayed";
  if (diff < 60) return `Starts in ${diff}m`;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  return mins > 0 ? `Starts in ${hrs}h ${mins}m` : `Starts in ${hrs}h`;
}

function compactStageLabel(label: string): string {
  const lower = label.trim().toLowerCase();
  if (lower === "quarter-final" || lower === "quarterfinal") return "QF";
  if (lower === "semi-final" || lower === "semifinal") return "SF";
  if (lower === "round of 16") return "R16";
  if (lower === "round of 32") return "R32";
  if (lower === "round of 64") return "R64";
  if (lower === "round of 128") return "R128";
  if (lower === "round of 256") return "R256";
  if (lower === "team league") return "TLG";
  return label;
}

function StageAvatar({
  name,
  photo,
  logo,
  memCode,
  isTeam,
  leading,
  atTable = false,
  ballTone = "white",
}: {
  name: string;
  photo: string | null | undefined;
  logo?: string | null;
  memCode?: string | null;
  isTeam: boolean;
  leading: boolean;
  atTable?: boolean;
  ballTone?: "white" | "yellow";
}) {
  const activeRing =
    ballTone === "yellow"
      ? "border border-[#fbbf24] ring-2 ring-[#fbbf24]/45 shadow-[0_0_20px_rgba(251,191,36,0.32)]"
      : "border border-[#fbfaf6] ring-2 ring-white/40 shadow-[0_0_20px_rgba(255,255,255,0.28)]";

  if (isTeam) {
    return (
      <TeamLogo
        src={logo}
        name={name}
        size="lg"
        className={`size-12 bg-zinc-900/90 shadow-[0_10px_24px_rgba(0,0,0,0.6)] sm:size-14 ${
          atTable ? activeRing : "border-white/15"
        }`}
      />
    );
  }

  const badge = (
    <span
      className={`relative inline-grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-zinc-900/95 font-sans text-xs font-semibold text-zinc-200 shadow-[0_10px_24px_rgba(0,0,0,0.65)] transition-[transform,border-color,box-shadow,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] sm:size-12 sm:text-sm ${
        atTable
          ? activeRing
          : leading
            ? "border border-red-400/50 ring-1 ring-red-500/25"
            : "border border-white/15 ring-1 ring-black/40"
      } ${memCode ? "group-hover/avatar:scale-105 group-hover/avatar:border-white/40" : ""}`}
    >
      <span aria-hidden="true">{initials(name)}</span>
      {photo && (
        <SafeImage
          src={photo}
          alt=""
          loading="eager"
          revealOnLoad
          className="absolute inset-0 h-full w-full object-cover object-top"
          fallback={null}
        />
      )}
    </span>
  );

  if (memCode) {
    return (
      <Link
        prefetch={false}
        href={`/players/${encodeURIComponent(memCode)}`}
        aria-hidden="true"
        tabIndex={-1}
        className="group/avatar shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        {badge}
      </Link>
    );
  }

  return badge;
}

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
  const [countdown, setCountdown] = useState<string | null>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const nextClock = upcomingToday[0]?.clock ?? "";

  const scrollTables = (dir: -1 | 1) => {
    railRef.current?.scrollBy({ left: dir * 240, behavior: "smooth" });
  };

  useEffect(() => {
    if (featured || !nextClock || upcomingDayLabel !== "today") {
      setCountdown(null);
      return;
    }
    const tick = () => setCountdown(formatCountdown(nextClock));
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, [featured, nextClock, upcomingDayLabel]);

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
  const fAvgA =
    fA?.average != null
      ? fA.average.toFixed(3)
      : fA?.points != null && fA?.innings && fA.innings > 0
        ? (fA.points / fA.innings).toFixed(3)
        : null;
  const fAvgB =
    fB?.average != null
      ? fB.average.toFixed(3)
      : fB?.points != null && fB?.innings && fB.innings > 0
        ? (fB.points / fB.innings).toFixed(3)
        : null;
  const nameA = splitPlayerName(fA?.name ?? "Player 1");
  const nameB = splitPlayerName(fB?.name ?? "Player 2");
  const nationA = normalizeNationCode(fA?.nation);
  const nationB = normalizeNationCode(fB?.nation);
  const matchHref = featured.pstCode ? `/matches/${featured.pstCode}?live=1` : "/live";
  const circuitGlow =
    featured.circuit === "LPBA"
      ? "rgba(219, 39, 119, 0.2)"
      : featured.circuit === "TEAM"
        ? "rgba(161, 161, 170, 0.14)"
        : "rgba(37, 99, 235, 0.18)";
  const circuitText =
    featured.circuit === "LPBA"
      ? "text-pink-400"
      : featured.circuit === "TEAM"
        ? "text-zinc-200"
        : "text-sky-400";
  // Race meter: how close the leading player is to the race target (individual matches only).
  const raceLead = Math.max(fA?.points ?? 0, fB?.points ?? 0);
  const raceProgress =
    featured.raceTarget && !featured.isTeam && (fA?.points != null || fB?.points != null)
      ? Math.min(100, Math.max(4, (raceLead / featured.raceTarget) * 100))
      : null;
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
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 pt-2.5 pb-1.5 sm:flex-nowrap sm:px-5 sm:pt-3">
          <div className="flex min-w-0 items-stretch gap-2 sm:gap-2.5">
            {/* On-air bar: the only live signal, no chips */}
            <span
              className="w-[3px] shrink-0 rounded-full bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)] motion-safe:animate-[pulse_2.4s_ease-in-out_infinite]"
              aria-hidden="true"
            />

            <div className="min-w-0 leading-tight">
              <div className="flex min-w-0 items-baseline gap-1.5 sm:gap-2">
                <span className={`shrink-0 text-sm font-black tracking-[-0.01em] ${circuitText}`}>
                  {featured.circuit === "LPBA"
                    ? "LPBA"
                    : featured.circuit === "TEAM"
                      ? "Team League"
                      : "PBA"}
                </span>
                <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-white sm:hidden">
                  {compactStageLabel(featured.roundLabel)}
                </span>
                <span className="hidden truncate text-sm font-semibold text-white sm:inline">
                  {featured.roundLabel}
                </span>
              </div>
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-zinc-300 sm:flex-nowrap sm:text-zinc-400">
                <span className="shrink-0 font-semibold text-red-400">Live</span>
                <span className="text-zinc-400" aria-hidden="true">·</span>
                <span className="shrink-0 whitespace-nowrap">{featured.tableLabel}</span>
                {featured.raceTarget ? (
                  <>
                    <span className="text-zinc-400" aria-hidden="true">·</span>
                    <span className="shrink-0 sm:hidden">Race {featured.raceTarget}</span>
                    <span className="hidden shrink-0 sm:inline">Race to {featured.raceTarget}</span>
                    {raceProgress !== null && (
                      <span
                        className="ml-1 hidden h-[3px] w-14 shrink-0 overflow-hidden rounded-full bg-white/10 sm:block"
                        role="meter"
                        aria-label={`Leader at ${raceLead} of ${featured.raceTarget}`}
                        aria-valuemin={0}
                        aria-valuemax={featured.raceTarget}
                        aria-valuenow={raceLead}
                      >
                        <span
                          className="block h-full rounded-full bg-white/70 transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                          style={{ width: `${raceProgress}%` }}
                        />
                      </span>
                    )}
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onRefresh && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onRefresh}
                disabled={refreshing}
                title={refreshing ? "Syncing live scores…" : "Refresh live scores"}
                aria-label="Refresh live scores"
                className="min-h-10 min-w-10 border border-white/15 bg-black/25 p-0 text-zinc-200 backdrop-blur-xs hover:bg-white/10 hover:text-white sm:size-8 sm:min-h-0 sm:min-w-0"
              >
                <RefreshCw className={`size-3.5 sm:size-3 ${refreshing ? "animate-spin" : ""}`} />
              </Button>
            )}
            {featured.watchUrl && (
              <Button
                variant="ghost"
                size="sm"
                asChild
                className="hidden h-8 border border-white/15 bg-black/25 px-2.5 text-xs text-zinc-200 backdrop-blur-xs hover:bg-white/10 hover:text-white sm:inline-flex"
              >
                <a href={featured.watchUrl} target="_blank" rel="noreferrer noopener">
                  Stream <ExternalLink className="size-3" />
                </a>
              </Button>
            )}
            <Button
              size="sm"
              asChild
              className="h-auto min-h-10 bg-zinc-50 px-2.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 hover:text-zinc-950 sm:h-8 sm:min-h-0"
            >
              <Link href={matchHref}>
                Match Centre <ArrowRight className="size-3" />
              </Link>
            </Button>
          </div>
        </div>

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
            <div className="flex min-w-0 items-center justify-center gap-2.5 sm:justify-end">
              <StageAvatar
                name={fA?.name ?? "Player 1"}
                photo={fA?.photo}
                logo={fA?.logo}
                memCode={fA?.memCode}
                isTeam={featured.isTeam}
                leading={fScoreA > fScoreB}
                atTable={featured.activeSide === 0}
                ballTone="white"
              />
              <div className="min-w-0 text-left sm:text-right">
                <span className="block min-h-[15px] truncate text-xs font-normal text-zinc-300/90 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)]">
                  {nameA.given || "\u00A0"}
                </span>
                {fA?.memCode ? (
                  <Link
                    prefetch={false}
                    href={`/players/${encodeURIComponent(fA.memCode)}`}
                    className="block break-words text-base font-semibold uppercase leading-tight tracking-[0.02em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] transition-colors hover:text-amber-300 sm:text-[18px] xl:text-[20px]"
                  >
                    {nameA.surname}
                  </Link>
                ) : (
                  <span className="block break-words text-base font-semibold uppercase leading-tight tracking-[0.02em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] sm:text-[18px] xl:text-[20px]">
                    {nameA.surname}
                  </span>
                )}
                <div className="mono mt-0.5 flex items-center justify-start gap-1.5 whitespace-nowrap text-xs text-zinc-300 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:mt-1 sm:justify-end">
                  <span
                    className="inline-block size-2 rounded-full bg-[#fbfaf6] shadow-[0_0_5px_rgba(255,255,255,0.6)] ring-1 ring-black/40"
                    title="White cue ball"
                    aria-hidden="true"
                  />
                  {nationA && (
                    <span className="font-medium tracking-[0.12em] text-zinc-200">
                      {nationA}
                    </span>
                  )}
                </div>
                {(fAvgA || fA?.highRun != null) && (
                  <div className="mono mt-1 hidden items-center justify-start gap-3 whitespace-nowrap text-xs drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:flex sm:justify-end">
                    {fAvgA && (
                      <span className="whitespace-nowrap">
                        <span className="font-normal text-zinc-300 sm:text-zinc-400">AVG</span>{" "}
                        <span className="font-medium text-zinc-100">{fAvgA}</span>
                      </span>
                    )}
                    {fA?.highRun != null && (
                      <span className="whitespace-nowrap">
                        <span className="font-normal text-zinc-300 sm:text-zinc-400">HR</span>{" "}
                        <span className="font-medium text-zinc-100">{fA.highRun}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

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

            <div className="flex min-w-0 items-center justify-center gap-2.5 sm:flex-row-reverse sm:justify-end">
              <StageAvatar
                name={fB?.name ?? "Player 2"}
                photo={fB?.photo}
                logo={fB?.logo}
                memCode={fB?.memCode}
                isTeam={featured.isTeam}
                leading={fScoreB > fScoreA}
                atTable={featured.activeSide === 1}
                ballTone="yellow"
              />
              <div className="min-w-0 text-left">
                <span className="block min-h-[15px] truncate text-xs font-normal text-zinc-300/90 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)]">
                  {nameB.given || "\u00A0"}
                </span>
                {fB?.memCode ? (
                  <Link
                    prefetch={false}
                    href={`/players/${encodeURIComponent(fB.memCode)}`}
                    className="block break-words text-base font-semibold uppercase leading-tight tracking-[0.02em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] transition-colors hover:text-amber-300 sm:text-[18px] xl:text-[20px]"
                  >
                    {nameB.surname}
                  </Link>
                ) : (
                  <span className="block break-words text-base font-semibold uppercase leading-tight tracking-[0.02em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] sm:text-[18px] xl:text-[20px]">
                    {nameB.surname}
                  </span>
                )}
                <div className="mono mt-0.5 flex items-center justify-start gap-1.5 whitespace-nowrap text-xs text-zinc-300 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:mt-1">
                  <span
                    className="inline-block size-2 rounded-full bg-[#fbbf24] shadow-[0_0_5px_rgba(251,191,36,0.6)] ring-1 ring-black/40"
                    title="Yellow cue ball"
                    aria-hidden="true"
                  />
                  {nationB && (
                    <span className="font-medium tracking-[0.12em] text-zinc-200">
                      {nationB}
                    </span>
                  )}
                </div>
                {(fAvgB || fB?.highRun != null) && (
                  <div className="mono mt-1 hidden items-center justify-start gap-3 whitespace-nowrap text-xs drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:flex">
                    {fAvgB && (
                      <span className="whitespace-nowrap">
                        <span className="font-normal text-zinc-300 sm:text-zinc-400">AVG</span>{" "}
                        <span className="font-medium text-zinc-100">{fAvgB}</span>
                      </span>
                    )}
                    {fB?.highRun != null && (
                      <span className="whitespace-nowrap">
                        <span className="font-normal text-zinc-300 sm:text-zinc-400">HR</span>{" "}
                        <span className="font-medium text-zinc-100">{fB.highRun}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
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
          <div className="relative flex items-center px-3 pt-1 pb-2.5">
            {liveCards.length > 3 && (
              <button
                type="button"
                onClick={() => scrollTables(-1)}
                aria-label="Scroll live tables left"
                className="mr-1.5 hidden size-8 shrink-0 cursor-pointer items-center justify-center rounded-md bg-black/45 text-zinc-200 ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
              >
                <ChevronLeft className="size-4" />
              </button>
            )}
            <div
              ref={railRef}
              className="no-scrollbar mask-fade-r flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pr-8"
              role="tablist"
              aria-label="Live tables"
            >
              {liveCards.map((m, idx) => {
                const active = m.key === featured.key;
                const sA = m.sides[0];
                const sB = m.sides[1];
                const pA = sA?.points ?? sA?.setsWon ?? 0;
                const pB = sB?.points ?? sB?.setsWon ?? 0;
                return (
                  <button
                    key={m.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectKey(m.key)}
                    className={`mono inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium backdrop-blur-md transition-colors sm:min-h-[32px] sm:px-2.5 sm:py-1 ${
                      active
                        ? "bg-white/15 text-white ring-1 ring-white/25"
                        : "bg-black/45 text-zinc-200 ring-1 ring-white/15 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className="text-zinc-300">T{idx + 1}</span>
                    <span className="font-sans">{splitPlayerName(sA?.name ?? "P1").surname}</span>
                    <span
                      className={`rounded bg-black/60 px-1.5 py-0.5 font-semibold ${
                        active ? "text-red-400" : "text-zinc-200"
                      }`}
                    >
                      {pA}–{pB}
                    </span>
                    <span className="font-sans">{splitPlayerName(sB?.name ?? "P2").surname}</span>
                  </button>
                );
              })}
            </div>
            {liveCards.length > 3 && (
              <button
                type="button"
                onClick={() => scrollTables(1)}
                aria-label="Scroll live tables right"
                className="ml-1.5 hidden size-8 shrink-0 cursor-pointer items-center justify-center rounded-md bg-black/45 text-zinc-200 ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
              >
                <ChevronRight className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
