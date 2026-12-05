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
      className="relative mb-1 overflow-hidden rounded-xl bg-[#0a0c11] text-white shadow-[0_20px_44px_-26px_rgba(0,0,0,0.9)] ring-1 ring-white/10 transition-shadow duration-300 hover:shadow-[0_24px_52px_-24px_rgba(0,0,0,0.95)] hover:ring-white/20"
      {...handlers}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(120% 70% at 0% 40%, #f59e0b40 0%, transparent 60%)" }}
        aria-hidden="true"
      />

      {/* Category switcher with gliding amber indicator */}
      <div
        role="tablist"
        aria-label="Stat category"
        className="relative z-20 flex border-b border-white/10 px-1.5"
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
              className={`relative flex-1 cursor-pointer px-1 py-2.5 text-xs font-semibold transition-colors duration-200 ${
                on ? "text-white" : "text-zinc-500 hover:text-zinc-200"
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
            <span className="mx-2 block h-full rounded-full bg-[#f59e0b]" />
          </span>
        </div>
      </div>

      {/* Persistent leader spotlight with stacked crossfading portraits */}
      {top && (
        <Link
          href={`/players/${encodeURIComponent(top.code)}`}
          className="group relative block h-[150px] overflow-hidden text-white hover:text-white"
        >
          {/* Round stage spotlight; cutouts crossfade smoothly without blank frames */}
          <div
            className="absolute -right-9 -bottom-12 isolate size-[178px] overflow-hidden rounded-full shadow-[0_0_60px_-6px_rgba(245,158,11,0.45)] ring-2 ring-[#f59e0b]/70 transition-shadow duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:shadow-[0_0_72px_-2px_rgba(245,158,11,0.65)] group-hover:ring-[#fbbf24]"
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
                      className="absolute bottom-12 left-[46%] h-[142px] w-[124px] -translate-x-1/2 origin-bottom object-cover object-top mix-blend-multiply transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:scale-[1.05] motion-reduce:transition-none"
                      fallback={null}
                    />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center pb-10 text-3xl font-black text-zinc-400">
                      {initialsOf(catTop.name)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div
            key={active.key}
            className={`relative z-10 flex h-full max-w-[58%] flex-col justify-between p-4 ${
              hasSwitched ? "home-stage-enter" : ""
            }`}
          >
            <div>
              <div className="mono text-[36px] font-bold leading-[0.9] tracking-[-0.045em] text-white tabular-nums">
                {top.value}
              </div>
              <div className="mt-1.5 text-xs font-semibold leading-tight text-[#fcd34d]">
                {active.label}
              </div>
              <div className="mt-0.5 text-[10.5px] font-medium text-zinc-400">{active.hint}</div>
            </div>
            <div className="min-w-0">
              {top.given && (
                <span className="block truncate text-[13px] font-medium text-zinc-300 transition-colors duration-200 group-hover:text-zinc-100">
                  {top.given}
                </span>
              )}
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[20px] font-black uppercase leading-none tracking-[-0.02em] text-white transition-[color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-[#fcd34d]">
                  {top.surname}
                </span>
                {top.nation && <i className={flagClass(top.nation)} aria-hidden="true" />}
              </div>
            </div>
          </div>
        </Link>
      )}

      {/* Top 3 race: true-scale bars with midpoint benchmark, explicit gap from #1, and labeled axis */}
      <div className="relative z-20 border-t border-white/10 bg-black/30 px-4 pt-2.5 pb-3">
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
                className="group/item -mx-2 rounded-md px-2 py-1 transition-colors duration-150 hover:bg-white/[0.06]"
              >
                <Link
                  key={`${active.key}-${p.code}-${p.rank}`}
                  href={`/players/${encodeURIComponent(p.code)}`}
                  className={`flex items-center gap-2 text-[13px] text-zinc-200 hover:text-white ${
                    hasSwitched ? "home-row-enter" : ""
                  }`}
                  style={hasSwitched ? { animationDelay: `${i * 28}ms` } : undefined}
                >
                  <span
                    className={`mono w-3 text-xs font-semibold ${
                      i === 0 ? "text-[#fcd34d]" : "text-zinc-500"
                    }`}
                  >
                    {p.rank}
                  </span>
                  <span className="relative inline-grid size-5 shrink-0 place-items-center overflow-hidden rounded-full bg-zinc-800 text-[9px] font-semibold text-zinc-400 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/item:scale-105">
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
                  <span className="min-w-0 flex-1 truncate font-medium text-zinc-200 transition-[color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/item:translate-x-[1.5px] group-hover/item:text-white">
                    {p.name}
                  </span>
                  <span className="mono text-xs font-semibold tabular-nums text-white">
                    {p.value}
                  </span>
                </Link>
                <div className="mt-1.5 ml-5 flex items-center gap-2">
                  <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 bottom-0 left-1/2 z-10 w-px bg-white/20"
                    />
                    <div
                      className={`h-full rounded-full transition-[width,filter] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/item:brightness-125 motion-reduce:transition-none ${
                        i === 0
                          ? "bg-gradient-to-r from-[#f59e0b] to-[#fbbf24]"
                          : "bg-zinc-400/80"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span
                    className={`mono w-[42px] shrink-0 text-right text-[10px] leading-none tabular-nums ${
                      i === 0 && !leaderTied
                        ? "font-medium text-[#fcd34d]/90"
                        : "text-zinc-400"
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
          className="mono mt-2 mr-[50px] ml-5 flex items-center justify-between text-[10px] leading-none text-zinc-500"
        >
          <span>{active.scaleLabels[0]}</span>
          <span>{active.scaleLabels[1]}</span>
          <span>{active.scaleLabels[2]}</span>
        </div>
      </div>
    </div>
  );
}
