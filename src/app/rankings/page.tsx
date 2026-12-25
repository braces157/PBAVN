import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { getRanking, getRankingTours, trackFailures } from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { getCurrentSeason, getSeasonList } from "@/lib/pba/service";
import { PLAYER_LEAGUES, leagueByCode } from "@/lib/normalize";
import { cleanDisplayText, cleanPlayerName, grouped, wonCompact, pick } from "@/lib/format";
import { asset, isRealAsset, warmInBackground } from "@/lib/pba/http";
import { FilterRow, PageHeader } from "@/components/domain/filter-bar";
import { SectionNav } from "@/components/domain/section-nav";
import { RankingTable, type RankingCutline } from "@/components/domain/ranking-table";
import { PlayerAvatar, NationPlate } from "@/components/ui/media";
import { Badge } from "@/components/ui/badge";
import { FollowButton } from "@/components/ui/follow-button";
import { EmptyState, RankBadge } from "@/components/ui/primitives";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "Rankings",
  description:
    "Official PBA and LPBA prize-money and ranking-point tables, filterable by season and tournament.",
  alternates: { canonical: "/rankings" },
  openGraph: {
    title: "Rankings — PBA Hub",
    description:
      "Official PBA and LPBA prize-money and ranking-point tables, filterable by season and tournament.",
    url: "/rankings",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Rankings — PBA Hub",
    description:
      "Official PBA and LPBA prize-money and ranking-point tables, filterable by season and tournament.",
  },
};

interface PageProps {
  searchParams: SearchParams<"league" | "season" | "tour" | "metric">;
}

export default async function RankingsPage({ searchParams }: PageProps) {
  const params = await readQuery(searchParams);
  const [seasons, currentSeason] = await Promise.all([getSeasonList(), getCurrentSeason()]);

  const leagueCode = PLAYER_LEAGUES.some((l) => l.code === params.league) ? params.league! : "PBA1";
  const league = leagueByCode(leagueCode);
  const season =
    params.season && seasons.some((s) => s.SeasonCode === params.season)
      ? params.season
      : currentSeason.SeasonCode;
  const requestedTour = params.tour && /^\d{1,6}$/.test(params.tour) ? params.tour : "0";
  const metric = params.metric === "point" ? "point" : "prize";

  const { tours, rows, tourCode, failures } = await trackFailures(async () => {
    let tours;
    let validTour: string;
    let rawRows;
    let pointRows;

    if (requestedTour === "0") {
      validTour = "0";
      [tours, rawRows, pointRows] = await Promise.all([
        getRankingTours({ leagueCode, season }),
        getRanking({ kind: metric, leagueCode, season, tourCode: "0" }),
        metric === "prize"
          ? getRanking({ kind: "point", leagueCode, season, tourCode: "0" })
          : Promise.resolve([]),
      ]);
    } else {
      tours = await getRankingTours({ leagueCode, season });
      validTour = tours.some((t) => String(t.TourCode) === requestedTour) ? requestedTour : "0";
      [rawRows, pointRows] = await Promise.all([
        getRanking({ kind: metric, leagueCode, season, tourCode: validTour }),
        metric === "prize"
          ? getRanking({ kind: "point", leagueCode, season, tourCode: validTour })
          : Promise.resolve([]),
      ]);
    }
    const imgByCode = new Map(
      pointRows.filter((r) => r.ImgURL).map((r) => [r.MemCode, r.ImgURL]),
    );
    const rows = rawRows.map((r) =>
      r.ImgURL ? r : { ...r, ImgURL: imgByCode.get(r.MemCode) ?? r.ImgURL },
    );
    return { tours, rows, tourCode: validTour, failures: getRequestFailures() };
  });

  const altSeason = seasons.find((s) => s.SeasonCode !== season)?.SeasonCode;
  const altMetric = metric === "prize" ? "point" : "prize";
  warmInBackground(`rankings:${leagueCode}:${season}:${metric}`, () =>
    Promise.all([
      getRanking({ kind: altMetric, leagueCode, season, tourCode: "0" }),
      ...(altSeason
        ? [
            getRankingTours({ leagueCode, season: altSeason }),
            getRanking({ kind: metric, leagueCode, season: altSeason, tourCode: "0" }),
            ...(metric === "prize"
              ? [getRanking({ kind: "point", leagueCode, season: altSeason, tourCode: "0" })]
              : []),
          ]
        : []),
    ]),
  );

  const podium = rows.slice(0, 3);
  const matchedTour = tours.find((t) => String(t.TourCode) === tourCode);
  const tourName = matchedTour ? cleanDisplayText(matchedTour.TourTitleEn || matchedTour.TourTitle) : "";
  const activeSeasonLabel = seasons.find((s) => s.SeasonCode === season)?.SeasonTitle || season;

  const seasonAndEventFilters = (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <FilterRow
        label="Season"
        basePath="/rankings"
        paramKey="season"
        active={season}
        params={{ league: leagueCode, metric }}
        options={seasons.map((s) => ({ value: s.SeasonCode, label: s.SeasonTitle || s.SeasonCode }))}
      />
      {tours.length > 0 && (
        <FilterRow
          label="Event"
          basePath="/rankings"
          paramKey="tour"
          active={tourCode}
          params={{ league: leagueCode, season, metric }}
          options={[
            { value: "0", label: "All events" },
            ...tours.map((tour) => {
              const raw = cleanDisplayText(tour.TourTitleEn || tour.TourTitle)
                .replace(/Recreation area for Nationals\s*/i, "")
                .replace(/\b(LPBA|PBA)\s+Championship(\s+20\d{2}(-\d{2})?)?/i, "")
                .replace(/\bCHAMPIONSHIP\b/gi, "")
                .replace(/\s+/g, " ")
                .trim();
              const label = raw || cleanDisplayText(tour.TourTitleEn || tour.TourTitle);
              return {
                value: String(tour.TourCode),
                label,
              };
            }),
          ]}
        />
      )}
    </div>
  );

  // PBA-specific qualification & survival cutlines (full-season tables only).
  // Keyed on official Rank transition (`row.Rank > cutRank`) so tied players never split across a cutline.
  const isFullSeason = tourCode === "0";
  const cutlines: RankingCutline[] = [];
  let stakesSummary: string | null = null;
  const firstBelowRank = (cutRank: number) => rows.findIndex((r, idx) => (r.Rank || idx + 1) > cutRank);
  if (isFullSeason) {
    if ((leagueCode === "PBA1" || leagueCode === "LPBA1") && metric === "prize") {
      const belowIdx = firstBelowRank(32);
      const cutRow = belowIdx > 0 ? rows[belowIdx - 1] : rows[31];
      stakesSummary = `World Championship race: Top 32 in full-season prize money qualify${
        cutRow ? ` (current #32 cutline: ${wonCompact(cutRow.Prize)})` : ""
      }.`;
      if (belowIdx > 0) {
        cutlines.push({
          afterRank: 32,
          label: `▲ Top 32 · World Championship qualification cutline${cutRow ? ` (${wonCompact(cutRow.Prize)})` : ""}`,
          tone: "carom",
        });
      }
    } else if (leagueCode === "PBA1" && metric === "point") {
      const belowIdx = firstBelowRank(60);
      const cutRow = belowIdx > 0 ? rows[belowIdx - 1] : rows[59];
      stakesSummary = `Division 1 tour survival: Top ~60 in season ranking points retain their PBA Tour card; lower finishers enter Q-School${
        cutRow ? ` (current #60: ${grouped(cutRow.RankingPoint)} pts)` : ""
      }.`;
      if (belowIdx > 0) {
        cutlines.push({
          afterRank: 60,
          label: `▲ Top 60 · PBA Tour retention cutline · Below enters Q-School${cutRow ? ` (${grouped(cutRow.RankingPoint)} pts)` : ""}`,
          tone: "rose",
        });
      }
    } else if (leagueCode === "PBA2") {
      const belowIdx = firstBelowRank(20);
      const cutRow = belowIdx > 0 ? rows[belowIdx - 1] : rows[19];
      stakesSummary = `Dream Tour promotion: Top 20 earn direct promotion to the 1st-division PBA Tour; the next tier advances to Q-School${
        cutRow
          ? ` (current #20: ${metric === "prize" ? wonCompact(cutRow.Prize) : `${grouped(cutRow.RankingPoint)} pts`})`
          : ""
      }.`;
      if (belowIdx > 0) {
        cutlines.push({
          afterRank: 20,
          label: "▲ Top 20 · Direct promotion to PBA Division 1",
          tone: "amber",
        });
      }
    }
  }

  return (
    <>
      <PageHeader
        failures={failures}
        eyebrow="Standings"
        title={`${league.name} Rankings`}
        description={`${metric === "prize" ? "Prize money" : "Ranking points"}${tourName ? ` · ${tourName}` : " · Full season"}`}
      >
        <SectionNav group="standings" active="/rankings" />
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <FilterRow
              label="Circuit"
              basePath="/rankings"
              paramKey="league"
              active={leagueCode}
              params={{
                season: season === currentSeason.SeasonCode ? undefined : season,
                metric: metric === "prize" ? undefined : metric,
              }}
              options={PLAYER_LEAGUES.map((l) => ({ value: l.code, label: l.name }))}
            />
            <FilterRow
              label="Metric"
              basePath="/rankings"
              paramKey="metric"
              active={metric}
              params={{
                league: leagueCode,
                season: season === currentSeason.SeasonCode ? undefined : season,
                tour: tourCode !== "0" ? tourCode : undefined,
              }}
              options={[
                { value: "prize", label: "Prize money" },
                { value: "point", label: "Ranking points" },
              ]}
            />
          </div>
          <details className="group rounded-lg border border-border bg-secondary/40 sm:hidden">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-foreground [&::-webkit-details-marker]:hidden">
              <span className="inline-flex shrink-0 items-center gap-2">
                <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span>Season &amp; Event</span>
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
                <span className="truncate">
                  {activeSeasonLabel}
                  {tourName ? ` · ${tourName}` : " · All events"}
                </span>
                <ChevronDown
                  className="size-3.5 shrink-0 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </span>
            </summary>
            <div className="border-t border-border px-3 py-2.5">{seasonAndEventFilters}</div>
          </details>

          <div className="hidden sm:block">{seasonAndEventFilters}</div>
        </div>
      </PageHeader>

      <div className="wrap py-4 sm:py-6">
        {rows.length === 0 ? (
          <EmptyState
            title="No ranking published"
            description="No ranking table has been released for this combination of circuit, season and event."
            action={
              <Link
                href={`/rankings?league=${leagueCode}`}
                className="mt-1 inline-flex h-10 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:h-8"
              >
                Reset filters
              </Link>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3 sm:gap-3.5">
              {podium.map((row, index) => {
                const displayName = cleanPlayerName(pick(row.PlayerNameEN, row.PlayerNameKO));
                const avatarSrc = isRealAsset(row.ImgURL) ? asset(row.ImgURL) : null;
                return (
                  <div
                    key={row.MemCode}
                    className="group relative flex min-w-0 items-center gap-2.5 overflow-hidden rounded-xl border border-border bg-card p-3 transition-colors hover:bg-accent/40 sm:gap-3 sm:p-4"
                  >
                    <Link
                      prefetch={false}
                      href={`/players/${row.MemCode}`}
                      className="flex min-w-0 flex-1 items-center gap-2.5 hover:no-underline sm:gap-3"
                    >
                      <RankBadge rank={row.Rank || index + 1} />
                      <PlayerAvatar
                        path={row.ImgURL}
                        src={avatarSrc}
                        name={displayName}
                        size="sm"
                        ring={index === 0}
                        className="sm:h-11 sm:w-11"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 break-words text-sm font-semibold leading-snug text-foreground group-hover:underline">
                          {displayName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <NationPlate code={row.NationCode} />
                          <span className="font-mono text-[12px] tabular-nums text-muted-foreground">
                            {metric === "prize"
                              ? `${grouped(row.RankingPoint)} pts`
                              : wonCompact(row.Prize)}
                          </span>
                        </div>
                      </div>
                    </Link>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge
                        variant={index === 0 ? "default" : "secondary"}
                        className="font-mono text-[12px] tabular-nums"
                      >
                        {metric === "prize" ? wonCompact(row.Prize) : `${grouped(row.RankingPoint)}`}
                      </Badge>
                      <FollowButton
                        player={{
                          code: row.MemCode,
                          name: displayName,
                          circuit: league.name,
                          nation: row.NationCode,
                        }}
                        compact
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {stakesSummary && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 px-4 py-3 text-xs text-muted-foreground">
                <p>
                  <strong className="font-semibold text-foreground">PBA Stakes:</strong> {stakesSummary}
                </p>
                <Link
                  href="/about#rules"
                  className="inline-flex min-h-10 shrink-0 items-center font-medium text-[var(--pba)] hover:underline sm:min-h-0"
                >
                  How PBA rankings work →
                </Link>
              </div>
            )}

            <div className="mt-5 overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
                <p className="text-sm font-semibold text-foreground">
                  Full Standings
                  <span className="ml-2 font-mono text-xs font-normal tabular-nums text-muted-foreground">
                    {rows.length} players
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">Official # rank stays pinned when sorting</p>
              </div>
              <RankingTable
                key={`${season}-${leagueCode}-${tourCode}-${metric}`}
                rows={rows}
                metric={metric}
                searchable
                nationFilter
                syncUrl
                initialRows={32}
                cutlines={cutlines}
                className="rounded-none border-0"
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}
