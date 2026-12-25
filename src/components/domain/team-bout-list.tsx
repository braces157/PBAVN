"use client";

import Link from "@/components/ui/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { average, clockLabel, percent, stampDay } from "@/lib/format";
import { Chip, cn } from "@/components/ui/primitives";
import { KickoffTime } from "@/components/site/kickoff-time";
import type { Bout, BoutInnings } from "@/lib/pba/team-matches-parse";

export interface ResolvedBoutPlayer {
  code: string;
  name: string;
  average?: number;
  winRate?: number;
}

interface TeamBoutListProps {
  bouts: Bout[];
  gameNo: string;
  seasonCode: string;
  roundCode: string;
  initialSet: number | null;
  initialInnings: BoutInnings | null;
  homeTeamName?: string;
  awayTeamName?: string;
  /** Keyed by `${sideIndex}:${shortName}` so home and away lookups never collide. */
  playerMap?: Record<string, ResolvedBoutPlayer>;
  /** True once the parent fixture has concluded, so bouts lacking a `tgCode` don't misread as "In play". */
  fixtureFinished?: boolean;
}

function boutDiscipline(setNo: number, isSingles: boolean): string {
  switch (setNo) {
    case 1:
      return isSingles ? "Men's Singles" : "Men's Doubles";
    case 2:
      return isSingles ? "Women's Singles" : "Women's Doubles";
    case 3:
      return "Men's Singles · Ace Set";
    case 4:
      return isSingles ? "Singles" : "Mixed Doubles";
    case 5:
      return "Men's Singles";
    case 6:
      return "Women's Singles";
    case 7:
      return "Men's Singles · Decider";
    default:
      return isSingles ? "Singles" : "Doubles";
  }
}

export function TeamBoutList({
  bouts,
  gameNo,
  seasonCode,
  roundCode,
  initialSet,
  initialInnings,
  homeTeamName,
  awayTeamName,
  playerMap = {},
  fixtureFinished = false,
}: TeamBoutListProps) {
  const initialBout = initialSet !== null ? bouts.find((b) => b.setNo === initialSet) : undefined;
  const [expandedSet, setExpandedSet] = useState<number | null>(initialSet);
  const [cache, setCache] = useState<Record<string, BoutInnings>>(() =>
    initialBout?.tgCode && initialInnings?.rows.length ? { [initialBout.tgCode]: initialInnings } : {},
  );
  const [failedCodes, setFailedCodes] = useState<Record<string, boolean>>({});
  const [loadingCodes, setLoadingCodes] = useState<Record<string, boolean>>({});
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const inFlight = useRef<Map<string, Promise<BoutInnings | null>>>(new Map());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadInnings = useCallback(async (tgCode: string): Promise<BoutInnings | null> => {
    if (Object.prototype.hasOwnProperty.call(cacheRef.current, tgCode)) {
      return cacheRef.current[tgCode] ?? null;
    }
    const existing = inFlight.current.get(tgCode);
    if (existing) return existing;

    const promise = fetch(`/api/team-innings?tgCode=${encodeURIComponent(tgCode)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP_${res.status}`);
        const data = (await res.json()) as { innings?: BoutInnings | null };
        const innings = data.innings ?? null;
        if (mounted.current) {
          if (innings?.rows.length) setCache((prev) => ({ ...prev, [tgCode]: innings }));
          setFailedCodes((prev) => {
            if (!prev[tgCode]) return prev;
            const next = { ...prev };
            delete next[tgCode];
            return next;
          });
        }
        return innings;
      })
      .catch(() => {
        if (mounted.current) {
          setFailedCodes((prev) => ({ ...prev, [tgCode]: true }));
        }
        return null;
      })
      .finally(() => {
        inFlight.current.delete(tgCode);
      });

    inFlight.current.set(tgCode, promise);
    return promise;
  }, []);

  const prefetch = useCallback(
    (tgCode: string | null) => {
      if (!tgCode) return;
      if (Object.prototype.hasOwnProperty.call(cacheRef.current, tgCode)) return;
      void loadInnings(tgCode);
    },
    [loadInnings],
  );

  const syncUrl = useCallback(
    (setNo: number | null) => {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams();
      if (seasonCode) params.set("season", seasonCode);
      if (roundCode) params.set("round", roundCode);
      if (setNo !== null) params.set("set", String(setNo));
      const qs = params.toString();
      const nextUrl = `/teams/matches/${gameNo}${qs ? `?${qs}` : ""}`;
      window.history.replaceState(null, "", nextUrl);
    },
    [gameNo, seasonCode, roundCode],
  );

  const toggleBout = useCallback(
    async (bout: Bout) => {
      if (!bout.tgCode) return;

      if (expandedSet === bout.setNo) {
        setExpandedSet(null);
        syncUrl(null);
        return;
      }

      setExpandedSet(bout.setNo);
      syncUrl(bout.setNo);

      if (!Object.prototype.hasOwnProperty.call(cacheRef.current, bout.tgCode)) {
        const code = bout.tgCode;
        setLoadingCodes((prev) => ({ ...prev, [code]: true }));
        await loadInnings(code);
        if (mounted.current) {
          setLoadingCodes((prev) => {
            if (!prev[code]) return prev;
            const next = { ...prev };
            delete next[code];
            return next;
          });
        }
      }
    },
    [expandedSet, loadInnings, syncUrl],
  );

  const handleCardClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>, bout: Bout) => {
      if (!bout.tgCode) return;
      // Don't hijack clicks on nested player/H2H links or while selecting text to copy.
      const target = e.target as HTMLElement | null;
      if (target?.closest("a, button")) return;
      if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
      void toggleBout(bout);
    },
    [toggleBout],
  );

  return (
    <ul className="mt-5 space-y-3">
      {bouts.map((bout) => {
        const expanded = expandedSet === bout.setNo;
        const tgCode = bout.tgCode;
        const hasLoaded = tgCode ? Object.prototype.hasOwnProperty.call(cache, tgCode) : false;
        const innings = tgCode ? (cache[tgCode] ?? null) : null;
        const failed = tgCode ? Boolean(failedCodes[tgCode]) : false;
        const loading = expanded && Boolean(tgCode && loadingCodes[tgCode]);
        const panelId = `set-${bout.setNo}-innings`;

        const isSingles =
          bout.sides.length === 2 &&
          bout.sides[0].names.length === 1 &&
          bout.sides[1].names.length === 1;
        const homeSingle = isSingles ? playerMap[`0:${bout.sides[0].names[0]}`] : undefined;
        const awaySingle = isSingles ? playerMap[`1:${bout.sides[1].names[0]}`] : undefined;
        const h2hHref =
          homeSingle && awaySingle
            ? `/compare?a=${encodeURIComponent(homeSingle.code)}&b=${encodeURIComponent(awaySingle.code)}`
            : null;

        const homeLabel =
          bout.sides[0]?.names.map((rawName) => playerMap[`0:${rawName}`]?.name ?? rawName).join(" / ") ||
          homeTeamName ||
          "Home";
        const awayLabel =
          bout.sides[1]?.names.map((rawName) => playerMap[`1:${rawName}`]?.name ?? rawName).join(" / ") ||
          awayTeamName ||
          "Away";
        const boutDecided = fixtureFinished || bout.sides.some((side) => side.won);

        const homeTwoPoints = innings
          ? innings.rows.reduce((sum, row) => sum + (row.sides[0]?.twoPoint ?? 0), 0)
          : 0;
        const awayTwoPoints = innings
          ? innings.rows.reduce((sum, row) => sum + (row.sides[1]?.twoPoint ?? 0), 0)
          : 0;

        return (
          <li key={bout.setNo} id={`set-${bout.setNo}`} className="scroll-mt-20">
            <div
              className={cn(
                "overflow-hidden rounded-xl border border-border bg-card transition-colors",
                tgCode && "hover:border-[var(--pba)]/40",
              )}
              onMouseEnter={() => prefetch(tgCode)}
            >
              <div
                onClick={(e) => handleCardClick(e, bout)}
                className={cn(
                  "flex min-h-[44px] flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-secondary/50 px-4 py-2",
                  tgCode && "cursor-pointer",
                )}
              >
                <span className="font-mono text-xs font-semibold uppercase tracking-wide text-foreground">
                  Set {bout.setNo}
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  {boutDiscipline(bout.setNo, isSingles)}
                </span>
                {bout.format && (
                  <Chip tone="neutral" title={`Race to ${bout.format.replace(/^GP/i, "")} points`}>
                    {/^GP(\d+)$/i.test(bout.format) ? `Race to ${bout.format.slice(2)}` : bout.format}
                  </Chip>
                )}
                {bout.playedAt && (() => {
                  const clock = clockLabel(bout.playedAt);
                  const day = stampDay(bout.playedAt);
                  if (clock) {
                    return (
                      <KickoffTime
                        clock={day ? `${day} ${clock}` : clock}
                        date={day}
                        className="tnum font-mono text-[12px] text-muted-foreground"
                      />
                    );
                  }
                  return (
                    <span className="tnum font-mono text-[12px] text-muted-foreground">
                      {bout.playedAt}
                    </span>
                  );
                })()}
                <span className="flex-1" />
                {h2hHref && (
                  <Link
                    href={h2hHref}
                    className="inline-flex min-h-[40px] items-center text-xs font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-[var(--pba)] hover:underline sm:min-h-0"
                  >
                    Compare H2H
                  </Link>
                )}
                {tgCode ? (
                  <button
                    type="button"
                    onClick={() => void toggleBout(bout)}
                    onMouseEnter={() => prefetch(tgCode)}
                    onFocus={() => prefetch(tgCode)}
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    className="inline-flex min-h-[40px] cursor-pointer items-center text-xs font-semibold text-[var(--pba)] underline-offset-2 hover:underline sm:min-h-0"
                  >
                    {expanded ? "Hide innings ↑" : "Innings breakdown →"}
                  </button>
                ) : (
                  <span className="text-xs font-medium text-muted-foreground">
                    {boutDecided ? "No inning sheet" : "In play"}
                  </span>
                )}
              </div>

              <div
                onClick={(e) => handleCardClick(e, bout)}
                className={cn("min-h-[44px] space-y-2 p-4", tgCode && "cursor-pointer")}
              >
                {bout.sides.map((side, index) => {
                  const clubLabel = index === 0 ? homeTeamName : awayTeamName;
                  return (
                    <div
                      key={`${bout.setNo}-${index}`}
                      className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5"
                    >
                      <span
                        className={cn(
                          "w-5 shrink-0 text-center font-mono text-[12px] font-bold",
                          side.won ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground",
                        )}
                      >
                        {side.won ? "W" : ""}
                      </span>
                      <span
                        className={cn(
                          "min-w-0 flex-1 text-[14px]",
                          side.won ? "font-semibold text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {side.names.map((rawName, nameIndex) => {
                          const resolved = playerMap[`${index}:${rawName}`];
                          const tooltip = resolved
                            ? `${resolved.name}${resolved.average ? ` · AVG ${average(resolved.average)}` : ""}${resolved.winRate ? ` · ${percent(resolved.winRate, 0)} win` : ""}`
                            : undefined;
                          return (
                            <span key={`${rawName}-${nameIndex}`}>
                              {nameIndex > 0 && <span className="mx-1 text-muted-foreground">/</span>}
                              {resolved ? (
                                <Link
                                  prefetch={false}
                                  href={`/players/${encodeURIComponent(resolved.code)}`}
                                  title={tooltip}
                                  className="underline-offset-2 transition-colors hover:text-[var(--pba)] hover:underline"
                                >
                                  {resolved.name}
                                </Link>
                              ) : (
                                rawName
                              )}
                            </span>
                          );
                        })}
                        {clubLabel && (
                          <span className="ml-2 hidden text-[12px] font-normal text-muted-foreground sm:inline">
                            {clubLabel}
                          </span>
                        )}
                      </span>
                      <span className="tnum font-mono text-[14px] font-semibold text-foreground">
                        {side.points ?? "—"}P / {side.innings ?? "—"}
                      </span>
                      <span className="tnum w-14 text-right font-mono text-xs text-muted-foreground">
                        {average(side.average)}
                      </span>
                      <span className="tnum w-12 text-right font-mono text-xs text-muted-foreground">
                        HR {side.highRun ?? "—"}
                      </span>
                    </div>
                  );
                })}
              </div>

              {expanded && (
                <div id={panelId}>
                  {loading ? (
                    <div
                      role="status"
                      aria-live="polite"
                      className="border-t border-border px-4 py-3 text-xs text-muted-foreground"
                    >
                      Loading innings…
                    </div>
                  ) : failed && !hasLoaded ? (
                    <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                      <span>Could not load per-inning detail.</span>
                      {tgCode && (
                        <button
                          type="button"
                          onClick={async () => {
                            setLoadingCodes((prev) => ({ ...prev, [tgCode]: true }));
                            await loadInnings(tgCode);
                            if (mounted.current) {
                              setLoadingCodes((prev) => {
                                const next = { ...prev };
                                delete next[tgCode];
                                return next;
                              });
                            }
                          }}
                          className="inline-flex min-h-[40px] cursor-pointer items-center rounded-md border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-accent sm:min-h-0"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  ) : innings && innings.rows.length > 0 ? (
                    <div className="border-t border-border">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-2 text-xs text-muted-foreground">
                        <span className="tnum">
                          <strong className="font-semibold text-foreground">{innings.rows.length}</strong> innings recorded
                        </span>
                        <span className="tnum">
                          Bank shots (2P):{" "}
                          <strong className="font-semibold text-[var(--pba)]">{homeTwoPoints}</strong> –{" "}
                          <strong className="font-semibold text-amber-700 dark:text-amber-400">{awayTwoPoints}</strong>
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="stat-table">
                          <thead>
                            <tr>
                              <th scope="col">Inn</th>
                              <th scope="col" className="!text-left">{homeLabel} (1P/2P)</th>
                              <th scope="col">Score</th>
                              <th scope="col">Total</th>
                              <th scope="col" className="!text-left">{awayLabel} (1P/2P)</th>
                              <th scope="col">Score</th>
                              <th scope="col">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {innings.rows.map((row) => {
                              const [home, away] = row.sides;
                              return (
                                <tr key={row.inning}>
                                  <td className="tnum font-semibold text-foreground">{row.inning}</td>
                                  <td className="!text-left tnum text-muted-foreground">
                                    {home ? `${home.onePoint}/${home.twoPoint}` : "—"}
                                  </td>
                                  <td className="tnum text-muted-foreground">{home?.score ?? "—"}</td>
                                  <td className="tnum font-bold text-[var(--pba)]">
                                    {home?.total ?? "—"}
                                  </td>
                                  <td className="!text-left tnum text-muted-foreground">
                                    {away ? `${away.onePoint}/${away.twoPoint}` : "—"}
                                  </td>
                                  <td className="tnum text-muted-foreground">{away?.score ?? "—"}</td>
                                  <td className="tnum font-bold text-amber-700 dark:text-amber-400">
                                    {away?.total ?? "—"}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <p className="border-t border-border bg-secondary/20 px-4 py-2 text-[12px] text-muted-foreground">
                        1P/2P = single-point / bank-shot conversions; Score = points in inning; Total = cumulative score.
                      </p>
                    </div>
                  ) : (
                    <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
                      Per-inning detail publishes once the bout completes.
                    </p>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
