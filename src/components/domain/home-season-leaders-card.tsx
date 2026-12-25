"use client";

import Link from "@/components/ui/link";
import { useState } from "react";
import { PlayerAvatar } from "@/components/ui/avatar";
import { cn } from "@/components/ui/primitives";
import { SafeImage } from "@/components/ui/safe-image";
import { flagClass } from "@/lib/flag";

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
  leaders: SeasonLeaderEntry[];
}

/* The three balls of a carom table: yellow, white and red for 1st, 2nd and 3rd. */
const BALL_COLORS = ["#f5c21b", "#f4f1e8", "#d9392f"];

function formatGap(diff: number, unit: SeasonLeaderCategory["unit"]): string {
  const abs = Math.abs(diff);
  if (abs < 1e-6) return "level";
  if (unit === "avg") return `−${abs.toFixed(3)}`;
  if (unit === "pct") return `−${abs.toFixed(1)}%`;
  return `−${Math.round(abs)}`;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/* Flat colour with one hard-edged shade: reads as a ball without gradients or glow. */
function Ball({ index, className }: { index: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("block rounded-full shadow-[inset_-2px_-2px_0_rgba(0,0,0,0.18)]", className)}
      style={{ backgroundColor: BALL_COLORS[index] ?? BALL_COLORS[1] }}
    />
  );
}

/* Rail diamonds as on a real table: 8 spaces along the long sides, 4 along the short ones. */
function Diamonds() {
  const mark = "absolute size-[4px] -translate-x-1/2 -translate-y-1/2 rotate-45 bg-stone-200/80";
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
        <span key={`side-${n}`}>
          <i className={mark} style={{ left: 5, top: `${n * 12.5}%` }} />
          <i className={mark} style={{ left: "calc(100% - 5px)", top: `${n * 12.5}%` }} />
        </span>
      ))}
      {[1, 2, 3].map((n) => (
        <span key={`end-${n}`}>
          <i className={mark} style={{ left: `${n * 25}%`, top: 5 }} />
          <i className={mark} style={{ left: `${n * 25}%`, top: "calc(100% - 5px)" }} />
        </span>
      ))}
    </span>
  );
}

export function HomeSeasonLeadersCard({ categories }: { categories: SeasonLeaderCategory[] }) {
  const [activeKey, setActiveKey] = useState(categories[0]?.key ?? "");
  const [hasSwitched, setHasSwitched] = useState(false);

  const activeIndex = Math.max(
    0,
    categories.findIndex((c) => c.key === activeKey),
  );
  const active = categories[activeIndex] ?? categories[0];
  if (!active) return null;

  const selectCategory = (key: string) => {
    if (key === active.key) return;
    setHasSwitched(true);
    setActiveKey(key);
  };

  const [top, ...chasers] = active.leaders;
  // Players on the same figure share a rank, whatever order the feed lists them in.
  const rankOf = (num: number) => 1 + active.leaders.filter((other) => other.num - num > 1e-6).length;

  return (
    <div className="mb-1 overflow-hidden rounded-xl bg-[#111318] text-white shadow-[0_18px_36px_-24px_rgba(0,0,0,0.9)] ring-1 ring-black/20 dark:ring-white/10">
      <div role="tablist" aria-label="Stat category" className="relative flex px-1.5">
        {categories.map((c) => {
          const on = c.key === active.key;
          return (
            <button
              key={c.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => selectCategory(c.key)}
              className={cn(
                "flex min-h-[40px] flex-1 cursor-pointer items-center justify-center whitespace-nowrap px-1 text-xs font-semibold transition-colors duration-200",
                on ? "text-white" : "text-zinc-400 hover:text-zinc-200",
              )}
            >
              {c.tab}
            </button>
          );
        })}
        <div aria-hidden="true" className="pointer-events-none absolute right-1.5 bottom-0 left-1.5 h-0.5">
          <span
            className="block h-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ width: `${100 / categories.length}%`, transform: `translateX(${activeIndex * 100}%)` }}
          >
            <span className="mx-2 block h-full rounded-full bg-amber-400" />
          </span>
        </div>
      </div>

      {/* Rail, cushion, cloth */}
      <div className="relative bg-[#1d1712] p-[10px]">
        <Diamonds />
        <div className="rounded-[5px] bg-[#0a355f] p-[3px]">
          <div
            className="overflow-hidden rounded-[3px] shadow-[inset_0_2px_10px_rgba(0,0,0,0.35)]"
            style={{ background: "radial-gradient(120% 80% at 50% 15%, #1a6cb5 0%, #0f528f 55%, #0b4074 100%)" }}
          >
            {top && (
              <Link
                prefetch={false}
                href={`/players/${encodeURIComponent(top.code)}`}
                className="group flex items-end gap-2 px-3 pt-4 pb-3 text-white hover:text-white"
              >
                <span
                  key={active.key}
                  className={cn("min-w-0 flex-1", hasSwitched && "home-stage-enter")}
                >
                  <span className="sr-only">1st place. </span>
                  <span className="block text-[13px] font-semibold leading-tight text-amber-200">
                    {active.label}
                  </span>
                  <span className="mono mt-1 block text-[36px] font-bold leading-none tracking-[-0.05em] tabular-nums">
                    {top.value}
                  </span>
                  <span className="mt-1 block text-[12px] leading-tight text-blue-100/85">{active.hint}</span>
                  <span className="mt-3 block text-[14px] font-medium leading-tight text-blue-50">{top.given}</span>
                  <span className="block text-[20px] font-black uppercase leading-tight tracking-tight [overflow-wrap:anywhere] group-hover:text-amber-200">
                    {top.surname}
                  </span>
                </span>

                {/* The leader's card, laid on the cloth */}
                <span className="relative mr-0.5 mb-1.5 shrink-0">
                  <span className="relative block h-[138px] w-[104px] rotate-[4deg] rounded-lg bg-white p-[3px] shadow-[0_14px_24px_-8px_rgba(0,0,0,0.75)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-0 group-hover:scale-[1.03] motion-reduce:transition-none">
                    <span className="relative block h-full w-full overflow-hidden rounded-[5px] bg-[#eceff4]">
                      {/* One portrait per category, stacked, so switching tabs never shows a blank card. */}
                      {categories.map((c) => {
                        const leader = c.leaders[0];
                        if (!leader) return null;
                        const fallback = (
                          <span className="absolute inset-0 grid place-items-center text-3xl font-black text-zinc-500">
                            {initialsOf(leader.name)}
                          </span>
                        );
                        return (
                          <span
                            key={c.key}
                            className={cn(
                              "absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none",
                              c.key === active.key ? "opacity-100" : "opacity-0",
                            )}
                          >
                            <SafeImage
                              src={leader.photo}
                              alt=""
                              loading="lazy"
                              className="absolute inset-0 h-full w-full object-cover object-top"
                              fallback={fallback}
                            />
                          </span>
                        );
                      })}
                    </span>
                  </span>
                  {top.nation && (
                    <span aria-hidden="true" className="absolute -top-0.5 -left-1.5 flex rounded-[2px] shadow-[0_2px_4px_rgba(0,0,0,0.35)]">
                      <i className={flagClass(top.nation)} />
                    </span>
                  )}
                  <Ball index={0} className="absolute -right-2 -bottom-2 size-5" />
                </span>
              </Link>
            )}

            <ol className="min-h-[104px] border-t border-dashed border-white/25">
              {chasers.map((p, i) => (
                <li key={`${active.key}-${p.code}`}>
                  <Link
                    prefetch={false}
                    href={`/players/${encodeURIComponent(p.code)}`}
                    className="block px-3 pt-2 pb-2 text-white transition-colors duration-150 hover:bg-white/10 hover:text-white"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="mono w-2.5 text-[12px] font-semibold text-blue-100/85">{rankOf(p.num)}</span>
                      <PlayerAvatar src={p.thumb} name={p.name} size="xs" className="border-white/40" />
                      <span className="min-w-0 flex-1 text-[14px] font-medium leading-tight [overflow-wrap:anywhere]">
                        {p.name}
                      </span>
                      <span className="mono text-sm font-semibold tabular-nums">{p.value}</span>
                    </span>
                    {/* The ball's distance along the track is this figure as a share of the leader's. */}
                    <span className="mt-1.5 flex items-center gap-2">
                      <span className="relative h-[18px] flex-1">
                        <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-px bg-white/15" />
                        <span aria-hidden="true" className="absolute top-0 right-0 bottom-0 w-px bg-amber-300/80" />
                        <span className="absolute inset-y-0 right-3.5 left-0">
                          <span
                            className="home-ball-roll relative block h-full"
                            style={{
                              width: `${top && top.num > 0 ? Math.max(0, Math.min(100, (p.num / top.num) * 100)) : 0}%`,
                              animationDelay: `${i * 90}ms`,
                            }}
                          >
                            <span aria-hidden="true" className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-white/55" />
                            <Ball index={i + 1} className="absolute top-0.5 left-full size-3.5" />
                          </span>
                        </span>
                      </span>
                      <span className="mono w-[46px] shrink-0 text-right text-[12px] tabular-nums text-blue-100/85">
                        {formatGap((top?.num ?? p.num) - p.num, active.unit)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
