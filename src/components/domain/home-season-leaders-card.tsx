"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { flagClass } from "@/lib/flag";
import { useHomeCycle } from "@/lib/home-cycle";
import { SafeImage } from "@/components/ui/safe-image";

export interface SeasonLeaderEntry {
  rank: number;
  code: string;
  name: string;
  given: string;
  surname: string;
  nation: string | null;
  photo: string | null;
  thumb: string | null;
  value: string;
  num: number;
}

export interface SeasonLeaderCategory {
  key: string;
  tab: string;
  label: string;
  hint: string;
  unit: "avg" | "int" | "pct";
  scaleMax: number;
  scaleLabels: [string, string, string];
  leaders: SeasonLeaderEntry[];
}

function formatDelta(diff: number, unit: "avg" | "int" | "pct"): string {
  const abs = Math.abs(diff);
  if (unit === "avg") return `-${abs.toFixed(3)}`;
  if (unit === "pct") return `-${abs.toFixed(1)}%`;
  return `-${Math.round(abs)}`;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function HomeSeasonLeadersCard({ categories }: { categories: SeasonLeaderCategory[] }) {
  const [activeKey, setActiveKey] = useState(categories[0]?.key ?? "");
  const [hasSwitched, setHasSwitched] = useState(false);

  const advance = useCallback(() => {
    if (categories.length <= 1) return;
    setHasSwitched(true);
    setActiveKey((cur) => {
      const idx = categories.findIndex((c) => c.key === cur);
      return categories[(idx + 1) % categories.length]?.key ?? cur;
    });
  }, [categories]);

  const { handlers, notifyManual } = useHomeCycle({
    id: "home-leaders",
    slot: 2,
    enabled: categories.length > 1,
    onAdvance: advance,
  });

  const activeIndex = Math.max(
    0,
    categories.findIndex((c) => c.key === activeKey),
  );
  const active = categories[activeIndex] ?? categories[0];
  if (!active) return null;

  const selectCategory = (key: string) => {
    if (key === active.key) return;
    notifyManual();
    setHasSwitched(true);
    setActiveKey(key);
  };

  const top = active.leaders[0];
  const best = top?.num ?? 0;
  const scaleMax = active.scaleMax > 0 ? active.scaleMax : best || 1;
  const leaderTied = active.leaders.length > 1 && Math.abs(active.leaders[1].num - best) < 1e-6;

  return (
    <div
      className="relative mb-1 overflow-hidden rounded-xl border border-border bg-card text-foreground shadow-sm transition-shadow duration-300 hover:shadow-md dark:border-white/10 dark:bg-[#0a0c11] dark:text-white dark:shadow-[0_20px_44px_-26px_rgba(0,0,0,0.9)] dark:hover:border-white/20 dark:hover:shadow-[0_24px_52px_-24px_rgba(0,0,0,0.95)]"
      {...handlers}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-35 dark:opacity-100"
        style={{ background: "radial-gradient(120% 70% at 0% 40%, #f59e0b40 0%, transparent 60%)" }}
        aria-hidden="true"
      />

      {/* Category switcher with gliding amber indicator */}
      <div
        role="tablist"
        aria-label="Stat category"
        className="relative z-20 flex border-b border-border px-1.5 dark:border-white/10"
      >
        {categories.map((c) => {
          const on = c.key === active.key;
          return (
            <button
              key={c.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => selectCategory(c.key)}
              className={`relative flex min-h-[38px] flex-1 cursor-pointer items-center justify-center px-1 py-2 text-xs font-semibold transition-colors duration-200 sm:min-h-[32px] ${
                on
                  ? "text-foreground dark:text-white"
                  : "text-muted-foreground hover:text-foreground dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              {c.tab}
            </button>
          );
        })}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-1.5 bottom-0 left-1.5 h-0.5"
        >
          <span
            className="block h-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{
              width: `${100 / categories.length}%`,
              transform: `translateX(${activeIndex * 100}%)`,
            }}
          >
            <span className="mx-2 block h-full rounded-full bg-amber-600 dark:bg-[#f59e0b]" />
          </span>
        </div>
      </div>

      {/* Persistent leader spotlight with stacked crossfading portraits */}
      {top && (
        <Link
          href={`/players/${encodeURIComponent(top.code)}`}
          className="group relative block h-[154px] overflow-hidden text-foreground hover:text-foreground dark:text-white dark:hover:text-white"
        >
          {/* Round stage spotlight; cutouts crossfade smoothly without blank frames */}
          <div
            className="absolute -right-6 -bottom-9 isolate size-[150px] overflow-hidden rounded-full shadow-[0_8px_28px_-12px_rgba(217,119,6,0.35)] ring-2 ring-amber-500/50 transition-shadow duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:ring-amber-600/80 sm:-right-10 sm:-bottom-11 sm:size-[166px] dark:shadow-[0_0_60px_-6px_rgba(245,158,11,0.45)] dark:ring-[#f59e0b]/70 dark:group-hover:shadow-[0_0_72px_-2px_rgba(245,158,11,0.65)] dark:group-hover:ring-[#fbbf24]"
            style={{
              background: "radial-gradient(60% 60% at 50% 38%, #ffffff 0%, #eceff4 55%, #c9d0da 100%)",
            }}
            aria-hidden="true"
          >
            {categories.map((c) => {
              const catTop = c.leaders[0];
              if (!catTop) return null;
              const on = c.key === active.key;
              return (
                <div
                  key={`spotlight-${c.key}`}
                  className={`absolute inset-0 transition-[opacity,transform] duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    on
                      ? "opacity-100 translate-y-0 scale-100"
                      : "pointer-events-none opacity-0 translate-y-2 scale-[0.97]"
                  }`}
                >
                  {catTop.photo ? (
                    <SafeImage
                      src={catTop.photo}
                      alt=""
                      loading="eager"
                      className="absolute bottom-11 left-[43%] h-[136px] w-[116px] -translate-x-1/2 origin-bottom object-cover object-top mix-blend-multiply transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:scale-[1.05] motion-reduce:transition-none"
                      fallback={
                        <span className="absolute inset-0 grid place-items-center pr-6 pb-8 text-3xl font-black text-zinc-600">
                          {initialsOf(catTop.name)}
                        </span>
                      }
                    />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center pr-6 pb-8 text-3xl font-black text-zinc-600">
                      {initialsOf(catTop.name)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div
            key={active.key}
            className={`relative z-10 flex h-full max-w-[58%] flex-col justify-between p-3.5 sm:p-4 ${
              hasSwitched ? "home-stage-enter" : ""
            }`}
          >
            <div>
              <div className="mono text-[32px] font-bold leading-[0.92] tracking-[-0.04em] text-foreground tabular-nums dark:text-white">
                {top.value}
              </div>
              <div className="mt-1.5 text-xs font-semibold leading-tight text-amber-700 dark:text-[#fcd34d]">
                {active.label}
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-muted-foreground dark:text-zinc-400">
                {active.hint}
              </div>
            </div>
            <div className="min-w-0">
              {top.given && (
                <span className="block truncate text-[12.5px] font-medium text-muted-foreground transition-colors duration-200 group-hover:text-foreground dark:text-zinc-300 dark:group-hover:text-zinc-100">
                  {top.given}
                </span>
              )}
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[17px] font-black uppercase leading-tight tracking-[-0.02em] text-foreground transition-[color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-amber-700 dark:text-white dark:group-hover:text-[#fcd34d]">
                  {top.surname}
                </span>
                {top.nation && <i className={flagClass(top.nation)} aria-hidden="true" />}
              </div>
            </div>
          </div>
        </Link>
      )}

      {/* Top 3 race: true-scale bars with midpoint benchmark, explicit gap from #1, and labeled axis */}
      <div className="relative z-20 border-t border-border bg-secondary/45 px-4 pt-2.5 pb-3 dark:border-white/10 dark:bg-black/30">
        <ol className="min-h-[126px] space-y-1.5">
          {active.leaders.map((p, i) => {
            const pct = Math.max(4, Math.min(100, (p.num / scaleMax) * 100));
            const isTiedWithTop = Math.abs(p.num - best) < 1e-6;
            const gapLabel =
              i === 0
                ? leaderTied
                  ? "Tied"
                  : "Lead"
                : isTiedWithTop
                  ? "Tied"
                  : formatDelta(best - p.num, active.unit);
            return (
              <li
                key={i}
                className="group/item -mx-2 rounded-md px-2 py-1 transition-colors duration-150 hover:bg-accent/70 dark:hover:bg-white/[0.06]"
              >
                <Link
                  key={`${active.key}-${p.code}-${p.rank}`}
                  href={`/players/${encodeURIComponent(p.code)}`}
                  className={`flex min-h-[34px] items-center gap-2 text-[13px] text-foreground hover:text-foreground sm:min-h-0 dark:text-zinc-200 dark:hover:text-white ${
                    hasSwitched ? "home-row-enter" : ""
                  }`}
                  style={hasSwitched ? { animationDelay: `${i * 28}ms` } : undefined}
                >
                  <span
                    className={`mono w-3 text-xs font-semibold ${
                      i === 0
                        ? "text-amber-700 dark:text-[#fcd34d]"
                        : "text-muted-foreground dark:text-zinc-400"
                    }`}
                  >
                    {p.rank}
                  </span>
                  <span className="relative inline-grid size-5 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-[9px] font-semibold text-muted-foreground ring-1 ring-border transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/item:scale-105 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-0">
                    <span aria-hidden="true">{initialsOf(p.name)}</span>
                    {p.thumb && (
                      <SafeImage
                        src={p.thumb}
                        alt=""
                        revealOnLoad
                        className="absolute inset-0 h-full w-full object-cover object-top"
                        fallback={null}
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium text-foreground transition-[color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/item:translate-x-[1.5px] dark:text-zinc-200 dark:group-hover/item:text-white">
                    {p.name}
                  </span>
                  <span className="mono text-xs font-semibold tabular-nums text-foreground dark:text-white">
                    {p.value}
                  </span>
                </Link>
                <div className="mt-1.5 ml-5 flex items-center gap-2">
                  <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-border/80 dark:bg-white/10">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 bottom-0 left-1/2 z-10 w-px bg-foreground/15 dark:bg-white/20"
                    />
                    <div
                      className={`h-full rounded-full transition-[width,filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/item:brightness-110 motion-reduce:transition-none dark:group-hover/item:brightness-125 ${
                        i === 0
                          ? "bg-gradient-to-r from-amber-600 to-amber-500 dark:from-[#f59e0b] dark:to-[#fbbf24]"
                          : "bg-zinc-500/75 dark:bg-zinc-400/80"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span
                    className={`mono w-[42px] shrink-0 text-right text-[10.5px] leading-none tabular-nums ${
                      i === 0 && !leaderTied
                        ? "font-medium text-amber-700 dark:text-[#fcd34d]"
                        : "text-muted-foreground dark:text-zinc-400"
                    }`}
                  >
                    {gapLabel}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>

        <div
          aria-hidden="true"
          className="mono mt-2 mr-[50px] ml-5 flex items-center justify-between text-[10.5px] leading-none text-muted-foreground dark:text-zinc-400"
        >
          <span>{active.scaleLabels[0]}</span>
          <span>{active.scaleLabels[1]}</span>
          <span>{active.scaleLabels[2]}</span>
        </div>
      </div>
    </div>
  );
}
