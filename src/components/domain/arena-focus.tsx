import Link from "next/link";
import { useCallback, useState } from "react";
import { Radio } from "lucide-react";
import type { LiveMatch } from "@/lib/pba/live";
import { inferActiveLiveSide } from "@/lib/match";
import { RollingNumber } from "@/components/ui/rolling-number";
import { PlayerAvatar, TeamLogo } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { LiveArenaAnalytics } from "./live-arena-analytics";
import { displaySideName, formatBoutPlayers, WHITE_BALL_DOT, RED_BALL_DOT } from "./arena-model";
import { CurrentInningBadge } from "./arena-grid";
import { TeamLiveBouts } from "./team-live-bouts";

export function ArenaFocus({ active, activeIdx, eventTitle, refreshKey, manualRefreshTick }: {
  active: LiveMatch;
  activeIdx: number;
  eventTitle: string;
  refreshKey: string;
  manualRefreshTick: number;
}) {
  const [detailBreaker, setDetailBreaker] = useState<{
    pstCode: string;
    setNo: number;
    breaker: number | null;
  } | null>(null);
  const sideA = active.sides[0];
  const sideB = active.sides[1];
  const setsA = active.fixtureScore ? active.fixtureScore[0] : sideA?.setsWon ?? 0;
  const setsB = active.fixtureScore ? active.fixtureScore[1] : sideB?.setsWon ?? 0;
  const ptsA = sideA?.points ?? setsA;
  const ptsB = sideB?.points ?? setsB;

  const activeCircuitLabel =
    active.competition ||
    (active.circuit === "PBA1"
      ? "PBA Tour"
      : active.circuit === "LPBA1"
        ? "LPBA Tour"
        : active.latestSet.target === 15
          ? "PBA Tour"
          : active.latestSet.target === 11
            ? "LPBA Tour"
            : /\bLPBA\b/i.test(eventTitle)
              ? "LPBA Tour"
              : "PBA Tour");
  const h2hHref =
    sideA?.memCode && sideB?.memCode
      ? `/compare?a=${encodeURIComponent(sideA.memCode)}&b=${encodeURIComponent(sideB.memCode)}`
      : null;
  const activeIsTeam = Boolean(active.competition);
  const activeNameA = displaySideName(sideA?.name, activeIsTeam, "Player 1");
  const activeNameB = displaySideName(sideB?.name, activeIsTeam, "Player 2");
  const activeTablePlayers = activeIsTeam ? active.players ?? [] : [];
  const liveSetColNo = active.latestSet.setNo || active.completedSets.length + 1;
  const breakerForActive =
    active.pstCode &&
    detailBreaker?.pstCode === active.pstCode &&
    detailBreaker.setNo === active.latestSet.setNo
      ? detailBreaker.breaker
      : null;
  const activePlayerSide = active.activeSide ?? inferActiveLiveSide(active.sides, breakerForActive);
  const handleBreakerDetected = useCallback(
    (breaker: number | null, setNo: number) => {
      if (!active.pstCode) return;
      setDetailBreaker({ pstCode: active.pstCode, setNo, breaker });
    },
    [active.pstCode],
  );
  return (
    <div className="wrap pt-6">
      <Card className="overflow-hidden" aria-label="Selected live match centre">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
              <Radio className="size-3.5" />
              Live
            </span>
            <span className="text-muted-foreground">/</span>
            <span className="font-semibold text-[var(--pba)]">
              {activeCircuitLabel}
            </span>
            <span className="text-xs text-muted-foreground">
              {activeIsTeam ? active.venue || "Team Arena" : `Table ${activeIdx + 1}`}
              {active.latestSet.setNo > 0 ? ` · Set ${active.latestSet.setNo}` : ""}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {active.latestSet.target && (
              <span className="mono text-muted-foreground">Race to {active.latestSet.target}</span>
            )}
            {h2hHref && (
              <Link href={h2hHref} className="font-medium text-muted-foreground hover:text-foreground hover:underline">
                Compare H2H
              </Link>
            )}
            {active.pstCode && (
              <Link
                href={`/matches/${active.pstCode}?live=1`}
                className="font-medium text-[var(--pba)] hover:underline"
              >
                Full Scorecard →
              </Link>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 items-center gap-5 border-b border-border px-6 py-7 text-center sm:grid-cols-[1fr_auto_1fr] sm:text-left">
          <div className="flex min-w-0 items-center justify-center gap-3.5 sm:justify-start">
            {activeIsTeam ? (
              <TeamLogo src={sideA?.logo} name={activeNameA} size="lg" />
            ) : sideA?.memCode ? (
              <Link
                prefetch={false}
                href={`/players/${encodeURIComponent(sideA.memCode)}`}
                aria-hidden="true"
                tabIndex={-1}
                className="shrink-0 rounded-full transition-transform duration-200 hover:scale-105"
              >
              <PlayerAvatar
                src={sideA.photo}
                name={activeNameA}
                size="lg"
                className={activePlayerSide === 0 ? "ring-2 ring-zinc-900 dark:ring-zinc-100" : undefined}
              />
              </Link>
            ) : (
              <PlayerAvatar
                src={sideA?.photo}
                name={activeNameA}
                size="lg"
                className={activePlayerSide === 0 ? "ring-2 ring-zinc-900 dark:ring-zinc-100" : undefined}
              />
            )}
            <div className="flex min-w-0 flex-col items-start gap-1">
              <div className="flex max-w-full flex-wrap items-center gap-2">
                <h2 className="flex max-w-full items-center gap-2 text-xl font-semibold tracking-tight text-zinc-900 sm:text-2xl dark:text-zinc-100">
                  <span className={WHITE_BALL_DOT} title="White cue ball" aria-hidden="true" />
                  {sideA?.memCode ? (
                    <Link
                      prefetch={false}
                      href={`/players/${encodeURIComponent(sideA.memCode)}`}
                      className="truncate transition-colors hover:text-[var(--pba)] hover:underline"
                    >
                      {activeNameA}
                    </Link>
                  ) : (
                    <span className="truncate">{activeNameA}</span>
                  )}
                </h2>
                {activePlayerSide === 0 && (
                  <CurrentInningBadge innings={sideA?.innings} currentRun={sideA?.currentRun} side={0} />
                )}
              </div>
              {activeTablePlayers[0] && (
                <span className="text-xs font-medium text-foreground/85">
                  On table: {formatBoutPlayers(activeTablePlayers[0])}
                </span>
              )}
              <span className="mono text-xs text-muted-foreground">
                Sets won: <strong className="text-foreground">{setsA}</strong>
                {sideA?.innings != null && (
                  <>
                    {" · "}
                    {sideA.innings}{" "}
                    <abbr title="Innings" className="cursor-help no-underline">
                      inn
                    </abbr>
                  </>
                )}
                {sideA?.average != null && (
                  <>
                    {" · "}
                    <abbr title="Points per inning (Average)" className="cursor-help no-underline">
                      AVG
                    </abbr>{" "}
                    {sideA.average.toFixed(3)}
                  </>
                )}
                {sideA?.highRun != null && (
                  <>
                    {" · "}
                    <abbr title="Highest consecutive scoring run" className="cursor-help no-underline">
                      HR
                    </abbr>{" "}
                    {sideA.highRun}
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <div className="mono inline-flex items-center gap-3 text-4xl font-semibold sm:text-5xl" aria-live="polite">
              <span
                className={`min-w-[66px] rounded-xl border px-4 py-2 text-center ${
                  ptsA > ptsB
                    ? "border-zinc-400 bg-zinc-900 text-white dark:border-white/40 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border-border bg-secondary text-foreground"
                }`}
              >
                <RollingNumber value={ptsA} />
              </span>
              <span
                className={`min-w-[66px] rounded-xl border px-4 py-2 text-center ${
                  ptsB > ptsA
                    ? "border-red-500/50 bg-red-600/15 text-red-700 dark:bg-red-500/20 dark:text-red-400"
                    : "border-border bg-secondary text-foreground"
                }`}
              >
                <RollingNumber value={ptsB} />
              </span>
            </div>
            <span className="mono text-xs font-medium text-muted-foreground">
              {active.latestSet.setNo > 0 ? `Set ${active.latestSet.setNo}: ${ptsA}–${ptsB}` : `Pts: ${ptsA}–${ptsB}`}
              {" | "}
              Sets: {setsA}–{setsB}
            </span>
          </div>

          <div className="flex min-w-0 items-center justify-center gap-3.5 sm:flex-row-reverse sm:justify-start">
            {activeIsTeam ? (
              <TeamLogo src={sideB?.logo} name={activeNameB} size="lg" />
            ) : sideB?.memCode ? (
              <Link
                prefetch={false}
                href={`/players/${encodeURIComponent(sideB.memCode)}`}
                aria-hidden="true"
                tabIndex={-1}
                className="shrink-0 rounded-full transition-transform duration-200 hover:scale-105"
              >
                <PlayerAvatar
                  src={sideB.photo}
                  name={activeNameB}
                  size="lg"
                  className={activePlayerSide === 1 ? "ring-2 ring-red-600 dark:ring-red-400" : undefined}
                />
              </Link>
            ) : (
              <PlayerAvatar
                src={sideB?.photo}
                name={activeNameB}
                size="lg"
                className={activePlayerSide === 1 ? "ring-2 ring-red-600 dark:ring-red-400" : undefined}
              />
            )}
            <div className="flex min-w-0 flex-col items-start gap-1 sm:items-end sm:text-right">
              <div className="flex max-w-full flex-wrap items-center gap-2 sm:justify-end">
                {activePlayerSide === 1 && (
                  <CurrentInningBadge innings={sideB?.innings} currentRun={sideB?.currentRun} side={1} />
                )}
                <h2 className="flex max-w-full items-center gap-2 text-xl font-semibold tracking-tight text-red-700 sm:justify-end sm:text-2xl dark:text-red-400">
                  {sideB?.memCode ? (
                    <Link
                      prefetch={false}
                      href={`/players/${encodeURIComponent(sideB.memCode)}`}
                      className="truncate transition-colors hover:underline"
                    >
                      {activeNameB}
                    </Link>
                  ) : (
                    <span className="truncate">{activeNameB}</span>
                  )}
                  <span className={RED_BALL_DOT} title="Red cue ball" aria-hidden="true" />
                </h2>
              </div>
              {activeTablePlayers[1] && (
                <span className="text-xs font-medium text-foreground/85">
                  On table: {formatBoutPlayers(activeTablePlayers[1])}
                </span>
              )}
              <span className="mono text-xs text-muted-foreground">
                Sets won: <strong className="text-foreground">{setsB}</strong>
                {sideB?.innings != null && (
                  <>
                    {" · "}
                    {sideB.innings}{" "}
                    <abbr title="Innings" className="cursor-help no-underline">
                      inn
                    </abbr>
                  </>
                )}
                {sideB?.average != null && (
                  <>
                    {" · "}
                    <abbr title="Points per inning (Average)" className="cursor-help no-underline">
                      AVG
                    </abbr>{" "}
                    {sideB.average.toFixed(3)}
                  </>
                )}
                {sideB?.highRun != null && (
                  <>
                    {" · "}
                    <abbr title="Highest consecutive scoring run" className="cursor-help no-underline">
                      HR
                    </abbr>{" "}
                    {sideB.highRun}
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto border-b border-border">
          <table className="stat-table">
            <thead>
              <tr>
                <th>{activeIsTeam ? "Club" : "Player"}</th>
                {active.completedSets.map((_, i) => (
                  <th key={i} className="text-right">S{i + 1}</th>
                ))}
                <th className="text-right">S{liveSetColNo}</th>
                <th className="text-right">Sets</th>
                <th className="text-right">
                  <abbr title="Innings" className="cursor-help no-underline">
                    Inn
                  </abbr>
                </th>
              </tr>
            </thead>
            <tbody>
              {[0, 1].map((idx) => {
                const side = active.sides[idx];
                const sets = active.fixtureScore ? active.fixtureScore[idx] : side?.setsWon ?? 0;
                const pts = side?.points ?? 0;
                const label = idx === 0 ? activeNameA : activeNameB;
                const isAtTable = activePlayerSide === idx;
                return (
                  <tr key={idx} className={isAtTable ? "bg-secondary/50" : undefined}>
                    <td
                      className={`font-medium ${
                        idx === 1
                          ? "text-red-700 dark:text-red-400"
                          : "text-zinc-900 dark:text-zinc-100"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={idx === 1 ? RED_BALL_DOT : WHITE_BALL_DOT}
                          aria-hidden="true"
                        />
                        {side?.memCode ? (
                          <Link
                            prefetch={false}
                            href={`/players/${encodeURIComponent(side.memCode)}`}
                            className="transition-colors hover:underline"
                          >
                            {label}
                          </Link>
                        ) : (
                          label
                        )}
                        {isAtTable && (
                          <CurrentInningBadge
                            innings={side?.innings}
                            currentRun={side?.currentRun}
                            side={idx === 1 ? 1 : 0}
                            compact
                          />
                        )}
                      </span>
                    </td>
                    {active.completedSets.map((pair, sIdx) => (
                      <td key={sIdx} className="mono text-right">{pair[idx] ?? "—"}</td>
                    ))}
                    <td
                      className={`mono text-right font-semibold ${
                        idx === 1
                          ? "text-red-700 dark:text-red-400"
                          : "text-zinc-900 dark:text-zinc-100"
                      }`}
                    >
                      {pts}
                    </td>
                    <td className="mono text-right font-semibold">{sets}</td>
                    <td className="mono text-right text-muted-foreground">{side?.innings ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {activeIsTeam && active.bouts && active.bouts.length > 0 ? (
          <TeamLiveBouts
            bouts={active.bouts}
            homeClub={activeNameA}
            awayClub={activeNameB}
          />
        ) : (
          <LiveArenaAnalytics
            pstCode={active.pstCode}
            playerNames={[activeNameA, activeNameB]}
            refreshKey={refreshKey}
            freshTick={manualRefreshTick}
            onBreakerDetected={handleBreakerDetected}
          />
        )}
      </Card>
    </div>
  );
}
