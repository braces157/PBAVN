"use client";

import Link from "next/link";
import { useState } from "react";
import { flagClass, normalizeNationCode } from "@/lib/flag";
import { formatPlayerName, splitPlayerName } from "@/lib/format";
import { SafeImage } from "@/components/ui/safe-image";
import { FollowButton } from "@/components/ui/follow-button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { HomeRankItem } from "./home-types";

type RankTab = "pba" | "lpba" | "prize";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
  const rows = tab === "lpba" ? lpba : tab === "prize" ? prize : pba;
  const fullHref =
    tab === "lpba"
      ? "/rankings?league=LPBA1"
      : tab === "prize"
        ? "/rankings?metric=prize"
        : "/rankings?league=PBA1&metric=point";
  const unitLabel = tab === "prize" ? "prize" : "pts";
  const kickerLabel =
    tab === "lpba" ? "LPBA No. 1" : tab === "prize" ? "Prize Leader" : "PBA No. 1";
  const topBarAccent =
    tab === "lpba"
      ? "from-pink-500/90 via-pink-500/40 to-transparent"
      : tab === "prize"
        ? "from-amber-400/90 via-amber-400/40 to-transparent"
        : "from-blue-500/90 via-blue-500/40 to-transparent";
  const kickerColor =
    tab === "lpba"
      ? "text-pink-600"
      : tab === "prize"
        ? "text-amber-700"
        : "text-blue-600";
  const leader = rows[0] ?? null;
  const leaderName = leader ? formatPlayerName(leader.name) : "";
  const leaderParts = splitPlayerName(leaderName);
  const rest = rows.slice(1, 8);

  return (
    <section aria-label="World tour rankings">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">World Rankings</h2>

        <Tabs value={tab} onValueChange={(v) => setTab(v as RankTab)}>
          <TabsList className="h-7 p-0.5">
            <TabsTrigger value="pba" className="h-6 px-2 text-[11px]">
              PBA
            </TabsTrigger>
            <TabsTrigger value="lpba" className="h-6 px-2 text-[11px]">
              LPBA
            </TabsTrigger>
            <TabsTrigger value="prize" className="h-6 px-2 text-[11px]">
              Prize
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {leader ? (
        <>
          {/* Full-bleed Studio Cutout No. 1 Athlete Card (mix-blend-multiply dissolves white studio bg) */}
          <div className="group relative mb-3 overflow-hidden rounded-xl border border-zinc-300/80 bg-gradient-to-br from-[#f6f7f9] via-[#edf0f5] to-[#e2e6ee] px-4 py-3.5 text-zinc-950 shadow-sm dark:border-zinc-700/70 dark:from-[#e7eaef] dark:via-[#dfe3ea] dark:to-[#cfd6e2]">
            <span
              className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${topBarAccent}`}
              aria-hidden="true"
            />
            <span
              className="mono pointer-events-none absolute -bottom-4 left-2 select-none text-[92px] font-bold leading-none tracking-tighter text-zinc-950/[0.06]"
              aria-hidden="true"
            >
              01
            </span>

            {/* Full-bleed cutout player portrait bleeding cleanly to bottom-right */}
            {leader.photo && (
              <Link
                href={`/players/${encodeURIComponent(leader.code)}`}
                aria-label={leaderName}
                className="pointer-events-auto absolute right-0 bottom-0 z-10 h-[142px] w-[132px] overflow-hidden"
              >
                <SafeImage
                  src={leader.photo}
                  alt={leaderName}
                  loading="eager"
                  className="h-full w-full origin-bottom scale-[1.08] object-cover object-top mix-blend-multiply transition-transform duration-300 group-hover:scale-[1.12]"
                  fallback={null}
                />
              </Link>
            )}

            <div className="relative z-20 flex min-h-[118px] max-w-[62%] flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em]">
                  <span className={kickerColor}>{kickerLabel}</span>
                  {leader.nation && (
                    <>
                      <span className="text-zinc-400">·</span>
                      <i className={flagClass(leader.nation)} aria-hidden="true" />
                      <span className="mono text-zinc-600">{normalizeNationCode(leader.nation)}</span>
                    </>
                  )}
                </div>

                <Link
                  href={`/players/${encodeURIComponent(leader.code)}`}
                  title={leaderName}
                  className="mt-2 block min-w-0"
                >
                  {leaderParts.given && (
                    <span className="block truncate text-xs font-medium text-zinc-600">
                      {leaderParts.given}
                    </span>
                  )}
                  <span className="block truncate text-[22px] font-extrabold uppercase leading-none tracking-[-0.01em] text-zinc-950 transition-colors group-hover:text-zinc-700">
                    {leaderParts.surname}
                  </span>
                </Link>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <div>
                  <div className="mono text-[22px] font-bold leading-none tracking-tight text-zinc-950">
                    {leader.value}
                  </div>
                  <div className="mono mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                    {unitLabel}
                  </div>
                </div>

                <FollowButton
                  compact
                  className="shrink-0 text-zinc-500 hover:bg-zinc-950/10 hover:text-zinc-950"
                  player={{
                    code: leader.code,
                    name: leaderName,
                    circuit: leader.circuit,
                    nation: normalizeNationCode(leader.nation),
                  }}
                />
              </div>
            </div>
          </div>

          <ul className="divide-y divide-border/80">
            {rest.map((row) => {
              const displayName = formatPlayerName(row.name);
              return (
                <li
                  key={`${tab}-${row.code}-${row.rank}`}
                  className="grid grid-cols-[18px_minmax(0,1fr)_auto_auto] items-center gap-2 px-1 py-2 transition-colors hover:bg-accent/40"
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
                    title={displayName}
                    className="group flex min-w-0 items-center gap-2"
                  >
                    <span className="relative inline-grid size-6 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-[10px] font-semibold text-muted-foreground">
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
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground group-hover:underline">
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
          className="font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Full standings →
        </Link>
      </div>
    </section>
  );
}
