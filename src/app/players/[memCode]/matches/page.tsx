import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { trackFailures } from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { getPlayerCached, getPlayerMatchHistory, getCurrentSeason, getSeasonList } from "@/lib/pba/service";
import type { TourMatch } from "@/lib/pba/match-search";
import { normalizePlayer, statLeagueCode } from "@/lib/normalize";
import { average, fmtDate, percent } from "@/lib/format";
import { ArrowLeft, ArrowRight, Trophy } from "lucide-react";
import { FilterRow, PageHeader } from "@/components/domain/filter-bar";
import { DataStatus } from "@/components/site/data-status";
import { isValidMemCode } from "@/lib/security";
import { EmptyState, Stat, cn } from "@/components/ui/primitives";

export const revalidate = 900;

interface PageProps {
  params: Promise<{ memCode: string }>;
  searchParams: SearchParams<"season" | "result">;
}

type ResultFilter = "all" | "win" | "loss" | "so";

function parseResultFilter(raw: string | undefined): ResultFilter {
  if (raw === "win" || raw === "loss" || raw === "so") return raw;
  return "all";
}

function isShootoutMatch(match: TourMatch, memCode: string): boolean {
  const own = match.sides.find((s) => s.memCode === memCode);
  const opp = match.sides.find((s) => s.memCode !== memCode);
  return (
    own?.sets !== null &&
    own?.sets !== undefined &&
    opp?.sets !== null &&
    opp?.sets !== undefined &&
    own.sets === opp.sets &&
    own.sets === 2
  );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { memCode } = await params;
  if (!isValidMemCode(memCode)) return { title: "Match history" };
  const raw = await getPlayerCached(memCode);
  if (!raw) return { title: "Match history" };
  const player = normalizePlayer(raw);
  const title = `${player.name} — Match history`;
  const description = `${player.name} — every recorded individual-tour match, grouped by tournament with round-by-round results and match cards.`;
  return {
    title,
    description,
    alternates: { canonical: `/players/${encodeURIComponent(player.code)}/matches` },
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

function HistorySkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-4" aria-hidden="true">
      <div className="space-y-3">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="flex items-center gap-3">
            <span className="h-3 w-14 rounded bg-secondary" />
            <span className="h-3 w-1/3 rounded bg-secondary" />
            <span className="h-3 w-16 rounded bg-secondary" />
            <span className="h-3 w-20 rounded bg-secondary" />
            <span className="h-3 w-8 rounded bg-secondary" />
          </div>
        ))}
      </div>
    </div>
  );
}

function furthestStageLabel(groupMatches: TourMatch[], memCode: string): { label: string; isChampion: boolean } | null {
  const first = groupMatches[0];
  if (!first) return null;
  const own = first.sides.find((s) => s.memCode === memCode);
  const round = (first.round ?? "").trim();
  if (/^final$/i.test(round) && own?.won) {
    return { label: "Champion", isChampion: true };
  }
  if (/^final$/i.test(round)) return { label: "Runner-up", isChampion: false };
  if (/semi/i.test(round)) return { label: "Semi-final", isChampion: false };
  if (/quarter/i.test(round)) return { label: "Quarter-final", isChampion: false };
  return round ? { label: round, isChampion: false } : null;
}

function shortDateCell(match: TourMatch): string {
  const raw = match.scheduledAt?.trim() ?? "";
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(5, 16);
  if (/^\d{2}-\d{2}-\d{2}/.test(raw)) return raw.slice(3, 14);
  if (raw) return raw;
  return match.tourStartDate ? match.tourStartDate.slice(5, 10) : "—";
}

async function HistorySection({
  memCode,
  playerName,
  nameEn,
  nameEnShort,
  seasonCode,
  pbaType,
  resultFilter,
}: {
  memCode: string;
  playerName: string;
  nameEn: string | null | undefined;
  nameEnShort: string | null | undefined;
  seasonCode: string;
  pbaType: string;
  resultFilter: ResultFilter;
}) {
  const { history, failures } = await trackFailures(async () => {
    const history = await getPlayerMatchHistory({
      memCode,
      nameEn,
      nameEnShort,
      seasonCode,
      pbaType,
    });
    return { history, failures: getRequestFailures() };
  });

  const allMatches = history.matches.filter((m) => m.sides.some((side) => side.memCode === memCode));
  const everyTourFailed = history.toursSearched > 0 && history.toursFailed === history.toursSearched;

  const totalWins = allMatches.filter((m) => m.sides.find((s) => s.memCode === memCode)?.won).length;
  const totalLosses = allMatches.length - totalWins;
  const totalShootouts = allMatches.filter((m) => isShootoutMatch(m, memCode)).length;

  const matches = allMatches.filter((m) => {
    if (resultFilter === "win") return Boolean(m.sides.find((s) => s.memCode === memCode)?.won);
    if (resultFilter === "loss") return !m.sides.find((s) => s.memCode === memCode)?.won;
    if (resultFilter === "so") return isShootoutMatch(m, memCode);
    return true;
  });

  // Group chronologically (events arrive newest first from upstream).
  const groups: { code: string; title: string; startDate: string; matches: TourMatch[] }[] = [];
  for (const match of matches) {
    let group = groups.find((entry) => entry.code === match.tourCode);
    if (!group) {
      group = {
        code: match.tourCode,
        title: match.tourTitle,
        startDate: match.tourStartDate ?? "",
        matches: [],
      };
      groups.push(group);
    }
    group.matches.push(match);
  }

  const allGroupsCount = new Set(allMatches.map((m) => m.tourCode)).size;
  const winRate = allMatches.length > 0 ? (totalWins / allMatches.length) * 100 : 0;
  const avgs = allMatches
    .map((m) => m.sides.find((s) => s.memCode === memCode)?.average)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  const meanAvg = avgs.length > 0 ? avgs.reduce((sum, v) => sum + v, 0) / avgs.length : null;
  const bestHr = allMatches.reduce((best, m) => {
    const hr = m.sides.find((s) => s.memCode === memCode)?.highRun ?? 0;
    return hr > best ? hr : best;
  }, 0);
  const recentForm = allMatches.slice(0, 5);

  return (
    <>
      <DataStatus failures={failures} className="mb-4" />
      {everyTourFailed ? (
        <EmptyState
          title="The scoring terminal did not answer"
          description="None of the season's tours could be searched. Please retry."
        />
      ) : allMatches.length === 0 && failures.length > 0 ? (
        <EmptyState
          title="This season could not be read completely"
          description="The data service did not answer for every read, so an empty table here is not proof of zero matches."
        />
      ) : allMatches.length === 0 ? (
        <EmptyState
          title={
            history.searchTerm
              ? "No recorded individual-tour matches in this season"
              : "No searchable name on file"
          }
          description={
            history.searchTerm
              ? `The scoring terminal holds no match for ${playerName} in this season. Try an earlier season above.`
              : "The search terminal matches Latin-script names only, and this player's record carries no English name."
          }
        />
      ) : (
        <>
          {/* Season summary bar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3.5 sm:px-5">
            <dl className="flex flex-wrap gap-x-7 gap-y-2">
              <Stat label="Events" value={String(allGroupsCount)} />
              <Stat
                label="Record"
                value={
                  <span>
                    <span className="text-emerald-700 dark:text-emerald-400">{totalWins}W</span>
                    <span className="mx-1 text-muted-foreground">–</span>
                    <span className="text-rose-700 dark:text-rose-400">{totalLosses}L</span>
                  </span>
                }
              />
              <Stat label="Win %" value={percent(winRate)} />
              <Stat label="Match avg" value={meanAvg !== null ? average(meanAvg) : "—"} />
              <Stat label="Best HR" value={bestHr > 0 ? String(bestHr) : "—"} />
            </dl>
            {recentForm.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Last {recentForm.length}
                </span>
                <span className="inline-flex items-center gap-1">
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
                          "mono inline-grid h-7 w-7 place-items-center rounded text-[10.5px] font-bold transition-opacity hover:no-underline hover:opacity-80 sm:h-5 sm:w-5",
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
              </div>
            )}
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <FilterRow
              label="Result"
              basePath={`/players/${encodeURIComponent(memCode)}/matches`}
              paramKey="result"
              active={resultFilter}
              params={{ season: seasonCode }}
              options={[
                { value: "all", label: "All", count: allMatches.length },
                { value: "win", label: "Wins", count: totalWins },
                { value: "loss", label: "Losses", count: totalLosses },
                { value: "so", label: "Shootouts", count: totalShootouts },
              ]}
            />
            {resultFilter !== "all" && (
              <p className="font-mono text-xs tabular-nums text-muted-foreground">
                Showing {matches.length} of {allMatches.length} matches
              </p>
            )}
          </div>

          {matches.length === 0 ? (
            <EmptyState
              title="No matches match this filter"
              description={`No ${resultFilter === "win" ? "wins" : resultFilter === "loss" ? "losses" : "shootout matches"} recorded for ${playerName} in this season.`}
              action={
                <Link
                  prefetch={false}
                  href={`/players/${encodeURIComponent(memCode)}/matches?season=${encodeURIComponent(seasonCode)}`}
                  className="mt-1 inline-flex h-10 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:h-8"
                >
                  Show all matches
                </Link>
              }
            />
          ) : (
            /* Matches grouped by tournament */
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="stat-table">
                <thead>
                  <tr>
                    <th scope="col" className="!text-left">Round</th>
                    <th scope="col" className="!text-left">Opponent</th>
                    <th scope="col" className="!text-center">Result</th>
                    <th scope="col">Sets</th>
                    <th scope="col">Avg</th>
                    <th scope="col" className="hidden sm:table-cell">HR</th>
                    <th scope="col" className="hidden md:table-cell">Date (KST)</th>
                    <th scope="col" className="!w-9 !text-right">Card</th>
                  </tr>
                </thead>
                {groups.map((group) => {
                  const groupWins = group.matches.filter(
                    (m) => m.sides.find((s) => s.memCode === memCode)?.won,
                  ).length;
                  const groupLosses = group.matches.length - groupWins;
                  const stage = furthestStageLabel(group.matches, memCode);
                  const tourDate = group.startDate ? fmtDate(group.startDate) : "";

                  return (
                    <tbody key={group.code}>
                      <tr className="stat-group-row">
                        <td colSpan={8}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="truncate text-[13px] font-semibold text-foreground">
                                {group.title}
                              </span>
                              {tourDate && tourDate !== "—" && (
                                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                  · {tourDate}
                                </span>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] tabular-nums">
                              {stage && (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 font-semibold",
                                    stage.isChampion
                                      ? "text-amber-700 dark:text-amber-400"
                                      : "text-muted-foreground",
                                  )}
                                >
                                  {stage.isChampion && <Trophy className="h-3 w-3" aria-hidden="true" />}
                                  {stage.label}
                                </span>
                              )}
                              <span className="text-border">·</span>
                              <span className="font-semibold text-foreground">
                                {groupWins}W–{groupLosses}L
                              </span>
                            </div>
                          </div>
                        </td>
                      </tr>
                      {group.matches.map((match) => {
                        const own = match.sides.find((side) => side.memCode === memCode);
                        const opponent = match.sides.find((side) => side.memCode !== memCode);
                        if (!own) return null;
                        const href = `/matches/${encodeURIComponent(match.pstCode)}?tour=${encodeURIComponent(match.tourCode)}&round=${encodeURIComponent(match.round)}`;
                        const isShootout = isShootoutMatch(match, memCode);

                        return (
                          <tr key={`${match.tourCode}-${match.pstCode}`} className="group">
                            <td className="!text-left whitespace-nowrap text-xs font-medium text-muted-foreground">
                              {match.round || "—"}
                            </td>
                            <td className="!text-left text-[13px] font-medium text-foreground">
                              {opponent?.memCode ? (
                                <Link
                                  prefetch={false}
                                  href={`/players/${encodeURIComponent(opponent.memCode)}`}
                                  className="-my-2 inline-flex min-h-10 items-center hover:text-[var(--pba)] hover:underline sm:my-0 sm:min-h-0"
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
                                  own.won
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300",
                                )}
                              >
                                {own.won ? "W" : "L"}
                              </span>
                            </td>
                            <td className="whitespace-nowrap font-mono font-semibold tabular-nums text-foreground">
                              <Link
                                prefetch={false}
                                href={href}
                                className="-my-2 inline-flex min-h-10 items-center text-foreground transition-colors hover:text-[var(--pba)] hover:underline sm:my-0 sm:min-h-0"
                              >
                                <span>
                                  {own.sets ?? "—"}–{opponent?.sets ?? "—"}
                                </span>
                                {isShootout && (
                                  <span
                                    title="Decided by sudden-death shootout (2–2 tie)"
                                    className="ml-1.5 rounded bg-amber-500/15 px-1 py-0.5 text-[9.5px] font-semibold uppercase text-amber-800 dark:text-amber-300"
                                  >
                                    SO
                                  </span>
                                )}
                              </Link>
                            </td>
                            <td className="font-mono tabular-nums text-muted-foreground">
                              {average(own.average)}
                            </td>
                            <td className="hidden font-mono tabular-nums text-muted-foreground sm:table-cell">
                              {own.highRun ?? "—"}
                            </td>
                            <td className="hidden whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground md:table-cell">
                              {shortDateCell(match)}
                            </td>
                            <td className="!text-right">
                              <Link
                                prefetch={false}
                                href={href}
                                aria-label={`Open scorecard: ${match.tourTitle}, ${match.round} (${own.won ? "won" : "lost"} against ${opponent?.name ?? "unknown"})`}
                                className="-my-2 inline-flex min-h-10 min-w-10 items-center justify-end text-muted-foreground transition-colors hover:text-foreground sm:my-0 sm:min-h-0 sm:min-w-0"
                              >
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  );
                })}
              </table>
            </div>
          )}

          {history.partial && (
            <p className="mt-3 text-xs text-muted-foreground">
              The search was capped partway through this season, so a common surname may have pushed some rows past the page limit.
            </p>
          )}
        </>
      )}
    </>
  );
}

export default async function PlayerMatchesPage({ params, searchParams }: PageProps) {
  const { memCode } = await params;
  if (!isValidMemCode(memCode)) notFound();
  const { season: seasonParam, result: resultParam } = await readQuery(searchParams);

  const [raw, seasons, currentSeason] = await Promise.all([
    getPlayerCached(memCode),
    getSeasonList(),
    getCurrentSeason(),
  ]);
  if (!raw) notFound();

  const player = normalizePlayer(raw);
  const seasonCode =
    seasonParam && seasons.some((s) => s.SeasonCode === seasonParam)
      ? seasonParam
      : currentSeason.SeasonCode;
  const resultFilter = parseResultFilter(resultParam);

  return (
    <>
      <PageHeader
        eyebrow="Match history"
        title={player.name}
        description={
          player.nameKo && player.nameKo !== player.name
            ? `${player.nameKo} · Individual-tour matches grouped by tournament`
            : "Individual-tour matches grouped by tournament"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterRow
            label="Season"
            basePath={`/players/${encodeURIComponent(memCode)}/matches`}
            paramKey="season"
            active={seasonCode}
            params={{ result: resultFilter !== "all" ? resultFilter : undefined }}
            options={seasons.map((s) => ({
              value: s.SeasonCode,
              label: s.SeasonTitle || s.SeasonCode,
            }))}
          />
          <Link
            prefetch={false}
            href={`/players/${encodeURIComponent(memCode)}?season=${encodeURIComponent(seasonCode)}`}
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:no-underline sm:min-h-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to profile
          </Link>
        </div>
      </PageHeader>

      <div className="wrap py-5">
        <Suspense key={`${memCode}-${seasonCode}-${resultFilter}`} fallback={<HistorySkeleton />}>
          <HistorySection
            memCode={memCode}
            playerName={player.name}
            nameEn={raw.PlayerNameEN}
            nameEnShort={raw.PlayerNameENShort}
            seasonCode={seasonCode}
            pbaType={statLeagueCode(player.league)}
            resultFilter={resultFilter}
          />
        </Suspense>
      </div>
    </>
  );
}
