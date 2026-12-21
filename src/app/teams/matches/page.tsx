import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import Link from "next/link";
import {
  getTeamLeagueRounds,
  getTeamLeagueSeasons,
  getTeamStandings,
  trackFailures,
} from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { FIXTURES_ARCHIVE_TTL, FIXTURES_IN_PLAY_TTL, getRoundFixtures } from "@/lib/pba/team-matches";
import { normalizeTeam } from "@/lib/normalize";
import { englishRoundStatus, teamLeagueTitle } from "@/lib/pba/service";
import { fmtRange, kstDay } from "@/lib/format";
import { FixtureBoard, type FixtureClub } from "@/components/domain/fixture-board";
import { FilterRow, PageHeader } from "@/components/domain/filter-bar";
import { TeamLeagueNav } from "@/components/domain/team-league-nav";
import { EmptyState, Panel } from "@/components/ui/primitives";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "Team league fixtures",
  description:
    "Every fixture of the current PBA Team League round, organized by matchday with played results, league points, and scheduled kickoffs.",
  alternates: { canonical: "/teams/matches" },
  openGraph: {
    title: "Team League Fixtures — PBA Hub",
    description:
      "Every fixture of the current PBA Team League round, organized by matchday with played results, league points, and scheduled kickoffs.",
    type: "website",
  },
};

interface PageProps {
  searchParams: SearchParams<"season" | "round" | "club">;
}

export default async function TeamFixturesPage({ searchParams }: PageProps) {
  const params = await readQuery(searchParams);

  const loaded = await trackFailures(async () => {
    const seasons = await getTeamLeagueSeasons();
    const season = seasons.find((s) => s.시즌코드 === params.season) ?? seasons[0] ?? null;

    if (!season) {
      return {
        seasons,
        season: null,
        rounds: [],
        selectedRound: null,
        fixtures: [],
        clubs: new Map<string, FixtureClub>(),
        failures: getRequestFailures(),
      };
    }

    const rounds = await getTeamLeagueRounds(season.리그코드);
    const selectedRound =
      rounds.find((r) => String(r.라운드코드) === params.round) ??
      rounds.find((r) => r.진행상황 === "진행중") ??
      rounds[0] ??
      null;

    if (!selectedRound) {
      return {
        seasons,
        season,
        rounds,
        selectedRound: null,
        fixtures: [],
        clubs: new Map<string, FixtureClub>(),
        failures: getRequestFailures(),
      };
    }

    const roundCode = String(selectedRound.라운드코드);

    const [fixtures, standingsRaw] = await Promise.all([
      getRoundFixtures(
        roundCode,
        selectedRound.라운드,
        selectedRound.진행상황 === "진행중" ? FIXTURES_IN_PLAY_TTL : FIXTURES_ARCHIVE_TTL,
      ),
      getTeamStandings({
        seasonCode: season.시즌코드,
        leagueCode: String(season.리그코드),
        roundCode,
      }),
    ]);

    const clubs = new Map<string, FixtureClub>();
    for (const raw of standingsRaw) {
      const team = normalizeTeam(raw);
      clubs.set(team.code, {
        name: team.name,
        shortName: team.shortName || team.name,
        logo: team.logo,
      });
    }

    return {
      seasons,
      season,
      rounds,
      selectedRound,
      fixtures,
      clubs,
      failures: getRequestFailures(),
    };
  });

  const { seasons, season, rounds, selectedRound, fixtures, clubs, failures } = loaded;
  const selectedClub = params.club && clubs.has(params.club) ? params.club : "";
  const clubRecord: Record<string, FixtureClub> = Object.fromEntries(clubs);
  const clubOptions = [
    { value: "", label: "All clubs" },
    ...[...clubs.entries()]
      .sort((a, b) => (a[1].shortName || a[1].name).localeCompare(b[1].shortName || b[1].name))
      .map(([code, club]) => ({ value: code, label: club.shortName || club.name })),
  ];
  const playedCount = fixtures.filter((f) => f.played).length;
  const today = kstDay();
  const clearClubHref =
    season && selectedRound
      ? `/teams/matches?season=${encodeURIComponent(season.시즌코드)}&round=${encodeURIComponent(String(selectedRound.라운드코드))}`
      : "/teams/matches";

  return (
    <>
      <PageHeader
        failures={failures}
        eyebrow="Team league"
        title="Round Fixtures"
        description={
          season && selectedRound
            ? `${teamLeagueTitle(season.시즌명)} · Round ${selectedRound.라운드} · ${fixtures.length} matches organized by matchday`
            : "Played results and scheduled fixtures by matchday"
        }
      >
        {season && (
          <div className="flex flex-col gap-3">
            <TeamLeagueNav
              active="fixtures"
              season={season.시즌코드}
              round={selectedRound ? String(selectedRound.라운드코드) : undefined}
            />
            <div className="flex flex-col gap-2">
              <FilterRow
                label="Season"
                basePath="/teams/matches"
                paramKey="season"
                active={season.시즌코드}
                params={{}}
                options={seasons.map((s) => ({ value: s.시즌코드, label: s.시즌명 }))}
              />
              {rounds.length > 0 && (
                <FilterRow
                  label="Round"
                  basePath="/teams/matches"
                  paramKey="round"
                  active={selectedRound ? String(selectedRound.라운드코드) : ""}
                  params={{ season: season.시즌코드, club: selectedClub || undefined }}
                  options={[...rounds]
                    .sort((a, b) => a.라운드 - b.라운드)
                    .map((r) => ({
                      value: String(r.라운드코드),
                      label: `${r.포스트여부 === "Y" ? "PO " : ""}R${r.라운드}`,
                    }))}
                />
              )}
              {clubs.size > 1 && (
                <FilterRow
                  label="Club"
                  basePath="/teams/matches"
                  paramKey="club"
                  active={selectedClub}
                  params={{
                    season: season.시즌코드,
                    round: selectedRound ? String(selectedRound.라운드코드) : undefined,
                  }}
                  options={clubOptions}
                />
              )}
            </div>
          </div>
        )}
      </PageHeader>

      <div className="wrap py-5">
        {!season || !selectedRound ? (
          <EmptyState
            title="No team league season published"
            description="The association has not opened a team league season yet."
          />
        ) : (
          <Panel
            className="overflow-clip"
            title={`Round ${selectedRound.라운드}${selectedRound.포스트여부 === "Y" ? " · Postseason" : ""} Matchdays`}
            meta={`${englishRoundStatus(selectedRound.진행상황)} · ${fmtRange(selectedRound.시작일자, selectedRound.종료일자)} · ${playedCount}/${fixtures.length} final`}
            action={
              <Link
                href={`/teams?season=${encodeURIComponent(season.시즌코드)}&round=${encodeURIComponent(String(selectedRound.라운드코드))}`}
                className="inline-flex min-h-[38px] items-center text-xs font-medium text-[var(--pba)] hover:underline sm:min-h-[32px]"
              >
                Round standings →
              </Link>
            }
          >
            <FixtureBoard
              key={`${season.시즌코드}-${selectedRound.라운드코드}-${selectedClub}`}
              fixtures={fixtures}
              clubs={clubRecord}
              season={season.시즌코드}
              round={String(selectedRound.라운드코드)}
              today={today}
              initialClub={selectedClub}
              hideClubFilter
              clearClubHref={clearClubHref}
              emptyTitle="No fixtures published for this filter"
              emptyDescription="Try another club or round above."
            />
          </Panel>
        )}
      </div>
    </>
  );
}
