import Link from "@/components/ui/link";
import type { EventData } from "./load-event";
import type { CalendarEvent } from "@/lib/pba/calendar";
import type { RawRankingRow } from "@/lib/pba/types";
import { cleanPlayerName, grouped, wonCompact } from "@/lib/format";
import { Trophy } from "lucide-react";
import { NationPlate, TeamLogo } from "@/components/ui/media";
import { EmptyState, Panel, RankBadge } from "@/components/ui/primitives";
import { StandingsTable } from "@/components/domain/standings-table";

export function EventStandingsPanel({
  rows,
  event,
}: {
  rows: RawRankingRow[];
  event: CalendarEvent;
}) {
  if (rows.length === 0) {
    return (
      <Panel title="Tournament Results">
        <EmptyState
          className="border-0"
          title={event.status === "upcoming" ? "No results yet" : "Results table not published"}
          description={
            event.status === "upcoming"
              ? "Prize and ranking-point standings appear here once the tournament finishes."
              : "The association did not publish a standalone prize table for this stop."
          }
        />
      </Panel>
    );
  }
  const hasPrize = rows.some((r) => Number(r.Prize) > 0);
  const hasPoints = rows.some((r) => Number(r.RankingPoint) > 0);
  const truncated = rows.length > 64;

  return (
    <Panel
      title="Tournament Results"
      meta={truncated ? `Top 64 of ${rows.length} ranked finishers` : `${rows.length} ranked finishers`}
    >
      <div className="overflow-x-auto">
        <table className="stat-table">
          <thead>
            <tr>
              <th className="w-12 !text-left">#</th>
              <th className="!text-left">Player</th>
              <th className="hidden !text-left sm:table-cell">Nation</th>
              {hasPrize && <th>Prize</th>}
              {hasPoints && <th>Points</th>}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 64).map((row, idx) => {
              const name = cleanPlayerName(row.PlayerNameEN || row.PlayerNameKO);
              return (
                <tr key={`${row.MemCode}-${idx}`}>
                  <td className="!text-left">
                    <RankBadge rank={row.Rank || idx + 1} />
                  </td>
                  <td className="!text-left text-[14px] font-semibold text-foreground">
                    {row.MemCode ? (
                      <Link
                        prefetch={false}
                        href={`/players/${encodeURIComponent(row.MemCode)}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {name}
                      </Link>
                    ) : (
                      name
                    )}
                  </td>
                  <td className="hidden !text-left sm:table-cell">
                    <NationPlate code={row.NationCode} />
                  </td>
                  {hasPrize && (
                    <td className="mono font-semibold text-foreground">
                      {Number(row.Prize) > 0 ? wonCompact(row.Prize) : "—"}
                    </td>
                  )}
                  {hasPoints && (
                    <td className="mono text-muted-foreground">
                      {Number(row.RankingPoint) > 0 ? grouped(row.RankingPoint) : "—"}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {truncated && (
        <p className="border-t border-border/60 px-4 py-2.5 text-xs text-muted-foreground">
          Showing the top 64 finishers of {grouped(rows.length)} ranked entrants.
        </p>
      )}
    </Panel>
  );
}

export function TeamStandingsPanel({
  teamEvent,
  event,
}: {
  teamEvent: EventData["teamEvent"];
  event: CalendarEvent;
}) {
  if (!teamEvent || teamEvent.standings.length === 0) {
    return (
      <Panel title="Round Standings">
        <EmptyState
          className="border-0"
          title={event.status === "upcoming" ? "Standings not open yet" : "No standings published"}
          description="Club standings appear here once fixtures begin in this round."
        />
      </Panel>
    );
  }

  const { standings, seasonCode, round } = teamEvent;
  const roundCode = String(round.라운드코드);
  const leader = standings[0];

  return (
    <Panel
      title={`Round ${round.라운드} Standings`}
      meta={`${standings.length} clubs`}
      action={
        <Link
          href={`/teams?season=${encodeURIComponent(seasonCode)}&round=${encodeURIComponent(roundCode)}`}
          className="inline-flex min-h-[38px] items-center text-xs font-semibold text-[var(--pba)] transition-colors hover:underline sm:min-h-[32px]"
        >
          Full Team League hub →
        </Link>
      }
    >
      {leader && event.status === "completed" && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-secondary/25 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Trophy className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            <TeamLogo src={leader.logo} name={leader.name} size="xs" />
            <div className="min-w-0">
              <p className="font-mono text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
                Round {round.라운드} Winner · Postseason Clinched
              </p>
              <Link
                href={`/teams/${encodeURIComponent(leader.code)}?season=${encodeURIComponent(seasonCode)}&round=${encodeURIComponent(roundCode)}`}
                className="truncate text-sm font-semibold text-foreground hover:underline"
              >
                {leader.name}
              </Link>
            </div>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
            {leader.wins}W–{leader.losses}L · {leader.points} pts
          </span>
        </div>
      )}
      <StandingsTable rows={standings} season={seasonCode} round={roundCode} />
    </Panel>
  );
}
