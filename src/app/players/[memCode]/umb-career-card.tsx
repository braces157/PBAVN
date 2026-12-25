import Link from "@/components/ui/link";
import { average, cleanDisplayText, grouped } from "@/lib/format";
import { Panel, TextLink, cn } from "@/components/ui/primitives";
import { findUmbPresenceForPbaPlayer } from "@/lib/umb/service";
import type { UmbMatch, UmbMatchPlayer, UmbPlayerBridge } from "@/lib/umb/types";

function pickUmbSubject(
  match: UmbMatch,
  umbPlayerNo: number | null,
  nameKo: string | null,
  nameEn: string | null,
): { self: UmbMatchPlayer | null; opponent: UmbMatchPlayer | null } {
  const players = match.players ?? [];
  if (players.length === 0) return { self: null, opponent: null };

  let selfIdx = -1;
  if (umbPlayerNo !== null) {
    selfIdx = players.findIndex((p) => p.playerNo === umbPlayerNo);
  }
  if (selfIdx < 0 && nameKo) {
    const targetKo = nameKo.replace(/\s+/g, "").trim();
    if (targetKo) {
      selfIdx = players.findIndex((p) => p.nameKo.replace(/\s+/g, "").trim() === targetKo);
    }
  }
  if (selfIdx < 0 && nameEn) {
    const tokens = nameEn
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      selfIdx = players.findIndex((p) => {
        const hay = `${p.nameEn} ${p.nick}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      });
    }
  }

  const self = selfIdx >= 0 ? players[selfIdx] : players[0];
  const opponent = players.find((p) => p !== self) ?? null;
  return { self, opponent };
}

function umbResultBadge(result: UmbMatchPlayer["result"]): { label: string; className: string } | null {
  if (result === "WIN") {
    return {
      label: "W",
      className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    };
  }
  if (result === "LOSE") {
    return {
      label: "L",
      className: "bg-rose-500/15 text-rose-700 dark:text-rose-400",
    };
  }
  if (result === "DRAW") {
    return {
      label: "D",
      className: "bg-secondary text-muted-foreground",
    };
  }
  return null;
}

export async function UmbCareerCard({
  nameKo,
  nameEn,
  nation,
}: {
  nameKo: string | null;
  nameEn: string | null;
  nation: string | null;
}) {
  let presence: UmbPlayerBridge | null = null;
  try {
    presence = await findUmbPresenceForPbaPlayer({ nameKo, nameEn, nation });
  } catch {
    return null;
  }
  if (!presence) return null;

  const { umbRanking, umbPlayerNo, recentMatches } = presence;
  if (!umbRanking && recentMatches.length === 0 && !umbPlayerNo) return null;

  const visibleMatches = recentMatches.slice(0, 5);
  const latestGameNo = visibleMatches.find((m) => m.gameNo > 0)?.gameNo ?? null;

  return (
    <Panel
      id="umb-career"
      className="scroll-mt-24"
      title="UMB 3-Cushion Career"
      meta={
        umbRanking
          ? `#${grouped(umbRanking.pos)}`
          : recentMatches.length > 0
            ? `${recentMatches.length} recent`
            : "Archive"
      }
    >
      {umbRanking && (
        <div className="grid grid-cols-2 divide-x divide-border/60">
          <div className="px-4 py-3.5">
            <p className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
              World rank
            </p>
            <p className="mt-1 font-mono text-xl font-semibold leading-none tabular-nums text-foreground">
              #{grouped(umbRanking.pos)}
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground">
              UMB · {umbRanking.federation || "WorldPlayers"}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
              Ranking pts
            </p>
            <p className="mt-1 font-mono text-xl font-semibold leading-none tabular-nums text-foreground">
              {grouped(umbRanking.points)}
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground">WorldPlayers</p>
          </div>
        </div>
      )}

      {visibleMatches.length > 0 && (
        <ul className={cn("divide-y divide-border/60", umbRanking && "border-t border-border/60")}>
          {visibleMatches.map((match) => {
            const { self, opponent } = pickUmbSubject(match, umbPlayerNo, nameKo, nameEn);
            const badge = self ? umbResultBadge(self.result) : null;
            const statusUpper = match.status.toUpperCase();
            const isFinished = statusUpper === "FINISHED";
            const isPlaying = statusUpper === "PLAYING";
            const isUnplayed =
              !isFinished &&
              !isPlaying &&
              (!self || (self.score === 0 && self.innings === 0)) &&
              (!opponent || (opponent.score === 0 && opponent.innings === 0));
            const href =
              !isUnplayed && match.hasRecord && match.matchNo > 0
                ? `/umb/matches/${match.matchNo}`
                : match.gameNo > 0
                  ? `/umb/tournaments/${match.gameNo}`
                  : "/umb";
            const eventTitle =
              cleanDisplayText(match.titleEn || match.titleKo) ||
              (match.gameNo > 0 ? `UMB Event #${match.gameNo}` : "UMB Tournament");
            const rawOppName = opponent
              ? cleanDisplayText(opponent.nick || opponent.nameEn || opponent.nameKo)
              : "";
            const oppLabel = rawOppName || (isUnplayed ? "TBD" : null);
            const hasShootout = Boolean(self && opponent && (self.extScore > 0 || opponent.extScore > 0));
            const scoreLine = isUnplayed
              ? null
              : self && opponent
                ? `${self.score}–${opponent.score}${hasShootout ? ` (${self.extScore}–${opponent.extScore} P)` : ""}`
                : self
                  ? `${self.score}`
                  : "—";

            return (
              <li key={match.matchNo || `${match.gameNo}-${match.datetime}`}>
                <Link
                  href={href}
                  className="block px-4 py-2.5 transition-colors hover:bg-secondary/40 hover:no-underline"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px] text-muted-foreground">
                    <span className="truncate">{eventTitle}</span>
                    {match.stageName && (
                      <span className="mono shrink-0 uppercase">{match.stageName}</span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {badge && (
                        <span
                          className={cn(
                            "mono inline-grid h-4 w-4 shrink-0 place-items-center rounded text-[12px] font-bold",
                            badge.className,
                          )}
                        >
                          {badge.label}
                        </span>
                      )}
                      <span className="truncate text-xs font-medium text-foreground">
                        {oppLabel ? `vs ${oppLabel}` : "UMB match"}
                      </span>
                    </div>
                    <div className="mono flex shrink-0 items-center gap-2 text-xs tabular-nums">
                      {isUnplayed ? (
                        <span className="text-[12px] font-medium text-amber-700 dark:text-amber-400">
                          Upcoming
                        </span>
                      ) : (
                        <>
                          <span className="font-semibold text-foreground">{scoreLine}</span>
                          {self && self.average !== null && self.average > 0 && (
                            <span className="text-[12px] text-muted-foreground">
                              {average(self.average)}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-col gap-1.5 border-t border-border/60 bg-secondary/40 px-4 py-3">
        {umbPlayerNo !== null && umbPlayerNo > 0 && (
          <TextLink href={`/umb/players/${umbPlayerNo}`}>UMB Profile</TextLink>
        )}
        <TextLink href="/umb/rankings">UMB WorldPlayers rankings</TextLink>
        {latestGameNo !== null && (
          <TextLink href={`/umb/tournaments/${latestGameNo}`}>View UMB tournament</TextLink>
        )}
      </div>
    </Panel>
  );
}
