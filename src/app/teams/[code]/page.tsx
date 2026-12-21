import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  getTeamLeagueRounds,
  getTeamLeagueSeasons,
  getTeamMatchMatrix,
  getTeamPlayerStats,
  getTeamRoster,
  getTeamStandings,
  trackFailures,
} from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import {
  englishSponsor,
  getPlayerNameIndex,
  resolveKoreanName,
  resolveOfficialTeamPlayer,
} from "@/lib/pba/service";
import { FIXTURES_ARCHIVE_TTL, FIXTURES_IN_PLAY_TTL, getRoundFixtures, type TeamFixture } from "@/lib/pba/team-matches";
import {
  matchMatrix,
  normalizeTeam,
  normalizeTeamPlayer,
  normalizeTeamProfile,
} from "@/lib/normalize";
import { average, grouped, hasHangul, percent } from "@/lib/format";
import { circuitTone } from "@/lib/circuit-tone";
import { PlayerAvatar, TeamLogo } from "@/components/ui/media";
import { EmptyState, KeyValue, SectionHeading, TextLink } from "@/components/ui/primitives";
import { FilterRow } from "@/components/domain/filter-bar";
import { TeamStatGrid } from "@/components/domain/standings-table";
import { FixtureList, type FixtureClub } from "@/components/domain/fixture-list";
import { DataStatus } from "@/components/site/data-status";

export const revalidate = 900;

interface PageProps {
  params: Promise<{ code: string }>;
  searchParams: SearchParams<"season" | "round">;
}

const resolveTeam = cache(async (code: string, seasonParam?: string, roundParam?: string) => {
  let decoded: string;
  try {
    decoded = decodeURIComponent(code);
  } catch {
    return null;
  }

  const seasons = await getTeamLeagueSeasons();
  const season = seasons.find((s) => s.시즌코드 === seasonParam) ?? seasons[0] ?? null;
  if (!season) return null;

  const rounds = await getTeamLeagueRounds(season.리그코드);
  const sortedRounds = [...rounds].sort((a, b) => a.라운드 - b.라운드);
  const isOverall = roundParam === "0";
  const round = isOverall
    ? null
    : rounds.find((r) => String(r.라운드코드) === roundParam) ??
      rounds.find((r) => r.진행상황 === "진행중") ??
      rounds[0] ??
      null;
  const roundCode = round ? String(round.라운드코드) : "0";
  const defaultFixtureRound =
    rounds.find((r) => r.진행상황 === "진행중") ??
    sortedRounds[sortedRounds.length - 1] ??
    null;

  const { rosterRaw, standingsRaw, playersRaw, matrixRaw, fixtures, failures } = await trackFailures(
    async () => {
      const [rosterRaw, standingsRaw, playersRaw, matrixRaw, fixtures] = await Promise.all([
        getTeamRoster({ seasonCode: season.시즌코드, leagueCode: String(season.리그코드), roundCode }),
        getTeamStandings({ seasonCode: season.시즌코드, leagueCode: String(season.리그코드), roundCode }),
        getTeamPlayerStats({ seasonCode: season.시즌코드, leagueCode: String(season.리그코드), roundCode }),
        getTeamMatchMatrix({ seasonCode: season.시즌코드, leagueCode: String(season.리그코드), roundCode }),
        round
          ? getRoundFixtures(
              String(round.라운드코드),
              round.라운드,
              round.진행상황 === "진행중" ? FIXTURES_IN_PLAY_TTL : FIXTURES_ARCHIVE_TTL,
            )
          : Promise.resolve([] as TeamFixture[]),
      ]);
      return {
        rosterRaw,
        standingsRaw,
        playersRaw,
        matrixRaw,
        fixtures,
        failures: getRequestFailures(),
      };
    },
  );

  const nameIndex = getPlayerNameIndex();
  const profileMap = new Map<string, ReturnType<typeof normalizeTeamProfile>>();
  const activeRosterToClub = new Map<string, string>();
  const latestRosterCodeByClub = new Map<string, string>();

  const absorbRoster = (rows: typeof rosterRaw, trackRosterCodes: boolean) => {
    for (const raw of rows) {
      const normalized = normalizeTeamProfile(raw);
      const officialCoach =
        raw.팀감독 && hasHangul(raw.팀감독) ? resolveKoreanName(raw.팀감독, nameIndex) : "";
      const resolvedCoach =
        officialCoach && !/^[\s\-ㆍ·.미정없음0]+$/.test(officialCoach) ? officialCoach : normalized.coach;
      const prev = profileMap.get(normalized.code);
      profileMap.set(normalized.code, {
        ...normalized,
        coach: resolvedCoach || prev?.coach || "",
        base: normalized.base || prev?.base || "",
        sponsor: normalized.sponsor || prev?.sponsor || "",
        description: normalized.description || prev?.description || "",
      });
      if (trackRosterCodes && raw.리그참여팀코드) {
        latestRosterCodeByClub.set(normalized.code, String(raw.리그참여팀코드));
      }
    }
  };

  absorbRoster(rosterRaw, true);

  // If a single-round roster (e.g. Postseason) excludes this club, fall back to the season overall roster.
  if (!profileMap.has(decoded) && roundCode !== "0") {
    const overallRoster = await getTeamRoster({
      seasonCode: season.시즌코드,
      leagueCode: String(season.리그코드),
      roundCode: "0",
    }).catch(() => []);
    absorbRoster(overallRoster, false);
  }

  let notInSeason = false;
  let profile = profileMap.get(decoded);
  if (!profile && seasons[0] && seasons[0].시즌코드 !== season.시즌코드) {
    const latestRoster = await getTeamRoster({
      seasonCode: seasons[0].시즌코드,
      leagueCode: String(seasons[0].리그코드),
      roundCode: "0",
    }).catch(() => []);
    const fallbackMap = new Map<string, ReturnType<typeof normalizeTeamProfile>>();
    for (const raw of latestRoster) {
      const normalized = normalizeTeamProfile(raw);
      if (normalized.code === decoded) {
        fallbackMap.set(normalized.code, normalized);
      }
    }
    profile = fallbackMap.get(decoded);
    if (profile) notInSeason = true;
  }

  for (const [clubCode, rCode] of latestRosterCodeByClub) {
    activeRosterToClub.set(rCode, clubCode);
  }

  if (!profile) return null;

  const standings = standingsRaw.map(normalizeTeam);
  const standing = standings.find((s) => s.code === profile.code) ?? null;
  const players = playersRaw
    .map(normalizeTeamPlayer)
    .filter((p) => p.teamCode === profile.code || p.team === profile.name)
    .map((p) => resolveOfficialTeamPlayer(p, nameIndex))
    .sort((a, b) => b.average - a.average);

  return {
    seasons,
    season,
    rounds: sortedRounds,
    round,
    isOverall,
    notInSeason,
    defaultFixtureRound,
    roundCode,
    profile,
    standing,
    players,
    standings,
    matrix: matchMatrix(matrixRaw, activeRosterToClub),
    allFixtures: fixtures,
    fixtures: fixtures.filter(
      (fixture) => fixture.home.clubCode === profile.code || fixture.away.clubCode === profile.code,
    ),
    failures,
    clubs: new Map<string, FixtureClub>(
      standingsRaw.map((raw) => {
        const team = normalizeTeam(raw);
        return [
          team.code,
          { name: team.name, shortName: team.shortName || team.name, logo: team.logo },
        ];
      }),
    ),
    profileIndex: profileMap,
  };
});

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const [{ code }, search] = await Promise.all([params, readQuery(searchParams)]);
  const resolved = await resolveTeam(code, search.season, search.round);
  if (!resolved) return { title: "Team not found" };
  const title = `${resolved.profile.name} — Roster & Stats`;
  const description = `${resolved.profile.name} — roster, coaching staff, team statistics and head-to-head record in the PBA Team League.`;
  return {
    title,
    description,
    alternates: { canonical: `/teams/${encodeURIComponent(resolved.profile.code)}` },
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function TeamDetailPage({ params, searchParams }: PageProps) {
  const { code } = await params;
  const search = await readQuery(searchParams);
  const resolved = await resolveTeam(code, search.season, search.round);
  if (!resolved) notFound();

  const {
    seasons,
    season,
    rounds,
    round,
    isOverall,
    notInSeason,
    defaultFixtureRound,
    roundCode,
    profile,
    standing,
    players,
    standings,
    matrix,
    allFixtures,
    fixtures,
    clubs,
    failures,
    profileIndex,
  } = resolved;

  const clubBasePath = `/teams/${encodeURIComponent(profile.code)}`;
  const seasonRoundQuery = `season=${encodeURIComponent(season.시즌코드)}&round=${encodeURIComponent(roundCode)}`;

  return (
    <>
      <section className="border-b border-border bg-card">
        <div className="wrap pb-6 pt-5">
          <nav className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground" aria-label="Breadcrumb">
            <Link href="/teams" className="inline-flex min-h-[38px] items-center transition-colors hover:text-foreground sm:min-h-0">
              Team League
            </Link>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span aria-hidden="true" className="text-border">/</span>
              <Link
                href={`/teams?${seasonRoundQuery}`}
                className="inline-flex min-h-[38px] items-center transition-colors hover:text-foreground sm:min-h-0"
              >
                {season.시즌명}
              </Link>
            </span>
            <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap">
              <span aria-hidden="true" className="text-border">/</span>
              <span className="truncate text-foreground">{profile.shortName || profile.name}</span>
            </span>
          </nav>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <TeamLogo src={standing?.logo || profile.logo} name={profile.name} size="xl" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold uppercase tracking-[0.1em] text-foreground">
                    <span className={`h-2 w-2 rounded-full ${circuitTone("TEAM").dot}`} aria-hidden="true" />
                    Team League
                  </span>
                  {standing && (
                    <>
                      <span aria-hidden="true" className="text-border">·</span>
                      <span className="font-mono font-semibold text-foreground">Rank #{standing.rank}</span>
                    </>
                  )}
                  <span aria-hidden="true" className="text-border">·</span>
                  <span className="font-mono text-muted-foreground">
                    {isOverall || !round
                      ? "Overall Season"
                      : `${round.포스트여부 === "Y" ? "Postseason · " : ""}Round ${round.라운드}`}
                  </span>
                </div>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  {profile.name}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {profile.base || "Team League"}
                  {profile.coach ? ` · Coach ${profile.coach}` : ""}
                </p>
              </div>
            </div>
            {standing && (
              <dl className="grid grid-cols-3 gap-4 border-t border-border pt-3 sm:flex sm:gap-7 sm:border-t-0 sm:pt-0">
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">Points</dt>
                  <dd className="mono mt-0.5 text-lg font-semibold leading-tight tracking-tight text-[var(--win)]">
                    {grouped(standing.points)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">Record</dt>
                  <dd className="mono mt-0.5 text-lg font-semibold leading-tight tracking-tight text-foreground">
                    {`${standing.wins}–${standing.losses}`}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted-foreground">Set ratio</dt>
                  <dd className="mono mt-0.5 text-lg font-semibold leading-tight tracking-tight text-foreground">
                    {standing.setRatio ? standing.setRatio.toFixed(3) : "—"}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          <div className="mt-5 flex flex-col gap-2 border-t border-border/70 pt-4">
            <FilterRow
              label="Season"
              basePath={clubBasePath}
              paramKey="season"
              active={season.시즌코드}
              params={{}}
              options={seasons.map((s) => ({ value: s.시즌코드, label: s.시즌명 }))}
            />
            {rounds.length > 0 && (
              <FilterRow
                label="Round"
                basePath={clubBasePath}
                paramKey="round"
                active={isOverall ? "0" : round ? String(round.라운드코드) : "0"}
                params={{ season: season.시즌코드 }}
                options={[
                  { value: "0", label: "Overall" },
                  ...rounds.map((r) => ({
                    value: String(r.라운드코드),
                    label: `${r.포스트여부 === "Y" ? "PO " : ""}R${r.라운드}`,
                  })),
                ]}
              />
            )}
          </div>
        </div>
      </section>

      <div className="wrap py-6">
        <DataStatus failures={failures} />
        {standing && <TeamStatGrid team={standing} />}

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_340px]">
          <div className="min-w-0">
            <section>
              <SectionHeading
                eyebrow="Roster"
                title={`${players.length} Players`}
                description={
                  isOverall || !round
                    ? "Sorted by full-season average across singles, doubles and mixed-doubles appearances."
                    : `Sorted by Round ${round.라운드} average across singles, doubles and mixed-doubles appearances.`
                }
              />
              {players.length > 0 ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {players.map((player) => (
                    <Link
                      prefetch={false}
                      key={player.code}
                      href={`/players/${player.code}`}
                      className="group flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 transition-colors hover:bg-accent/40 hover:no-underline"
                    >
                      <PlayerAvatar path={player.photoPath} src={player.photo} name={player.name} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground group-hover:underline">
                          {player.name}
                          {player.isCaptain && (
                            <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                              C
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-muted-foreground">
                          {player.nation} · {player.sets} sets · HR {player.highRun}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-sm font-semibold tabular-nums text-foreground">
                          {average(player.average)}
                        </p>
                        <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                          {percent(player.winRate, 0)} win
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <EmptyState
                  className="mt-4"
                  title={
                    notInSeason
                      ? `${profile.shortName} did not compete in ${season.시즌명}`
                      : standing
                        ? "No roster published"
                        : `${profile.shortName} is not competing this ${isOverall ? "season" : "round"}`
                  }
                  description={
                    notInSeason
                      ? `Switch to another season above or browse the clubs that competed in ${season.시즌명}.`
                      : standing
                        ? `Player data is not available for ${isOverall ? "the full season" : "this round"}.`
                        : `${season.시즌명}${round ? ` round ${round.라운드}` : ""} does not include this club.`
                  }
                  action={
                    <TextLink href={`/teams?${seasonRoundQuery}`}>
                      See {isOverall ? "this season's" : "this round's"} clubs
                    </TextLink>
                  }
                />
              )}
            </section>

            <section className="mt-10">
              {isOverall || !round ? (
                <>
                  <SectionHeading
                    eyebrow="Fixtures"
                    title="Round Schedules"
                    description="Fixtures are organized per round. Pick a round to inspect matchdays and set-by-set bouts."
                    action={
                      defaultFixtureRound ? (
                        <TextLink
                          href={`/teams/matches?season=${encodeURIComponent(season.시즌코드)}&round=${encodeURIComponent(String(defaultFixtureRound.라운드코드))}&club=${encodeURIComponent(profile.code)}`}
                        >
                          Matchday board
                        </TextLink>
                      ) : undefined
                    }
                  />
                  {rounds.length > 0 && !notInSeason ? (
                    <div className="mt-4 flex flex-wrap gap-2 rounded-xl border border-border bg-card p-4">
                      {rounds.map((r) => (
                        <Link
                          key={r.라운드코드}
                          href={`${clubBasePath}?season=${encodeURIComponent(season.시즌코드)}&round=${encodeURIComponent(String(r.라운드코드))}`}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border bg-secondary/50 px-3 py-1.5 font-mono text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px]"
                        >
                          <span>{r.포스트여부 === "Y" ? `Postseason R${r.라운드}` : `Round ${r.라운드}`}</span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      className="mt-4"
                      title={
                        notInSeason
                          ? `${profile.shortName} did not compete in ${season.시즌명}`
                          : "No round fixtures published"
                      }
                    />
                  )}
                </>
              ) : (
                <>
                  <SectionHeading
                    eyebrow="Fixtures"
                    title={`Round ${round.라운드} Schedule`}
                    description="Ordered chronologically by matchday (Day 1 → Day 9)."
                    action={
                      <TextLink
                        href={`/teams/matches?season=${encodeURIComponent(season.시즌코드)}&round=${encodeURIComponent(roundCode)}&club=${encodeURIComponent(profile.code)}`}
                      >
                        Matchday board
                      </TextLink>
                    }
                  />
                  <div className="mt-4">
                    <FixtureList
                      fixtures={fixtures}
                      allRoundFixtures={allFixtures}
                      clubs={clubs}
                      season={season.시즌코드}
                      round={roundCode}
                      grouped={false}
                      order="asc"
                      focusClubCode={profile.code}
                      emptyTitle={
                        standing
                          ? "No fixtures published for this club"
                          : `${profile.shortName} is not competing this round`
                      }
                    />
                  </div>
                </>
              )}
            </section>
          </div>

          <aside className="space-y-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Club Info
              </p>
              <dl className="mt-2.5">
                <KeyValue label="Coach">{profile.coach || "—"}</KeyValue>
                <KeyValue label="Base">{profile.base || "—"}</KeyValue>
                <KeyValue label="Sponsor">{profile.sponsor ? englishSponsor(profile.sponsor) : "—"}</KeyValue>
                <KeyValue label="Season">{season.시즌명}</KeyValue>
                <KeyValue label="Scope">
                  {isOverall || !round
                    ? "Overall Season"
                    : `${round.포스트여부 === "Y" ? "Postseason · " : ""}Round ${round.라운드}`}
                </KeyValue>
              </dl>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border bg-secondary/40 px-4 py-2.5">
                <p className="text-xs font-semibold text-foreground">Head-to-Head Matrix</p>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {isOverall || !round ? `${season.시즌명} · Overall` : `Round ${round.라운드}`}
                </span>
              </div>
              <div className="divide-y divide-border/60">
                {standings
                  .filter((other) => other.code !== profile.code)
                  .map((other) => {
                    const key = [profile.code, other.code].sort().join("|");
                    const cell = matrix.get(key);
                    const ownWins = cell && profile.code <= other.code ? cell.wins : cell?.losses ?? 0;
                    const ownLosses = cell && profile.code <= other.code ? cell.losses : cell?.wins ?? 0;
                    return (
                      <Link
                        key={other.code}
                        href={`/teams/${encodeURIComponent(other.code)}?${seasonRoundQuery}`}
                        className="flex items-center gap-2.5 px-4 py-2.5 transition-colors hover:bg-accent/50 hover:no-underline"
                      >
                        <TeamLogo src={other.logo} name={other.name} size="xs" />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                          {profileIndex.get(other.code)?.shortName ?? other.shortName}
                        </span>
                        <span
                          className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                            !cell
                              ? "text-muted-foreground"
                              : ownWins > ownLosses
                                ? "text-emerald-700 dark:text-emerald-400"
                                : ownWins < ownLosses
                                  ? "text-red-700 dark:text-red-400"
                                  : "text-muted-foreground"
                          }`}
                        >
                          {cell ? `${ownWins}–${ownLosses}` : "—"}
                        </span>
                      </Link>
                    );
                  })}
              </div>
              {!standing && (
                <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
                  {isOverall || !round
                    ? `No meetings recorded for this club in ${season.시즌명}.`
                    : `No meetings recorded for this club in round ${round.라운드}.`}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Navigation
              </p>
              <div className="mt-2.5 flex flex-col gap-2">
                <TextLink href={`/teams?${seasonRoundQuery}`}>Standings &amp; clubs</TextLink>
                <TextLink href={`/teams/players?${seasonRoundQuery}`}>All player statistics</TextLink>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
