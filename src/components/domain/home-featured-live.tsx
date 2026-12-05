"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, ExternalLink, RefreshCw } from "lucide-react";
import { normalizeNationCode } from "@/lib/flag";
import { splitPlayerName } from "@/lib/format";
import { SafeImage } from "@/components/ui/safe-image";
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
  if (diff <= 0) return `${clock} KST`;
  if (diff < 60) return `Starts in ${diff}m`;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  return mins > 0 ? `Starts in ${hrs}h ${mins}m` : `Starts in ${hrs}h`;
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
  const circuitDot =
    featured.circuit === "LPBA"
      ? "bg-pink-400"
      : featured.circuit === "TEAM"
        ? "bg-zinc-300"
        : "bg-blue-400";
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

      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-28 transition-opacity duration-300"
        style={{
          background: `radial-gradient(60% 100% at 50% 0%, ${circuitGlow}, transparent 70%)`,
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded bg-red-600/20 px-1.5 py-0.5 font-semibold tracking-wide text-red-400 ring-1 ring-red-500/35">
              <span className="size-1.5 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none" />
              LIVE
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 font-medium text-zinc-100">
              <span className={`size-1.5 rounded-full ${circuitDot}`} aria-hidden="true" />
              {featured.circuit === "LPBA"
                ? "LPBA"
                : featured.circuit === "TEAM"
                  ? "Team League"
                  : "PBA"}
            </span>
            <span className="shrink-0 text-zinc-600">·</span>
            <span className="truncate text-zinc-300">
              {featured.roundLabel} · {featured.tableLabel}
              {featured.raceTarget ? ` · Race ${featured.raceTarget}` : ""}
            </span>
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
                className="size-7 border border-white/15 bg-black/25 p-0 text-zinc-300 backdrop-blur-xs hover:bg-white/10 hover:text-white"
              >
                <RefreshCw className={`size-3 ${refreshing ? "animate-spin" : ""}`} />
              </Button>
            )}
            {featured.watchUrl && (
              <Button
                variant="ghost"
                size="sm"
                asChild
                className="hidden h-7 border border-white/15 bg-black/25 px-2 text-xs text-zinc-200 backdrop-blur-xs hover:bg-white/10 hover:text-white sm:inline-flex"
              >
                <a href={featured.watchUrl} target="_blank" rel="noreferrer noopener">
                  Stream <ExternalLink className="size-3" />
                </a>
              </Button>
            )}
            <Button
              size="sm"
              asChild
              className="h-7 bg-zinc-50 px-2.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 hover:text-zinc-950"
            >
              <Link href={matchHref}>
                Match Centre <ArrowRight className="size-3" />
              </Link>
            </Button>
          </div>
        </div>

        <h1 className="sr-only">
          Live: {fA?.name ?? "Player 1"} vs {fB?.name ?? "Player 2"}
        </h1>

        <div
          className={`px-4 pt-4 sm:px-6 sm:pt-5 ${
            hasMultipleTables ? "pb-24 sm:pb-28" : "pb-28 sm:pb-36"
          }`}
        >
          <div className="mx-auto grid max-w-[720px] grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-6">
            <div className="min-w-0 text-center sm:text-right">
              {nameA.given && (
                <span className="block truncate text-xs font-normal text-zinc-300/90 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)]">
                  {nameA.given}
                </span>
              )}
              {fA?.memCode ? (
                <Link
                  href={`/players/${encodeURIComponent(fA.memCode)}`}
                  className="block truncate text-lg font-semibold uppercase tracking-[0.03em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] transition-colors hover:text-amber-300 sm:text-[22px] sm:leading-tight"
                >
                  {nameA.surname}
                </Link>
              ) : (
                <span className="block truncate text-lg font-semibold uppercase tracking-[0.03em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] sm:text-[22px] sm:leading-tight">
                  {nameA.surname}
                </span>
              )}
              <div className="mono mt-1 flex items-center justify-center gap-1.5 text-xs text-zinc-300 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:justify-end">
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
                <div className="mono mt-1 flex items-center justify-center gap-3 text-xs drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:justify-end">
                  {fAvgA && (
                    <span>
                      <span className="font-normal text-zinc-400">AVG</span>{" "}
                      <span className="font-medium text-zinc-100">{fAvgA}</span>
                    </span>
                  )}
                  {fA?.highRun != null && (
                    <span>
                      <span className="font-normal text-zinc-400">HR</span>{" "}
                      <span className="font-medium text-zinc-100">{fA.highRun}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col items-center">
              <div
                className="mono flex items-center justify-center gap-2.5 drop-shadow-[0_3px_20px_rgba(0,0,0,0.72)] sm:gap-3"
                aria-live="polite"
              >
                <span
                  className={`text-5xl font-bold leading-none tracking-[-0.04em] sm:text-[62px] ${
                    fScoreA > fScoreB ? "text-[#e53935]" : "text-white"
                  }`}
                >
                  <RollingNumber value={fScoreA} />
                </span>
                <span className="text-2xl font-light text-zinc-500 sm:text-3xl">–</span>
                <span
                  className={`text-5xl font-bold leading-none tracking-[-0.04em] sm:text-[62px] ${
                    fScoreB > fScoreA ? "text-[#e53935]" : "text-white"
                  }`}
                >
                  <RollingNumber value={fScoreB} />
                </span>
              </div>

              <div className="mono mt-2 flex flex-wrap items-center justify-center gap-2 text-xs drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)]">
                <span className="font-medium tracking-[0.14em] text-zinc-100">
                  SETS {fSetsA} – {fSetsB}
                </span>
                <span className="text-zinc-500">·</span>
                <span className="font-normal text-zinc-300">
                  {featured.latestSetNo > 0 ? `Set ${featured.latestSetNo}` : "In Play"}
                  {(fA?.innings ?? fB?.innings) != null && ` · ${fA?.innings ?? fB?.innings} inn`}
                </span>
              </div>

              {featured.completedSets.length > 0 && (
                <div className="mono mt-1 hidden text-xs font-normal text-zinc-400 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:block">
                  {featured.completedSets.map((p, i) => `S${i + 1} ${p[0]}–${p[1]}`).join(" · ")}
                </div>
              )}
            </div>

            <div className="min-w-0 text-center sm:text-left">
              {nameB.given && (
                <span className="block truncate text-xs font-normal text-zinc-300/90 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)]">
                  {nameB.given}
                </span>
              )}
              {fB?.memCode ? (
                <Link
                  href={`/players/${encodeURIComponent(fB.memCode)}`}
                  className="block truncate text-lg font-semibold uppercase tracking-[0.03em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] transition-colors hover:text-amber-300 sm:text-[22px] sm:leading-tight"
                >
                  {nameB.surname}
                </Link>
              ) : (
                <span className="block truncate text-lg font-semibold uppercase tracking-[0.03em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] sm:text-[22px] sm:leading-tight">
                  {nameB.surname}
                </span>
              )}
              <div className="mono mt-1 flex items-center justify-center gap-1.5 text-xs text-zinc-300 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:justify-start">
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
                <div className="mono mt-1 flex items-center justify-center gap-3 text-xs drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:justify-start">
                  {fAvgB && (
                    <span>
                      <span className="font-normal text-zinc-400">AVG</span>{" "}
                      <span className="font-medium text-zinc-100">{fAvgB}</span>
                    </span>
                  )}
                  {fB?.highRun != null && (
                    <span>
                      <span className="font-normal text-zinc-400">HR</span>{" "}
                      <span className="font-medium text-zinc-100">{fB.highRun}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {hasMultipleTables && (
          <div className="relative flex items-center px-3 pt-1 pb-2.5">
            {liveCards.length > 3 && (
              <button
                type="button"
                onClick={() => scrollTables(-1)}
                aria-label="Scroll live tables left"
                className="mr-1.5 hidden size-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-black/35 text-zinc-300 ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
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
                    className={`mono inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium backdrop-blur-md transition-colors ${
                      active
                        ? "bg-white/15 text-white ring-1 ring-white/25"
                        : "bg-black/35 text-zinc-300 ring-1 ring-white/10 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className="text-zinc-400">T{idx + 1}</span>
                    <span className="font-sans">{splitPlayerName(sA?.name ?? "P1").surname}</span>
                    <span
                      className={`rounded bg-black/55 px-1.5 py-0.5 font-semibold ${
                        active ? "text-red-400" : "text-zinc-300"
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
                className="ml-1.5 hidden size-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-black/35 text-zinc-300 ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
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
