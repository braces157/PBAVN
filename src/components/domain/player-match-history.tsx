import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { trackFailures } from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { getPlayerMatchHistory } from "@/lib/pba/service";
import type { TourMatch } from "@/lib/pba/match-search";
import { average } from "@/lib/format";
import { playerResult } from "@/lib/match";
import { DataStatus } from "@/components/site/data-status";
import { EmptyState, Panel, TextLink, cn } from "@/components/ui/primitives";

interface HistoryProps {
  memCode: string;
  playerName: string;
  nameEn: string | null | undefined;
  nameEnShort: string | null | undefined;
  seasonCode: string;
  seasonTitle: string;
  pbaType: string;
  /** Maximum recent tournaments to display inline on the profile page. */
  maxEvents?: number;
  /** Official season aggregate counts for transparent reconciliation with the indexed bracket log. */
  seasonMatches?: number;
  seasonWins?: number;
  seasonLosses?: number;
}

const COLUMNS = 7;

export function ProfileMatchHistorySkeleton({ seasonTitle }: { seasonTitle: string }) {
  return (
    <Panel title="Match history" meta={`${seasonTitle} · loading…`}>
      <div className="space-y-3 p-3" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="flex items-center gap-3">
            <span className="h-3 w-20 animate-pulse rounded bg-secondary" />
            <span className="h-3 w-1/3 animate-pulse rounded bg-secondary" />
            <span className="ml-auto h-3 w-8 animate-pulse rounded bg-secondary" />
            <span className="h-3 w-12 animate-pulse rounded bg-secondary" />
          </div>
        ))}
      </div>
    </Panel>
  );
}

/**
 * The season's individual-tour matches, grouped by event, for the profile page.
 * Streams behind a Suspense boundary: the search fans out once per tour entered.
 */
export async function ProfileMatchHistory({
  memCode,
  playerName,
  nameEn,
  nameEnShort,
  seasonCode,
  seasonTitle,
  pbaType,
  maxEvents = 3,
  seasonMatches,
  seasonWins,
  seasonLosses,
}: HistoryProps) {
  const { history, failures } = await trackFailures(async () => {
    const history = await getPlayerMatchHistory({ memCode, nameEn, nameEnShort, seasonCode, pbaType });
    return { history, failures: getRequestFailures() };
  });

  const everyTourFailed = history.toursSearched > 0 && history.toursFailed === history.toursSearched;
  const allHref = `/players/${encodeURIComponent(memCode)}/matches?season=${encodeURIComponent(seasonCode)}`;

  // Events arrive newest first; keep that order and group rows per tour.
  const groups: { code: string; title: string; matches: TourMatch[] }[] = [];
  for (const match of history.matches) {
    if (!match.sides.some((side) => side.memCode === memCode)) continue;
    let group = groups.find((entry) => entry.code === match.tourCode);
    if (!group) {
      group = { code: match.tourCode, title: match.tourTitle, matches: [] };
      groups.push(group);
    }
    group.matches.push(match);
  }

  const played = groups.flatMap((group) => group.matches);
  const visibleGroups = maxEvents > 0 ? groups.slice(0, maxEvents) : groups;
  const hiddenEventCount = groups.length - visibleGroups.length;
  const visibleMatchCount = visibleGroups.reduce((sum, g) => sum + g.matches.length, 0);
  const wins = played.filter((match) => playerResult(match, memCode) === "win").length;
  const losses = played.filter((match) => playerResult(match, memCode) === "loss").length;
  const recentForm = played.filter((match) => playerResult(match, memCode) !== null).slice(0, 5);

  const hasSeasonGap =
    played.length > 0 &&
    typeof seasonMatches === "number" &&
    seasonMatches > 0 &&
    played.length !== seasonMatches;

  return (
    <Panel
      id="matches"
      className="scroll-mt-24"
      title="Match history"
      meta={
        played.length > 0 ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>
              Indexed bracket log · {seasonTitle} ·{" "}
              <span className="text-emerald-700 dark:text-emerald-400">{wins}W</span>{" "}
              <span className="text-rose-700 dark:text-rose-400">{losses}L</span>
            </span>
            {recentForm.length > 0 && (
              <span className="inline-flex items-center gap-1" aria-label="Last 5 match form">
                {recentForm.map((m) => {
                  const own = m.sides.find((s) => s.memCode === memCode);
                  const opp = m.sides.find((s) => s.memCode !== memCode);
                  const won = Boolean(own?.won);
                  const href = `/matches/${encodeURIComponent(m.pstCode)}?tour=${encodeURIComponent(m.tourCode)}&round=${encodeURIComponent(m.round)}`;
                  return (
                    <Link
                      prefetch={false}
                      key={`form-${m.tourCode}-${m.pstCode}`}
                      href={href}
                      title={`${won ? "Win" : "Loss"} vs ${opp?.name ?? "Opponent"} (${own?.sets ?? "–"}–${opp?.sets ?? "–"}) · ${m.round}`}
                      className={cn(
                        "mono inline-grid size-7 place-items-center rounded text-[10.5px] font-bold transition-opacity hover:no-underline hover:opacity-80 sm:size-5 sm:text-[10px]",
                        won
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300",
                      )}
                    >
                      {won ? "W" : "L"}
                    </Link>
                  );
                })}
              </span>
            )}
          </span>
        ) : (
          seasonTitle
        )
      }
      action={<TextLink href={allHref}>Full page</TextLink>}
    >
      {failures.length > 0 && <DataStatus failures={failures} className="m-3" />}
      {hasSeasonGap && (
        <p className="border-b border-border/60 bg-secondary/40 px-4 py-2 text-[11.5px] leading-relaxed text-muted-foreground">
          Showing {played.length} indexed bracket {played.length === 1 ? "match" : "matches"} ({wins}W–{losses}L) out of{" "}
          {seasonMatches} official season {seasonMatches === 1 ? "match" : "matches"}
          {typeof seasonWins === "number" && typeof seasonLosses === "number"
            ? ` (${seasonWins}W–${seasonLosses}L)`
            : ""}
          . Season totals include all recorded rounds, qualifiers, and newly finished events before individual scorecards are indexed.
        </p>
      )}

      {everyTourFailed ? (
        <EmptyState
          className="m-3"
          title="The scoring terminal did not answer"
          description="None of the season's tours could be searched. Please retry."
        />
      ) : played.length === 0 ? (
        <EmptyState
          className="m-3"
          title={
            failures.length > 0
              ? "This season could not be read completely"
              : history.partial
                ? "This season could not be searched completely"
                : history.searchTerm
                  ? "No recorded individual-tour matches"
                  : "No searchable name on file"
          }
          description={
            failures.length > 0
              ? "The data service did not answer for every read, so an empty list is not proof of zero matches."
              : history.partial
                ? `The scoring terminal capped the search before finding matches for ${playerName} in ${seasonTitle}, so an empty list does not mean zero matches.`
                : history.searchTerm
                  ? `The scoring terminal holds no match for ${playerName} in ${seasonTitle}.`
                  : "The search terminal matches Latin-script names only, and this player's record carries no English name."
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="stat-table">
            <thead>
              <tr>
                <th scope="col" className="!text-left">Round</th>
                <th scope="col" className="!text-left">Opponent</th>
                <th scope="col" className="!text-center">Result</th>
                <th scope="col">Sets</th>
                <th scope="col">Avg</th>
                <th scope="col" className="hidden sm:table-cell">HR</th>
                <th scope="col" className="!w-9 !text-right">Card</th>
              </tr>
            </thead>
            {visibleGroups.map((group) => {
              const groupWins = group.matches.filter(
                (match) => playerResult(match, memCode) === "win",
              ).length;
              const groupLosses = group.matches.filter(
                (match) => playerResult(match, memCode) === "loss",
              ).length;
              return (
                <tbody key={group.code}>
                  <tr className="stat-group-row">
                    <td colSpan={COLUMNS}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[12.5px] font-bold leading-snug text-foreground">
                          {group.title}
                        </span>
                        <span className="tnum shrink-0 text-[11px] font-semibold text-muted-foreground">
                          {groupWins}W–{groupLosses}L
                        </span>
                      </div>
                    </td>
                  </tr>
                  {group.matches.map((match) => (
                    <MatchRow key={`${match.tourCode}-${match.pstCode}`} match={match} memCode={memCode} />
                  ))}
                </tbody>
              );
            })}
          </table>
        </div>
      )}

      {hiddenEventCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-secondary/40 px-4 py-2.5 text-xs">
          <span className="text-muted-foreground">
            Showing latest {visibleGroups.length} of {groups.length} events ({visibleMatchCount} of {played.length} matches)
          </span>
          <Link
            prefetch={false}
            href={allHref}
            className="inline-flex min-h-10 items-center gap-1 font-medium text-[var(--pba)] hover:underline sm:min-h-0"
          >
            View all {played.length} matches
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      {!everyTourFailed && history.partial && (
        <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          The search was capped partway through this season, so some rows may be missing.
        </p>
      )}
    </Panel>
  );
}

function MatchRow({ match, memCode }: { match: TourMatch; memCode: string }) {
  const own = match.sides.find((side) => side.memCode === memCode);
  const opponent = match.sides.find((side) => side.memCode !== memCode);
  if (!own) return null;
  const outcome = playerResult(match, memCode);
  const matchHref = `/matches/${encodeURIComponent(match.pstCode)}?tour=${encodeURIComponent(match.tourCode)}&round=${encodeURIComponent(match.round)}`;
  const isShootout =
    !match.isPointsFormat &&
    own.sets !== null &&
    opponent?.sets !== null &&
    opponent?.sets !== undefined &&
    own.sets === opponent.sets &&
    own.sets === 2;

  return (
    <tr className="group">
      <td className="!text-left whitespace-nowrap text-xs font-medium text-muted-foreground">
        {match.round || "—"}
      </td>
      <td className="!text-left text-[13px] font-semibold text-foreground">
        {opponent?.memCode ? (
          <Link
            prefetch={false}
            href={`/players/${encodeURIComponent(opponent.memCode)}`}
            className="-my-2 inline-flex min-h-10 items-center text-foreground transition-colors hover:text-[var(--pba)] hover:underline sm:my-0 sm:min-h-0"
          >
            {opponent.name}
          </Link>
        ) : (
          <span>{opponent?.name ?? "—"}</span>
        )}
      </td>
      <td className="!text-center">
        <span
          className={cn(
            "inline-grid h-5 w-5 place-items-center rounded font-mono text-[11px] font-bold",
            outcome === "win"
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : outcome === "loss"
                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                : "bg-secondary text-muted-foreground",
          )}
        >
          {outcome === "win" ? "W" : outcome === "loss" ? "L" : "—"}
        </span>
      </td>
      <td className="tnum whitespace-nowrap font-bold">
        <Link
          prefetch={false}
          href={matchHref}
          className="-my-2 inline-flex min-h-10 items-center text-foreground transition-colors hover:text-[var(--pba)] hover:underline sm:my-0 sm:min-h-0"
        >
          <span>
            {own.sets ?? "—"}–{opponent?.sets ?? "—"}
          </span>
          {isShootout && (
            <span
              title="Decided by sudden-death shootout (2–2 tie)"
              className="ml-1.5 rounded bg-amber-500/15 px-1 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.04em] text-amber-800 dark:text-amber-300"
            >
              SO
            </span>
          )}
        </Link>
      </td>
      <td className="tnum text-muted-foreground">{average(own.average)}</td>
      <td className="hidden tnum text-muted-foreground sm:table-cell">
        {own.highRun ?? "—"}
      </td>
      <td className="!text-right">
        <Link
          prefetch={false}
          href={matchHref}
          aria-label={`Open scorecard: ${match.tourTitle}, ${match.round} (${outcome === "win" ? "won" : outcome === "loss" ? "lost" : "result pending"} against ${opponent?.name ?? "unknown"})`}
          className="-my-2 inline-flex min-h-10 min-w-10 items-center justify-end text-muted-foreground transition-colors hover:text-foreground sm:my-0 sm:min-h-0 sm:min-w-0"
        >
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </td>
    </tr>
  );
}
