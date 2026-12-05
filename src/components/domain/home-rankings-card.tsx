"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { flagClass, normalizeNationCode } from "@/lib/flag";
import { formatPlayerName, splitPlayerName } from "@/lib/format";
import { useHomeCycle } from "@/lib/home-cycle";
import { SafeImage } from "@/components/ui/safe-image";
import { FollowButton } from "@/components/ui/follow-button";
import type { HomeRankItem } from "./home-types";

type RankTab = "pba" | "lpba" | "prize";

const TAB_META: { key: RankTab; label: string }[] = [
  { key: "pba", label: "PBA" },
  { key: "lpba", label: "LPBA" },
  { key: "prize", label: "Prize" },
];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const ACCENTS: Record<RankTab, { base: string; soft: string; label: string }> = {
  pba: { base: "#2563eb", soft: "#93c5fd", label: "PBA" },
  lpba: { base: "#db2777", soft: "#f9a8d4", label: "LPBA" },
  prize: { base: "#f59e0b", soft: "#fcd34d", label: "Prize money" },
};

// Studio panel and accent stripe share the same slanted edge (broadcast lower-third cut).
const PANEL_CLIP = "polygon(30% 0, 100% 0, 100% 100%, 10% 100%)";
const STRIPE_CLIP = "polygon(22% 0, 28% 0, 8% 100%, 2% 100%)";

export function HomeRankingsCard({
  pba,
  lpba,
  prize,
}: {
  pba: HomeRankItem[];
  lpba: HomeRankItem[];
  prize: HomeRankItem[];
}) {
  const [tab, setTab] = useState<RankTab>("pba");
  const [hasSwitched, setHasSwitched] = useState(false);

  const byTab = useMemo<Record<RankTab, HomeRankItem[]>>(
    () => ({ pba, lpba, prize }),
    [pba, lpba, prize],
  );

  const cycleTabs = useMemo(
    () => TAB_META.map((t) => t.key).filter((key) => byTab[key].length > 0),
    [byTab],
  );

  const advance = useCallback(() => {
    if (cycleTabs.length <= 1) return;
    setHasSwitched(true);
    setTab((cur) => {
      const idx = cycleTabs.indexOf(cur);
      return cycleTabs[(idx + 1) % cycleTabs.length];
    });
  }, [cycleTabs]);

  const { handlers, notifyManual } = useHomeCycle({
    id: "home-rankings",
    slot: 1,
    enabled: cycleTabs.length > 1,
    onAdvance: advance,
  });

  const selectTab = (next: RankTab) => {
    if (next === tab) return;
    notifyManual();
    setHasSwitched(true);
    setTab(next);
  };

  const activeTabIdx = TAB_META.findIndex((t) => t.key === tab);
  const rows = byTab[tab];
  const fullHref =
    tab === "lpba"
      ? "/rankings?league=LPBA1"
      : tab === "prize"
        ? "/rankings?metric=prize"
        : "/rankings?league=PBA1&metric=point";
  const unitLabel = tab === "prize" ? "" : "pts";
  const accent = ACCENTS[tab];
  const leader = rows[0] ?? null;
  const leaderName = leader ? formatPlayerName(leader.name) : "";
  const leaderParts = splitPlayerName(leaderName);
  const rest = rows.slice(1, 8);
  const runnerUpFull = rows[1] ? formatPlayerName(rows[1].name) : "";
  const runnerUp = runnerUpFull ? splitPlayerName(runnerUpFull).surname : "";
  // Points gap to #2 (only for plain grouped numbers like "244,000").
  const toNum = (v: string | undefined) =>
    v && /^[\d,]+$/.test(v.trim()) ? Number(v.replace(/,/g, "")) : null;
  const leadNum = toNum(leader?.value);
  const secondNum = toNum(rows[1]?.value);
  const leadGap =
    leadNum !== null && secondNum !== null && leadNum > secondNum
      ? (leadNum - secondNum).toLocaleString("en-US")
      : null;
  const leaderHref = leader ? `/players/${encodeURIComponent(leader.code)}` : "#";

  return (
    <section aria-label="World tour rankings" {...handlers}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">World Rankings</h2>

        <div
          role="tablist"
          aria-label="Ranking board"
          className="relative inline-grid grid-cols-3 items-center rounded-lg bg-secondary p-0.5 text-muted-foreground"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-md bg-card shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{
              width: "calc((100% - 4px) / 3)",
              transform: `translateX(${Math.max(0, activeTabIdx) * 100}%)`,
            }}
          />
          {TAB_META.map((item) => {
            const on = item.key === tab;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => selectTab(item.key)}
                className={`relative z-10 inline-flex min-h-[38px] cursor-pointer items-center justify-center whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors duration-200 sm:min-h-[32px] sm:px-2 sm:text-[11px] ${
                  on ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {leader ? (
        <>
          {/* Persistent broadcast stage: crossfades studio tint, accent stripe, and cutout portraits */}
          <div className="group relative mb-3 h-[188px] overflow-hidden rounded-xl bg-[#0a0c11] text-white shadow-[0_20px_44px_-26px_rgba(0,0,0,0.9)] ring-1 ring-white/10 transition-shadow duration-300 hover:shadow-[0_24px_52px_-24px_rgba(0,0,0,0.95)] hover:ring-white/25">
            {TAB_META.map(({ key }) => (
              <div
                key={`glow-${key}`}
                className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  tab === key ? "opacity-85 group-hover:opacity-100" : "opacity-0"
                }`}
                style={{
                  background: `radial-gradient(110% 90% at 0% 100%, ${ACCENTS[key].base}78 0%, transparent 62%)`,
                }}
                aria-hidden="true"
              />
            ))}

            <div className="absolute inset-y-0 right-0 w-[58%]">
              <div
                className="absolute inset-0 transition-[background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                style={{ clipPath: STRIPE_CLIP, backgroundColor: accent.base }}
                aria-hidden="true"
              />
              <Link
                href={leaderHref}
                aria-label={leaderName}
                tabIndex={-1}
                className="absolute inset-0 isolate block"
                style={{
                  clipPath: PANEL_CLIP,
                  background:
                    "radial-gradient(75% 70% at 62% 30%, #ffffff 0%, #eceff4 55%, #cdd4de 100%)",
                }}
              >
                {TAB_META.map(({ key }) => {
                  const tabLeader = byTab[key][0];
                  if (!tabLeader) return null;
                  const on = key === tab;
                  const portraitFallback = (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 bottom-0 grid h-[184px] w-[144px] place-items-center pl-6 text-4xl font-black tracking-tight text-zinc-600 select-none"
                    >
                      {initialsOf(formatPlayerName(tabLeader.name))}
                    </span>
                  );
                  return (
                    <div
                      key={`portrait-${key}-${tabLeader.code}`}
                      className={`absolute inset-0 transition-[opacity,transform] duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        on
                          ? "opacity-100 translate-x-0 scale-100"
                          : "pointer-events-none opacity-0 translate-x-2.5 scale-[0.985]"
                      }`}
                    >
                      {tabLeader.photo ? (
                        <SafeImage
                          src={tabLeader.photo}
                          alt=""
                          loading="eager"
                          className="absolute right-0 bottom-0 h-[184px] w-[164px] origin-bottom object-cover object-top mix-blend-multiply transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:scale-[1.045] motion-reduce:transition-none"
                          fallback={portraitFallback}
                        />
                      ) : (
                        portraitFallback
                      )}
                    </div>
                  );
                })}
              </Link>
            </div>

            <FollowButton
              compact
              className="absolute top-2 right-2 z-30 bg-black/45 text-white/80 backdrop-blur-sm hover:bg-black/70 hover:text-white"
              player={{
                code: leader.code,
                name: leaderName,
                circuit: leader.circuit,
                nation: normalizeNationCode(leader.nation),
              }}
            />

            <div
              key={tab}
              className={`relative z-20 flex h-full max-w-[54%] flex-col justify-between p-4 ${
                hasSwitched ? "home-stage-enter" : ""
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-bold" style={{ color: accent.soft }}>
                  No.1
                </span>
                <span className="text-zinc-400">{accent.label}</span>
                {leader.nation && (
                  <i className={flagClass(leader.nation)} aria-hidden="true" />
                )}
              </div>

              <Link
                href={leaderHref}
                className="group/name block min-w-0 text-white hover:text-white"
              >
                {leaderParts.given && (
                  <span className="block truncate text-[13px] font-medium text-zinc-300 transition-colors duration-200 group-hover/name:text-zinc-100">
                    {leaderParts.given}
                  </span>
                )}
                <span className="block truncate text-[30px] font-black uppercase leading-[0.95] tracking-[-0.03em] text-white transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/name:translate-x-0.5">
                  {leaderParts.surname}
                </span>
              </Link>

              <div>
                <div className="flex items-baseline gap-1">
                  <span className="mono text-[26px] font-bold leading-none tracking-[-0.03em] tabular-nums">
                    {leader.value}
                  </span>
                  {unitLabel && (
                    <span className="text-xs font-medium text-zinc-400">{unitLabel}</span>
                  )}
                </div>
                {leadGap && runnerUp ? (
                  <div
                    className="mt-1 truncate text-xs text-zinc-400"
                    title={`+${leadGap} clear of ${runnerUpFull}`}
                  >
                    <span className="mono font-semibold" style={{ color: accent.soft }}>
                      +{leadGap}
                    </span>{" "}
                    over {runnerUp}
                  </div>
                ) : (
                  <div className="mt-1 truncate text-xs text-zinc-400">
                    {tab === "prize"
                      ? runnerUp
                        ? `Ahead of ${runnerUp}`
                        : "Season earnings"
                      : "Tour points leader"}
                  </div>
                )}
              </div>
            </div>
          </div>

          <ul className="min-h-[287px] divide-y divide-border/80">
            {rest.map((row, idx) => {
              const displayName = formatPlayerName(row.name);
              return (
                <li
                  key={`${tab}-${row.code}-${row.rank}`}
                  className={`group/row -mx-0.5 grid grid-cols-[18px_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-md px-1.5 py-2 transition-colors duration-150 hover:bg-accent/65 ${
                    hasSwitched ? "home-row-enter" : ""
                  }`}
                  style={hasSwitched ? { animationDelay: `${idx * 18}ms` } : undefined}
                >
                  <span
                    className={`mono text-center text-xs ${
                      row.rank <= 3
                        ? "font-semibold text-foreground"
                        : "font-medium text-muted-foreground"
                    }`}
                  >
                    {row.rank}
                  </span>

                  <Link
                    href={`/players/${encodeURIComponent(row.code)}`}
                    className="flex min-w-0 items-center gap-2 text-foreground hover:text-foreground"
                  >
                    <span className="relative inline-grid size-6 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-[10px] font-semibold text-muted-foreground transition-[transform,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/row:scale-105 group-hover/row:border-foreground/25">
                      <span aria-hidden="true">{initialsOf(displayName)}</span>
                      {row.photo && (
                        <SafeImage
                          src={row.photo}
                          alt=""
                          revealOnLoad
                          className="absolute inset-0 h-full w-full object-cover object-top"
                          fallback={null}
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/row:translate-x-[1.5px]">
                      {displayName}
                    </span>
                  </Link>

                  <FollowButton
                    compact
                    className="shrink-0"
                    player={{
                      code: row.code,
                      name: displayName,
                      circuit: row.circuit,
                      nation: normalizeNationCode(row.nation),
                    }}
                  />

                  <span className="mono text-right text-xs font-semibold text-foreground">
                    {row.value}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <div className="py-6 text-center text-xs text-muted-foreground">
          Rankings temporarily unavailable.
        </div>
      )}

      <div className="mt-2 flex items-center justify-between border-t border-border pt-2.5 text-xs">
        <span className="text-muted-foreground">Star to follow live</span>
        <Link
          href={fullHref}
          className="group/more inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          Full standings
          <span
            aria-hidden="true"
            className="inline-block transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/more:translate-x-0.5"
          >
            →
          </span>
        </Link>
      </div>
    </section>
  );
}
