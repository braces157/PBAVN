import Link from "@/components/ui/link";
import { Radio } from "lucide-react";
import type { LiveMatch } from "@/lib/pba/live";
import { inferActiveLiveSide } from "@/lib/match";
import { RollingNumber } from "@/components/ui/rolling-number";
import { PlayerAvatar, TeamLogo } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { ballsOf, type Ball } from "@/lib/ball";
import { BALL_TONES } from "./match/ball-tones";
import { displaySideName, formatBoutPlayers, BALL_DOT } from "./arena-model";

export function CurrentInningBadge({
  innings,
  currentRun,
  side = 0,
  ball = side === 1 ? "yellow" : "white",
  compact = false,
}: {
  innings: number | null | undefined;
  currentRun?: number | null;
  side?: 0 | 1;
  ball?: Ball;
  compact?: boolean;
}) {
  const innNo = innings != null && innings > 0 ? innings : 1;
  const runSuffix = currentRun != null && currentRun > 0 ? ` +${currentRun}` : "";
  const isRight = side === 1;
  const caretColor = BALL_TONES[ball].caret;
  return (
    <span
      className="mono inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12px] font-bold uppercase tracking-wider text-foreground"
      title={`Currently at the table (Inning ${innNo}${runSuffix})`}
    >
      <svg viewBox="0 0 8 10" className={`h-2.5 w-2 shrink-0 ${caretColor}`} aria-hidden="true">
        {isRight ? <polygon points="8,0 0,5 8,10" /> : <polygon points="0,0 8,5 0,10" />}
      </svg>
      <span className="text-muted-foreground">{compact ? `I${innNo}` : `Inn ${innNo}`}</span>
      {currentRun != null && currentRun > 0 && (
        <span className="font-semibold text-amber-800 dark:text-amber-300">+{currentRun}</span>
      )}
    </span>
  );
}

export function ArenaGrid({ matches, onFocus }: {
  matches: LiveMatch[];
  onFocus: (key: string) => void;
}) {
  return (
    <div className="wrap pt-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="Multi-table live grid">
        {matches.map((m, idx) => {
          const isTeam = Boolean(m.competition);
          const sA = m.sides[0];
          const sB = m.sides[1];
          const balls = ballsOf(m.sides);
          const tones = balls.map((ball) => BALL_TONES[ball]);
          const setA = m.fixtureScore ? m.fixtureScore[0] : sA?.setsWon ?? 0;
          const setB = m.fixtureScore ? m.fixtureScore[1] : sB?.setsWon ?? 0;
          const pA = sA?.points ?? setA;
          const pB = sB?.points ?? setB;
          const gridActiveSide = m.activeSide ?? inferActiveLiveSide(m.sides);
          return (
            <Card key={m.key} className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                  <Radio className="size-3 text-red-500" />
                  {isTeam ? m.venue || "Team Arena" : `Table ${idx + 1}`}
                  {m.latestSet.setNo > 0 ? ` · Set ${m.latestSet.setNo}` : ""}
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onFocus(m.key)}
                    className="inline-flex min-h-[38px] cursor-pointer items-center px-1.5 font-medium text-muted-foreground hover:text-foreground sm:min-h-[28px] sm:px-0"
                  >
                    Focus
                  </button>
                  {m.pstCode && (
                    <Link
                      href={`/matches/${m.pstCode}?live=1`}
                      className="inline-flex min-h-[38px] items-center px-1.5 font-medium text-[var(--pba)] hover:underline sm:min-h-[28px] sm:px-0"
                    >
                      Card →
                    </Link>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 py-5">
                <div className="flex min-w-0 items-center gap-2.5">
                  {isTeam ? (
                    <TeamLogo
                      src={sA?.logo}
                      name={displaySideName(sA?.name, isTeam, "Player 1")}
                      size="sm"
                    />
                  ) : (
                    <PlayerAvatar
                      src={sA?.photo}
                      name={displaySideName(sA?.name, isTeam, "Player 1")}
                      size="sm"
                    />
                  )}
                  <div className="min-w-0">
                    <div className={`flex items-center gap-1.5 text-base font-semibold ${tones[0].text}`}>
                      <span className={`${BALL_DOT} ${tones[0].dot}`} aria-hidden="true" />
                      <span className="truncate">{displaySideName(sA?.name, isTeam, "Player 1")}</span>
                      {gridActiveSide === 0 && (
                        <CurrentInningBadge innings={sA?.innings} currentRun={sA?.currentRun} side={0} ball={balls[0]} compact />
                      )}
                    </div>
                    {isTeam && m.players?.[0] && (
                      <div className="truncate text-[12px] font-medium text-muted-foreground">
                        {formatBoutPlayers(m.players[0])}
                      </div>
                    )}
                    <div className="mono mt-0.5 text-[12px] text-muted-foreground">
                      Sets {setA}
                      {sA?.innings != null && (
                        <>
                          {" · "}
                          {sA.innings}{" "}
                          <abbr title="Innings" className="cursor-help no-underline">
                            inn
                          </abbr>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mono inline-flex items-center gap-2 text-2xl font-bold">
                  <span
                    className={`min-w-[46px] rounded-lg border px-2.5 py-1.5 text-center ${
                      pA > pB
                        ? tones[0].lead
                        : "border-border bg-secondary text-foreground"
                    }`}
                  >
                    <RollingNumber value={pA} />
                  </span>
                  <span
                    className={`min-w-[46px] rounded-lg border px-2.5 py-1.5 text-center ${
                      pB > pA
                        ? tones[1].lead
                        : "border-border bg-secondary text-foreground"
                    }`}
                  >
                    <RollingNumber value={pB} />
                  </span>
                </div>
                <div className="flex min-w-0 items-center justify-end gap-2.5 text-right">
                  <div className="min-w-0">
                    <div className={`flex items-center justify-end gap-1.5 text-base font-semibold ${tones[1].text}`}>
                      {gridActiveSide === 1 && (
                        <CurrentInningBadge innings={sB?.innings} currentRun={sB?.currentRun} side={1} ball={balls[1]} compact />
                      )}
                      <span className="truncate">{displaySideName(sB?.name, isTeam, "Player 2")}</span>
                      <span className={`${BALL_DOT} ${tones[1].dot}`} aria-hidden="true" />
                    </div>
                    {isTeam && m.players?.[1] && (
                      <div className="truncate text-[12px] font-medium text-muted-foreground">
                        {formatBoutPlayers(m.players[1])}
                      </div>
                    )}
                    <div className="mono mt-0.5 text-[12px] text-muted-foreground">
                      Sets {setB}
                      {sB?.innings != null && (
                        <>
                          {" · "}
                          {sB.innings}{" "}
                          <abbr title="Innings" className="cursor-help no-underline">
                            inn
                          </abbr>
                        </>
                      )}
                    </div>
                  </div>
                  {isTeam ? (
                    <TeamLogo
                      src={sB?.logo}
                      name={displaySideName(sB?.name, isTeam, "Player 2")}
                      size="sm"
                    />
                  ) : (
                    <PlayerAvatar
                      src={sB?.photo}
                      name={displaySideName(sB?.name, isTeam, "Player 2")}
                      size="sm"
                    />
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
