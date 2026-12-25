import Link from "@/components/ui/link";
import { grouped, percent } from "@/lib/format";
import type { TeamStanding } from "@/lib/normalize";
import { TeamLogo } from "@/components/ui/media";
import { RankBadge, cn } from "@/components/ui/primitives";

export function StandingsTable({
  rows,
  limit,
  className,
  compact = false,
  season,
  round,
  mode = "round",
}: {
  rows: TeamStanding[];
  limit?: number;
  className?: string;
  compact?: boolean;
  season?: string;
  round?: string;
  mode?: "round" | "overall" | "postseason";
}) {
  const visible = typeof limit === "number" ? rows.slice(0, limit) : rows;
  const hasDraws = visible.some((team) => team.draws > 0);
  const linkQuery = new URLSearchParams({
    ...(season ? { season } : {}),
    ...(round ? { round } : {}),
  }).toString();

  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="stat-table">
        <thead>
          <tr>
            <th scope="col" className="!w-10">#</th>
            <th scope="col" className="!text-left">Club</th>
            {!compact && (
              <th scope="col" className="hidden sm:table-cell" title="Matches played">
                P
              </th>
            )}
            <th scope="col" title="Matches won">W</th>
            {!compact && hasDraws && (
              <th scope="col" className="hidden sm:table-cell" title="Matches drawn (legacy 6-set format)">
                D
              </th>
            )}
            <th scope="col" title="Matches lost">L</th>
            <th scope="col" title="Match points: 4–0/1/2 win = 3 pts, 4–3 win = 2 pts, 3–4 loss = 1 pt">
              Pts
            </th>
            {!compact && <th scope="col" className="hidden sm:table-cell" title="Sets won – lost">Sets</th>}
            {!compact && (
              <th scope="col" className="hidden sm:table-cell" title="Set differential (won minus lost)">
                ±
              </th>
            )}
            {!compact && (
              <th scope="col" className="hidden md:table-cell" title="Set win/loss ratio (tiebreaker)">
                Set ratio
              </th>
            )}
            {!compact && (
              <th scope="col" className="hidden lg:table-cell" title="Point win/loss ratio (tiebreaker)">
                Pt ratio
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {visible.map((team, index) => {
            const rank = team.rank || index + 1;
            const isLeader = rank === 1;
            const setDiff = team.setWins - team.setLosses;
            const teamHref = `/teams/${encodeURIComponent(team.code)}${linkQuery ? `?${linkQuery}` : ""}`;

            return (
              <tr
                key={team.code || index}
                className={cn("group", isLeader && "bg-emerald-500/[0.04]")}
              >
                <td className={cn(isLeader && "border-l-2 border-l-emerald-500")}>
                  <RankBadge rank={rank} size="sm" />
                </td>
                <td className="!text-left">
                  <Link
                    href={teamHref}
                    className="flex items-center gap-2.5 transition-colors hover:text-[var(--pba)]"
                  >
                    <TeamLogo src={team.logo} name={team.name} size="xs" />
                    <span className="block min-w-0 max-w-[132px] truncate text-sm font-medium text-foreground group-hover:text-[var(--pba)] sm:max-w-none">
                      <span className="sm:hidden">{team.shortName || team.name}</span>
                      <span className="hidden sm:inline">{team.name}</span>
                    </span>
                  </Link>
                </td>
                {!compact && (
                  <td className="mono hidden text-muted-foreground sm:table-cell">
                    {team.matches || team.wins + team.losses + team.draws}
                  </td>
                )}
                <td className="mono text-foreground">{team.wins}</td>
                {!compact && hasDraws && (
                  <td className="mono hidden text-muted-foreground sm:table-cell">{team.draws}</td>
                )}
                <td className="mono text-muted-foreground">{team.losses}</td>
                <td className="mono font-bold text-foreground">{team.points}</td>
                {!compact && (
                  <td className="mono hidden whitespace-nowrap text-muted-foreground sm:table-cell">
                    {team.setWins}–{team.setLosses}
                  </td>
                )}
                {!compact && (
                  <td
                    className={cn(
                      "mono hidden whitespace-nowrap sm:table-cell",
                      setDiff > 0
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-muted-foreground",
                    )}
                  >
                    {setDiff > 0 ? `+${setDiff}` : setDiff}
                  </td>
                )}
                {!compact && (
                  <td className="mono hidden text-muted-foreground md:table-cell">
                    {team.setRatio ? team.setRatio.toFixed(3) : "—"}
                  </td>
                )}
                {!compact && (
                  <td className="mono hidden text-muted-foreground lg:table-cell">
                    {team.pointRatio ? team.pointRatio.toFixed(3) : "—"}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!compact && visible.length > 0 && (
        <p className="border-t border-border/60 bg-secondary/20 px-4 py-2 text-[12px] text-muted-foreground">
          {mode === "overall"
            ? "Cumulative season table · Round winners clinch Postseason; duplicate winners open Wild Cards by overall rank · Tiebreakers: Set ratio → Point ratio."
            : mode === "postseason"
              ? "Postseason table · 4–0/1/2 = 3 pts · 4–3 = 2–1 pts · Tiebreakers: Set ratio → Point ratio."
              : hasDraws
                ? "#1 wins the round and clinches Postseason · Tiebreakers: Set ratio → Point ratio."
                : "#1 wins the round and clinches Postseason · 4–0/1/2 = 3 pts · 4–3 = 2–1 pts · Tiebreakers: Set ratio → Point ratio."}
        </p>
      )}
    </div>
  );
}

export function computeTeamRates(team: Pick<TeamStanding, "matches" | "wins" | "losses" | "draws" | "setWins" | "setLosses" | "winRate">) {
  const totalMatches = team.matches || team.wins + team.losses + team.draws;
  const totalSets = team.setWins + team.setLosses;
  const matchWinRate = totalMatches > 0 ? (team.wins / totalMatches) * 100 : null;
  const setWinRate =
    totalSets > 0
      ? (team.setWins / totalSets) * 100
      : totalMatches > 0
        ? team.winRate
        : null;
  return { totalMatches, matchWinRate, setWinRate };
}

export function TeamStatGrid({ team }: { team: TeamStanding }) {
  const { totalMatches, matchWinRate, setWinRate } = computeTeamRates(team);
  const items = [
    {
      label: "Match win rate",
      value: matchWinRate === null ? "—" : matchWinRate === 0 ? "0.0%" : percent(matchWinRate),
    },
    {
      label: "Set win rate",
      value: setWinRate === null ? "—" : setWinRate === 0 ? "0.0%" : percent(setWinRate),
    },
    { label: "Sets won – lost", value: `${grouped(team.setWins)}–${grouped(team.setLosses)}` },
    { label: "Matches", value: grouped(totalMatches) },
    { label: "Points for", value: grouped(team.pointsFor) },
    { label: "Points against", value: grouped(team.pointsAgainst) },
    { label: "Team average", value: team.average ? team.average.toFixed(3) : "—" },
    { label: "High run", value: grouped(team.highRun) },
  ];

  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
          <p className="mono mt-1 text-lg font-semibold text-foreground">{item.value}</p>
        </div>
      ))}
    </div>
  );
}
