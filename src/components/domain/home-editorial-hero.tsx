"use client";

import Link from "@/components/ui/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, ChevronLeft, ChevronRight, Clock, RefreshCw } from "lucide-react";
import { SafeImage } from "@/components/ui/safe-image";
import { KickoffTime } from "@/components/site/kickoff-time";
import { useHomeCycle } from "@/lib/home-cycle";
import type { HomeFixtureRow, HomeLeadStory } from "./home-types";

export function HomeEditorialHero({
  leadStories,
  upcomingToday,
  upcomingDayLabel = "today",
  upcomingIso = "",
  nextClock,
  countdown,
  feedReachable = true,
  refreshing = false,
  onRefresh,
}: {
  leadStories: HomeLeadStory[];
  upcomingToday: HomeFixtureRow[];
  upcomingDayLabel?: "today" | "tomorrow";
  upcomingIso?: string;
  nextClock: string;
  countdown: string | null;
  feedReachable?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [hasSwitched, setHasSwitched] = useState(false);
  const total = leadStories.length;
  const activeIndex = total > 0 ? index % total : 0;
  const leadStory = leadStories[activeIndex] ?? null;

  const advance = useCallback(() => {
    setHasSwitched(true);
    setIndex((i) => (total > 1 ? (i + 1) % total : 0));
  }, [total]);

  const { handlers, notifyManual } = useHomeCycle({
    id: "home-news",
    slot: 0,
    enabled: total > 1,
    onAdvance: advance,
  });

  const selectStory = (nextIdx: number) => {
    if (total <= 1) return;
    const normalized = ((nextIdx % total) + total) % total;
    if (normalized === activeIndex) return;
    notifyManual();
    setHasSwitched(true);
    setIndex(normalized);
  };

  const isTomorrow = upcomingDayLabel === "tomorrow";
  const storyHref = leadStory ? `/news/${leadStory.seq}` : "/news";
  const meta = [leadStory?.dateLabel, leadStory?.viewsLabel].filter(Boolean).join(" · ");
  const nextIndex = total > 1 ? (activeIndex + 1) % total : 0;

  // Stacked slides are all on screen, so `loading="lazy"` cannot hold any back. Only the
  // current slide and the next fetch a photo. Shown slides keep theirs for the crossfade.
  const [mounted, setMounted] = useState<ReadonlySet<number>>(() => new Set([0]));
  useEffect(() => {
    const mount = () => setMounted((set) =>
      set.has(activeIndex) && set.has(nextIndex) ? set : new Set([...set, activeIndex, nextIndex]));
    // The next photo waits for page load, so it never competes with the first.
    if (document.readyState === "complete") {
      mount();
      return;
    }
    window.addEventListener("load", mount, { once: true });
    return () => window.removeEventListener("load", mount);
  }, [activeIndex, nextIndex]);
  const cleanCountdown =
    countdown && nextClock && countdown.trim() === `${nextClock} KST` ? null : countdown;

  return (
    <section
      className="group relative isolate overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-950 text-zinc-50 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.9)] transition-[border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-white/20 hover:shadow-[0_28px_68px_-26px_rgba(0,0,0,0.96)]"
      aria-label="Featured PBA stories"
      {...handlers}
    >
      {/* Stacked cover photos for flicker-free crossfade; stretched backdrop link catches photo clicks */}
      <Link href={storyHref} aria-hidden="true" tabIndex={-1} className="absolute inset-0 z-0 cursor-pointer">
        {total > 0 ? (
          leadStories.map((story, i) => {
            const on = i === activeIndex;
            return (
              <div
                key={story.seq}
                className={`absolute inset-0 transition-[opacity,transform] duration-[700ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  on
                    ? "opacity-100 scale-100"
                    : "pointer-events-none opacity-0 scale-[1.035]"
                }`}
              >
                {story.photo && (on || mounted.has(i)) ? (
                  <SafeImage
                    src={story.photo}
                    alt=""
                    loading="eager"
                    fetchPriority={i === 0 ? "high" : "auto"}
                    className="h-full w-full object-cover object-[50%_18%] transition-[transform,filter] duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035] group-hover:brightness-[1.05] motion-reduce:transition-none"
                    fallback={
                      <div className="h-full w-full bg-[radial-gradient(120%_90%_at_80%_0%,#1e3a8a_0%,#09090b_60%)]" />
                    }
                  />
                ) : (
                  <div className="h-full w-full bg-[radial-gradient(120%_90%_at_80%_0%,#1e3a8a_0%,#09090b_60%)]" />
                )}
              </div>
            );
          })
        ) : (
          <div className="h-full w-full bg-[radial-gradient(120%_90%_at_80%_0%,#1e3a8a_0%,#09090b_60%)]" />
        )}
      </Link>

      {/* Legibility scrims: bottom fade + left vignette + circuit glow */}
      <div
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background:
            "linear-gradient(180deg, rgba(9,9,11,0.58) 0%, rgba(9,9,11,0.06) 24%, rgba(9,9,11,0.16) 40%, rgba(9,9,11,0.78) 64%, rgba(9,9,11,0.94) 84%, rgba(9,9,11,0.98) 100%), linear-gradient(90deg, rgba(9,9,11,0.58) 0%, rgba(9,9,11,0) 58%)",
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-1/2 opacity-70"
        style={{ background: "radial-gradient(70% 80% at 10% 100%, rgba(37,99,235,0.28), transparent 70%)" }}
        aria-hidden="true"
      />

      {/* Minimum height keeps card rhythm calm while allowing zoomed text to expand without clipping */}
      <div className="pointer-events-none relative z-10 flex min-h-[196px] flex-col justify-between p-3.5 sm:min-h-[404px] sm:p-6">
        {/* Top row: status + subtle story switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!feedReachable ? (
            <div className="pointer-events-auto inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300 ring-1 ring-amber-400/30 backdrop-blur-md">
              <AlertTriangle className="size-3.5 shrink-0" />
              <span>Live scoring temporarily unavailable</span>
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={refreshing}
                  aria-label="Retry live scores"
                  className="ml-1 inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[12px] font-semibold text-amber-200 transition-colors hover:bg-amber-400/30 disabled:opacity-60"
                >
                  <RefreshCw className={`size-3 ${refreshing ? "animate-spin" : ""}`} />
                  <span>{refreshing ? "Syncing" : "Retry"}</span>
                </button>
              )}
            </div>
          ) : nextClock ? (
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[12px] font-medium text-zinc-100 ring-1 ring-white/15 backdrop-blur-md sm:text-xs">
              <Clock className="size-3 shrink-0 text-sky-300 sm:size-3.5" />
              <span className="truncate" suppressHydrationWarning>
                {isTomorrow ? (
                  <>
                    Tomorrow · <KickoffTime clock={nextClock} date={upcomingIso || undefined} />
                  </>
                ) : (
                  <>
                    Next <KickoffTime clock={nextClock} date={upcomingIso || undefined} />
                    {cleanCountdown ? ` · ${cleanCountdown}` : ""}
                  </>
                )}
              </span>
            </span>
          ) : (
            <span className="text-xs font-semibold text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.8)]">
              Cover story
            </span>
          )}

          {total > 1 && (
            <div
              className="pointer-events-auto ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-full bg-black/55 px-1 py-0.5 ring-1 ring-white/15 backdrop-blur-md"
              role="group"
              aria-label="Recent stories"
            >
              <button
                type="button"
                onClick={() => selectStory(activeIndex - 1)}
                aria-label="Previous story"
                className="grid min-h-8 min-w-8 cursor-pointer place-items-center rounded-full text-white/85 transition-[background-color,color,transform] duration-150 hover:bg-white/15 hover:text-white active:scale-95 sm:min-h-7 sm:min-w-7"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <div className="flex items-center">
                {leadStories.map((story, i) => {
                  const on = i === activeIndex;
                  return (
                    <button
                      key={story.seq}
                      type="button"
                      onClick={() => selectStory(i)}
                      aria-label={`Story ${i + 1} of ${total}`}
                      aria-current={on ? "true" : undefined}
                      className="group/dot inline-flex min-h-8 min-w-6 cursor-pointer items-center justify-center px-0.5 sm:min-h-7 sm:min-w-6"
                    >
                      <span
                        aria-hidden="true"
                        className={`block h-1.5 rounded-full transition-[width,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                          on ? "w-4 bg-white" : "w-1.5 bg-white/50 group-hover/dot:bg-white/85"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => selectStory(activeIndex + 1)}
                aria-label="Next story"
                className="grid min-h-8 min-w-8 cursor-pointer place-items-center rounded-full text-white/85 transition-[background-color,color,transform] duration-150 hover:bg-white/15 hover:text-white active:scale-95 sm:min-h-7 sm:min-w-7"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Bottom: headline block */}
        <div className="max-w-[640px]">
          <div key={leadStory?.seq ?? "fallback"}>
            {meta && (
              <div
                className={`mono mb-2 text-xs font-medium text-zinc-200 ${
                  hasSwitched ? "home-stage-enter" : ""
                }`}
              >
                {meta}
              </div>
            )}
            <h1
              className={`line-clamp-2 text-[21px] font-bold leading-[1.1] tracking-[-0.025em] text-white text-balance drop-shadow-[0_2px_18px_rgba(0,0,0,0.6)] sm:line-clamp-3 sm:text-[30px] sm:leading-[1.08] ${
                hasSwitched ? "home-stage-enter" : ""
              }`}
              style={hasSwitched ? { animationDelay: "35ms" } : undefined}
            >
              <Link
                href={storyHref}
                className="pointer-events-auto text-white underline decoration-transparent decoration-[1.5px] underline-offset-[5px] transition-[text-decoration-color,color] duration-200 hover:text-white hover:decoration-white/45"
              >
                {leadStory ? leadStory.title : "Korean Professional 3-Cushion Billiards"}
              </Link>
            </h1>

            {leadStory?.summary && (
              <p
                className={`mt-2.5 hidden line-clamp-2 max-w-[56ch] text-sm leading-relaxed text-zinc-300 sm:block ${
                  hasSwitched ? "home-stage-enter" : ""
                }`}
                style={hasSwitched ? { animationDelay: "70ms" } : undefined}
              >
                {leadStory.summary}
              </p>
            )}
          </div>

          <div className="pointer-events-auto mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mt-4">
            <Link
              href={storyHref}
              className="group/cta inline-flex min-h-10 items-center gap-2 rounded-full bg-white/95 px-4 text-sm font-semibold text-zinc-950 transition-[background-color,box-shadow,transform] duration-200 hover:bg-white hover:text-zinc-950 hover:shadow-[0_0_24px_-4px_rgba(255,255,255,0.5)] active:scale-[0.98] sm:min-h-9"
            >
              Read story
              <ArrowRight className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/cta:translate-x-1" />
            </Link>
            <Link
              href="/live"
              className="group/live inline-flex min-h-10 items-center gap-1 px-1 text-sm font-medium text-zinc-200 transition-colors duration-200 hover:text-white sm:min-h-9 sm:px-0"
            >
              Live Arena
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/live:translate-x-0.5"
              >
                →
              </span>
            </Link>
          </div>
        </div>
      </div>

      {upcomingToday.length > 0 && (
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/60 px-4 py-2.5 text-xs backdrop-blur-md sm:px-6">
          <span className="font-medium text-zinc-300">
            {isTomorrow ? (
              <>
                Starts tomorrow at{" "}
                <KickoffTime clock={nextClock} date={upcomingIso || undefined} className="text-zinc-100" />{" "}
                ({upcomingToday.length} {upcomingToday.length === 1 ? "match" : "matches"})
              </>
            ) : (
              <>
                Queued at{" "}
                <KickoffTime clock={nextClock} date={upcomingIso || undefined} className="text-zinc-100" />{" "}
                ({upcomingToday.length} today)
              </>
            )}
          </span>
          <Link
            href={upcomingIso ? `/schedule?day=${upcomingIso}` : "/schedule"}
            className="group/sched inline-flex items-center gap-1 font-medium text-sky-300 transition-colors duration-150 hover:text-sky-200"
          >
            Full schedule
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/sched:translate-x-0.5"
            >
              →
            </span>
          </Link>
        </div>
      )}
    </section>
  );
}
