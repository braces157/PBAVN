import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getPlayerCareerRank,
  getPlayerChampionships,
  getPlayerSeasonRank,
  getPlayerTourStats,
  readPlayerSeasonStats,
  trackFailures,
} from "@/lib/pba/api";
import { getRequestFailures } from "@/lib/pba/failures";
import { warmInBackground } from "@/lib/pba/http";
import {
  getCurrentSeason,
  getPlayerCached,
  getPlayerTeamClub,
  getSeasonCircuitRanks,
  getSeasonList,
  translateKoreanTourTitle,
} from "@/lib/pba/service";
import {
  hasStatData,
  leagueByCode,
  normalizePlayer,
  normalizePlayerStat,
  statLeagueCode,
  winRate,
} from "@/lib/normalize";
import { average, cleanDisplayText, grouped, ordinal, percent, wonCompact, won } from "@/lib/format";
import { Trophy } from "lucide-react";
import { InitialsPlate, NationPlate } from "@/components/ui/media";
import { SafeImage } from "@/components/ui/safe-image";
import { FollowButton } from "@/components/ui/follow-button";
import { ShareButton } from "@/components/ui/share-button";
import { EmptyState, KeyValue, Panel, TextLink, cn } from "@/components/ui/primitives";
import { FilterRow } from "@/components/domain/filter-bar";
import { ProfileMatchHistory, ProfileMatchHistorySkeleton } from "@/components/domain/player-match-history";
import { TourTrendChart, type TourTrendPoint } from "@/components/domain/tour-trend-chart";
import { DataStatus } from "@/components/site/data-status";
import { isValidMemCode } from "@/lib/security";
import { findUmbPresenceForPbaPlayer } from "@/lib/umb/service";
import type { UmbMatch, UmbMatchPlayer, UmbPlayerBridge } from "@/lib/umb/types";

export const revalidate = 900;

interface PageProps {
  params: Promise<{ memCode: string }>;
  searchParams: Promise<{ season?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { memCode } = await params;
  if (!isValidMemCode(memCode)) return { title: "Player not found" };
  const raw = await getPlayerCached(memCode);
  if (!raw) return { title: "Player not found" };
  const player = normalizePlayer(raw);
  const title = `${player.name} — Stats & Profile`;
  const description = `${player.name} — 3-cushion season averages, high runs, win rates, bank-shot accuracy, tour results and prize money.`;
  return {
    title,
    description,
    alternates: { canonical: `/players/${encodeURIComponent(player.code)}` },
    openGraph: { title, description, type: "profile" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function PlayerProfilePage({ params, searchParams }: PageProps) {
  const { memCode } = await params;
  if (!isValidMemCode(memCode)) notFound();
  const { season: seasonParam } = await searchParams;

  const [raw, seasons, currentSeason] = await Promise.all([
    getPlayerCached(memCode),
    getSeasonList(),
    getCurrentSeason(),
  ]);
  if (!raw) notFound();

  const player = normalizePlayer(raw);
  const league = leagueByCode(player.league);
  const pbaType = statLeagueCode(player.league);

  const requestedSeason =
    seasonParam && seasons.some((s) => s.SeasonCode === seasonParam) ? seasonParam : null;
  let seasonCode = requestedSeason ?? currentSeason.SeasonCode;
  const candidates = requestedSeason
    ? []
    : seasons.filter((s) => s.SeasonCode !== currentSeason.SeasonCode).slice(0, 4);

  let seasonStat;
  let firstAnswered = true;
  let fallbackUnavailable = false;
  let tourStats;
  let championships;
  let seasonRank;
  let careerRank;
  let circuitRanks;
  let teamClub;
  let failures: string[];

  if (requestedSeason) {
    // Explicit season switch: run every read in one parallel batch (zero waterfall).
    const bundled = await trackFailures(async () => {
      const [first, ts, champs, sRank, cRank, cRanks, club] = await Promise.all([
        readPlayerSeasonStats({ memCode, seasonCode, pbaType }),
        getPlayerTourStats({ memCode, seasonCode, pbaType }),
        getPlayerChampionships(memCode),
        getPlayerSeasonRank({ memCode, seasonCode, pbaType }),
        getPlayerCareerRank(memCode),
        getSeasonCircuitRanks(seasonCode, pbaType),
        getPlayerTeamClub(memCode),
      ]);
      return { first, ts, champs, sRank, cRank, cRanks, club, failures: getRequestFailures() };
    });
    firstAnswered = bundled.first.answered;
    seasonStat = bundled.first.stat;
    tourStats = bundled.ts;
    championships = bundled.champs;
    seasonRank = bundled.sRank;
    careerRank = bundled.cRank;
    circuitRanks = bundled.cRanks;
    teamClub = bundled.club;
    failures = bundled.failures;
  } else {
    // Default load: start season-independent reads alongside season probing.
    const [first, probes, champs, cRank, club] = await Promise.all([
      readPlayerSeasonStats({ memCode, seasonCode, pbaType }),
      Promise.all(
        candidates.map((candidate) =>
          readPlayerSeasonStats({ memCode, seasonCode: candidate.SeasonCode, pbaType }),
        ),
      ),
      getPlayerChampionships(memCode),
      getPlayerCareerRank(memCode),
      getPlayerTeamClub(memCode),
    ]);
    firstAnswered = first.answered;
    seasonStat = first.stat;
    championships = champs;
    careerRank = cRank;
    teamClub = club;
    if (first.answered && !requestedSeason && !hasStatData(normalizePlayerStat(seasonStat))) {
      const winnerIndex = probes.findIndex(
        (probe) => probe.answered && hasStatData(normalizePlayerStat(probe.stat)),
      );
      const firstFailure = probes.findIndex((probe) => !probe.answered);
      fallbackUnavailable = firstFailure >= 0 && (winnerIndex < 0 || firstFailure < winnerIndex);
      if (winnerIndex >= 0 && !fallbackUnavailable) {
        seasonCode = candidates[winnerIndex].SeasonCode;
        seasonStat = probes[winnerIndex].stat;
      }
    }
    const baseCheck = hasStatData(normalizePlayerStat(seasonStat));
    [tourStats, seasonRank, circuitRanks, failures] = await trackFailures(async () => {
      const [ts, sRank, cRanks] = await Promise.all([
        getPlayerTourStats({ memCode, seasonCode, pbaType }),
        getPlayerSeasonRank({ memCode, seasonCode, pbaType }),
        baseCheck ? getSeasonCircuitRanks(seasonCode, pbaType) : Promise.resolve(new Map()),
      ]);
      return [ts, sRank, cRanks, getRequestFailures()] as const;
    });
  }

  // Silently warm adjacent visible seasons so clicking another Season chip hits RAM immediately.
  const otherSeasons = seasons.slice(0, 5).filter((s) => s.SeasonCode !== seasonCode);
  if (otherSeasons.length > 0) {
    warmInBackground(`player-seasons:${memCode}:${pbaType}`, () =>
      Promise.all(
        otherSeasons.flatMap((s) => [
          readPlayerSeasonStats({ memCode, seasonCode: s.SeasonCode, pbaType }),
          getPlayerTourStats({ memCode, seasonCode: s.SeasonCode, pbaType }),
          getPlayerSeasonRank({ memCode, seasonCode: s.SeasonCode, pbaType }),
          getSeasonCircuitRanks(s.SeasonCode, pbaType),
        ]),
      ),
    );
  }

  const baseLine = normalizePlayerStat(seasonStat);
  const hasData = hasStatData(baseLine);

  const computedRanks = circuitRanks.get(memCode);
  const line = computedRanks
    ? {
        ...baseLine,
        ranks: {
          ...baseLine.ranks,
          winRate: baseLine.ranks.winRate || computedRanks.winRate,
          points: baseLine.ranks.points || computedRanks.points,
          shootoutRate: baseLine.ranks.shootoutRate || computedRanks.shootoutRate,
        },
      }
    : baseLine;
  // Circuit field size lets ranks read as "28th of 132" with a percentile cue.
  const fieldSize = circuitRanks.size;
  const careerMatches = player.wins + player.losses;
  const careerEvents = careerRank ? Number(careerRank.참가횟수) || 0 : 0;
  const seasonUnavailable = !firstAnswered || fallbackUnavailable;
  const rate = winRate(player);
  const age = (() => {
    if (!player.birth) return null;
    const born = new Date(player.birth);
    if (Number.isNaN(born.getTime())) return null;
    const now = new Date();
    const years = now.getFullYear() - born.getFullYear();
    const beforeBirthday =
      now.getMonth() < born.getMonth() ||
      (now.getMonth() === born.getMonth() && now.getDate() < born.getDate());
    return beforeBirthday ? years - 1 : years;
  })();

  const seasonTitle = seasons.find((s) => s.SeasonCode === seasonCode)?.SeasonTitle ?? seasonCode;
  const currentSeasonTitle = currentSeason.SeasonTitle || currentSeason.SeasonCode;
  const autoFallbackFrom =
    !requestedSeason && seasonCode !== currentSeason.SeasonCode ? currentSeasonTitle : null;
  const lastName = player.name.trim().split(/\s+/).slice(-1)[0] ?? player.name;
  const matchesHref = `/players/${encodeURIComponent(player.code)}/matches?season=${encodeURIComponent(seasonCode)}`;

  const trendPoints: TourTrendPoint[] = [...tourStats]
    .reverse()
    .map((tour, idx) => {
      const stat = normalizePlayerStat(tour);
      const title = translateKoreanTourTitle(tour.TourTitleEn || tour.TourTitle) || `Tour ${idx + 1}`;
      return {
        id: `${tour.TourCode ?? idx}-${idx}`,
        title,
        shortLabel: shortTourLabel(title, idx + 1),
        avg: stat.average,
        hr: stat.highRun,
        matches: stat.matches,
        prize: wonCompact(tour.상금),
      };
    });

  return (
    <>
      <section
        id="overview"
        className="relative scroll-mt-24 border-b border-zinc-800/80 bg-zinc-950 text-zinc-50"
      >
        <div className="wrap relative">
          <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
            <nav className="flex items-center gap-1.5 text-xs text-zinc-400" aria-label="Breadcrumb">
              <Link href="/players" className="transition-colors hover:text-zinc-100">
                Players
              </Link>
              <span aria-hidden="true" className="text-zinc-700">/</span>
              <Link href={`/players?league=${player.league}`} className="transition-colors hover:text-zinc-100">
                {league.name}
              </Link>
              <span aria-hidden="true" className="text-zinc-700">/</span>
              <span className="text-zinc-200">{player.name}</span>
            </nav>

            <div className="flex flex-wrap items-center gap-2">
              <FollowButton
                dark
                player={{
                  code: player.code,
                  name: player.name,
                  circuit: league.name,
                  nation: player.nation,
                }}
                className="h-10 w-10 rounded-lg sm:h-8 sm:w-auto sm:gap-1.5 sm:px-2.5 sm:text-xs sm:font-medium sm:after:content-['Follow'] sm:aria-pressed:after:content-['Following']"
              />
              <ShareButton
                dark
                title={`${player.name} — PBA Hub`}
                text={`${player.name} · Career AVG ${average(player.average)}, HR ${grouped(player.highRun)}`}
              />
              <HeroButton href={matchesHref}>Match history</HeroButton>
              <HeroButton href={`/compare?a=${player.code}`} primary>
                Compare H2H
              </HeroButton>
            </div>
          </div>

          <div className="pb-7 pt-5 sm:grid sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end sm:gap-7 sm:pt-6">
            <div className="flex items-center gap-4 sm:contents">
              <div className="relative shrink-0">
                <div className="relative aspect-[4/5] w-[76px] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 sm:w-[152px]">
                  <div className="absolute inset-0">
                    <InitialsPlate name={player.name} dark />
                  </div>
                  <SafeImage
                    path={player.photoPath}
                    src={player.photoLarge ?? player.photo}
                    width={320}
                    alt=""
                    loading="eager"
                    revealOnLoad
                    className="relative z-10 h-full w-full object-cover object-top"
                    fallback={null}
                  />
                </div>
              </div>

              <div className="min-w-0 flex-1 sm:hidden">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-200">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-2 w-2 rounded-full",
                        player.league.startsWith("LPBA")
                          ? "bg-pink-400"
                          : player.league === "PBA2" || player.league === "PBA3"
                            ? "bg-amber-400"
                            : "bg-blue-400",
                      )}
                    />
                    {league.name}
                  </span>
                  {championships.length > 0 && (
                    <a
                      href="#titles"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-400"
                    >
                      <Trophy className="h-3 w-3" aria-hidden="true" />
                      {championships.length}
                    </a>
                  )}
                </div>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
                  {player.name}
                </h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400">
                  {player.nameKo && <span className="font-medium text-zinc-200">{player.nameKo}</span>}
                  <NationPlate code={player.nation} dark />
                  {age !== null && <span className="font-mono tabular-nums">{age} yrs</span>}
                </p>
              </div>
            </div>

            <div className="min-w-0">
              <div className="hidden sm:block">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-200">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-2 w-2 rounded-full",
                        player.league.startsWith("LPBA")
                          ? "bg-pink-400"
                          : player.league === "PBA2" || player.league === "PBA3"
                            ? "bg-amber-400"
                            : "bg-blue-400",
                      )}
                    />
                    {league.name}
                  </span>
                  <span aria-hidden="true" className="text-zinc-700">/</span>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    {player.gender === "F" ? "Women" : "Men"}
                  </span>
                  {teamClub && (
                    <>
                      <span aria-hidden="true" className="text-zinc-700">·</span>
                      <Link
                        href={`/teams/${encodeURIComponent(teamClub.teamCode)}?season=${encodeURIComponent(teamClub.seasonCode)}`}
                        className="inline-flex items-center gap-1 font-medium text-zinc-300 underline-offset-4 transition-colors hover:text-white hover:underline"
                      >
                        <span>{teamClub.teamName}</span>
                        <span aria-hidden="true" className="text-[10px] text-zinc-400">↗</span>
                      </Link>
                    </>
                  )}
                  {championships.length > 0 && (
                    <>
                      <span aria-hidden="true" className="text-zinc-700">·</span>
                      <a
                        href="#titles"
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-400 underline-offset-4 transition-colors hover:text-amber-300 hover:underline"
                      >
                        <Trophy className="h-3 w-3" aria-hidden="true" />
                        {championships.length} {championships.length === 1 ? "title" : "titles"}
                      </a>
                    </>
                  )}
                </div>

                <h1 className="mt-2.5 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                  {player.name}
                </h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-zinc-400">
                  {player.nameKo && <span className="font-medium text-zinc-200">{player.nameKo}</span>}
                  <NationPlate code={player.nation} dark />
                  {age !== null && <span className="font-mono text-xs tabular-nums">{age} yrs</span>}
                  <span className="font-mono text-xs tabular-nums text-zinc-400">ID {player.code}</span>
                </p>
              </div>
              {teamClub && (
                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400 sm:hidden">
                  <Link
                    href={`/teams/${encodeURIComponent(teamClub.teamCode)}?season=${encodeURIComponent(teamClub.seasonCode)}`}
                    className="inline-flex items-center gap-1 font-medium text-zinc-300 hover:text-white"
                  >
                    <span>{teamClub.teamName}</span>
                    <span aria-hidden="true" className="text-[10px]">↗</span>
                  </Link>
                  <span aria-hidden="true" className="text-zinc-700">·</span>
                  <span className="font-mono text-[11px] tabular-nums">ID {player.code}</span>
                </div>
              )}

              <dl className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60 sm:mt-5 lg:grid-cols-5">
                <HeroStat label="Career avg" value={average(player.average)} highlight />
                <HeroStat label="High run" value={grouped(player.highRun)} />
                <HeroStat label="Win rate" value={percent(rate, 1)} hint={`${player.wins}W – ${player.losses}L`} />
                <HeroStat
                  label="Career prize"
                  value={wonCompact(player.prize)}
                  hint={player.prizeRank > 0 ? `Rank #${player.prizeRank}` : undefined}
                />
                <HeroStat
                  label="Ranking pts"
                  value={grouped(player.points)}
                  hint={player.pointsRank > 0 ? `Rank #${player.pointsRank}` : undefined}
                />
              </dl>
            </div>
          </div>
        </div>
      </section>

      <div className="wrap py-6">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-6">
            <div id="season" className="scroll-mt-24 space-y-4">
              <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Season statistics
                  </p>
                  <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">{seasonTitle}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Official PBA season aggregate across all recorded events.
                  </p>
                </div>
                <FilterRow
                  label="Season"
                  basePath={`/players/${memCode}`}
                  paramKey="season"
                  active={seasonCode}
                  params={{}}
                  options={seasons.map((s) => ({
                    value: s.SeasonCode,
                    label: s.SeasonTitle || s.SeasonCode,
                  }))}
                />
              </div>

              {autoFallbackFrom && (
                <p className="rounded-lg border border-border bg-secondary/50 px-3.5 py-2 text-xs text-muted-foreground">
                  No <span className="font-medium text-foreground">{autoFallbackFrom}</span> matches logged yet — showing most recent active season (<span className="font-medium text-foreground">{seasonTitle}</span>).
                </p>
              )}

              {hasData ? (
                <>
                  <Panel>
                    <div className="grid grid-cols-2 md:grid-cols-4">
                      <HeadlineStat label="Average" value={average(line.average)} rank={line.ranks.average} field={fieldSize} accent />
                      <HeadlineStat label="High run" value={grouped(line.highRun)} rank={line.ranks.highRun} field={fieldSize} />
                      <HeadlineStat label="Win rate" value={percent(line.winRate)} rank={line.ranks.winRate} field={fieldSize} />
                      <HeadlineStat label="Caroms scored" value={grouped(line.points)} rank={line.ranks.points} field={fieldSize} />
                    </div>
                    <div className="grid gap-x-8 gap-y-4 border-t border-border bg-secondary/40 px-4 py-4 md:grid-cols-2">
                      <RecordBar label="Match record" wins={line.wins} losses={line.losses} />
                      <RecordBar label="Set record" wins={line.setWins} losses={line.setLosses} />
                    </div>
                  </Panel>

                  <div className="grid gap-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                    <Panel title="Shot profile" meta="success rate · circuit rank">
                      <ul className="divide-y divide-border/60">
                        <RateRow
                          label="Bank shot"
                          shortHint="2-pt bank share"
                          hint="Share of total points scored via 2-point bank shots."
                          value={line.bankShotRate}
                          rank={line.ranks.bankShotRate}
                          field={fieldSize}
                        />
                        <RateRow
                          label="First shot"
                          shortHint="Opening break"
                          hint="Success rate on the opening break/first shot of an inning."
                          value={line.firstShotRate}
                          rank={line.ranks.firstShotRate}
                          field={fieldSize}
                        />
                        <RateRow
                          label="Attack success"
                          shortHint="Shots scored"
                          hint="Percentage of all shot attempts scored."
                          value={line.attackRate}
                          rank={line.ranks.attackRate}
                          field={fieldSize}
                        />
                        <RateRow
                          label="Long run"
                          shortHint="5+ pt streaks"
                          hint="Frequency of high-scoring 5+ point runs."
                          value={line.longRunRate}
                          rank={line.ranks.longRunRate}
                          field={fieldSize}
                        />
                        <RateRow
                          label="Shootout"
                          shortHint="2–2 sudden death"
                          hint="Win rate in sudden-death 2–2 shootouts (R128/R64)."
                          value={line.shootoutRate}
                          rank={line.ranks.shootoutRate}
                          field={fieldSize}
                        />
                      </ul>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 bg-secondary/40 px-4 py-2 text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <span aria-hidden="true" className="h-1.5 w-3 rounded-full bg-amber-500" />
                          Top 3
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span aria-hidden="true" className="h-1.5 w-3 rounded-full bg-emerald-500" />
                          Top 25%
                        </span>
                        <span className="ml-auto">
                          <Link href="/about#rules" className="font-medium text-[var(--pba)] hover:underline">
                            Glossary →
                          </Link>
                        </span>
                      </p>
                    </Panel>

                    <Panel title="Volume">
                      <div className="grid grid-cols-2 gap-px bg-border/60">
                        <VolumeCell label="Matches" value={grouped(line.matches)} />
                        <VolumeCell label="Innings" value={grouped(line.innings)} />
                        <VolumeCell
                          label="Innings / match"
                          value={line.matches ? (line.innings / line.matches).toFixed(1) : "—"}
                        />
                        <VolumeCell
                          label="Sets played"
                          value={line.setWins + line.setLosses > 0 ? grouped(line.setWins + line.setLosses) : "—"}
                        />
                        <VolumeCell label="One-point scores" value={grouped(line.onePoint)} />
                        <VolumeCell label="Two-point scores" value={grouped(line.twoPoint)} />
                      </div>
                    </Panel>
                  </div>
                </>
              ) : seasonUnavailable ? (
                <DataStatus failures={failures.length > 0 ? failures : ["season statistics"]} />
              ) : (
                <EmptyState
                  title="No recorded statistics"
                  description={`This player has no ${league.name} match data logged for the selected season. Try an earlier season above.`}
                />
              )}
            </div>

            <Suspense fallback={<ProfileMatchHistorySkeleton seasonTitle={seasonTitle} />}>
              <ProfileMatchHistory
                memCode={memCode}
                playerName={player.name}
                nameEn={raw.PlayerNameEN}
                nameEnShort={raw.PlayerNameENShort}
                seasonCode={seasonCode}
                seasonTitle={seasonTitle}
                pbaType={pbaType}
                maxEvents={3}
                seasonMatches={hasData ? line.matches : undefined}
                seasonWins={hasData ? line.wins : undefined}
                seasonLosses={hasData ? line.losses : undefined}
              />
            </Suspense>

            {tourStats.length > 0 && (
              <Panel
                id="events"
                className="scroll-mt-24"
                title="Tour-by-tour results"
                meta={`${tourStats.length} ${tourStats.length === 1 ? "event" : "events"} · ${seasonTitle}`}
              >
                <TourTrendChart points={trendPoints} seasonAverage={line.average} />
                <div className="overflow-x-auto">
                  <table className="stat-table">
                    <thead>
                      <tr>
                        <th className="!text-left">Tour</th>
                        <th>Avg</th>
                        <th className="hidden sm:table-cell">HR</th>
                        <th className="hidden sm:table-cell">Matches</th>
                        <th className="hidden md:table-cell">Bank</th>
                        <th className="hidden md:table-cell">Attack</th>
                        <th>Prize</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tourStats.map((tour) => {
                        const stat = normalizePlayerStat(tour);
                        const aboveSeason = hasData && stat.average >= line.average;
                        return (
                          <tr key={`${tour.TourCode}-${tour.TourTitleEn}`}>
                            <td className="!text-left">
                              <span className="block min-w-[180px] text-[12.5px] font-medium leading-snug text-foreground">
                                {translateKoreanTourTitle(tour.TourTitleEn || tour.TourTitle)}
                              </span>
                            </td>
                            <td
                              className={cn(
                                "font-bold",
                                aboveSeason ? "text-emerald-700 dark:text-emerald-400" : "text-foreground",
                              )}
                            >
                              {average(stat.average)}
                            </td>
                            <td className="hidden sm:table-cell">{grouped(stat.highRun)}</td>
                            <td className="hidden text-muted-foreground sm:table-cell">{grouped(stat.matches)}</td>
                            <td className="hidden text-muted-foreground md:table-cell">{percent(stat.bankShotRate)}</td>
                            <td className="hidden text-muted-foreground md:table-cell">{percent(stat.attackRate)}</td>
                            <td className="font-semibold">{wonCompact(tour.상금)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {hasData && (
                  <p className="border-t border-border px-2.5 py-2 text-[11px] text-muted-foreground">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">Green</span> averages beat the season average of{" "}
                    {average(line.average)}.
                  </p>
                )}
              </Panel>
            )}
          </div>

          <aside id="career" className="min-w-0 scroll-mt-24 space-y-4">
            {seasonRank && (
              <Panel title="Season standing" meta={seasonTitle}>
                <div className="grid grid-cols-2 divide-x divide-border/60">
                  <div className="px-4 py-3.5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Ranking pts</p>
                    <p className="mt-1 font-mono text-xl font-semibold leading-none tabular-nums text-foreground">
                      {grouped(seasonRank.랭킹포인트)}
                    </p>
                    <PlaceTag value={seasonRank.랭킹포인트순위} />
                  </div>
                  <div className="px-4 py-3.5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Prize money</p>
                    <p className="mt-1 font-mono text-xl font-semibold leading-none tabular-nums text-foreground">
                      {wonCompact(seasonRank.상금)}
                    </p>
                    <PlaceTag value={seasonRank.상금순위} />
                  </div>
                </div>
                <dl className="border-t border-border/60 px-4">
                  <KeyValue label="Events entered">{grouped(seasonRank.참가대회)}</KeyValue>
                  <KeyValue label="Titles">{grouped(seasonRank.우승횟수)}</KeyValue>
                </dl>
              </Panel>
            )}

            <Panel title="Career totals">
              <dl className="px-4">
                {careerRank && <KeyValue label="Events entered">{grouped(careerRank.참가횟수)}</KeyValue>}
                <KeyValue label="Titles">
                  <span className="font-semibold text-amber-700 dark:text-amber-400">{grouped(championships.length)}</span>
                </KeyValue>
                {careerEvents > 0 && championships.length > 0 && (
                  <KeyValue label="Title rate">
                    <span className="font-mono tabular-nums">
                      {percent((championships.length / careerEvents) * 100, 1)}
                      <span className="text-muted-foreground"> of events</span>
                    </span>
                  </KeyValue>
                )}
                {careerMatches > 0 && (
                  <KeyValue label="Match record">
                    <span className="font-mono tabular-nums">
                      <span className="text-emerald-700 dark:text-emerald-400">{grouped(player.wins)}W</span>
                      <span className="mx-1 text-muted-foreground">–</span>
                      <span className="text-rose-700 dark:text-rose-400">{grouped(player.losses)}L</span>
                    </span>
                  </KeyValue>
                )}
                <KeyValue label="Career prize">
                  <span className="font-semibold text-foreground">{won(player.prize)}</span>
                </KeyValue>
                {careerEvents > 0 && player.prize > 0 && (
                  <KeyValue label="Prize / event">
                    <span className="font-mono tabular-nums">{wonCompact(player.prize / careerEvents)}</span>
                  </KeyValue>
                )}
              </dl>
            </Panel>

            {championships.length > 0 && (
              <Panel id="titles" className="scroll-mt-24" title="Titles" meta={championships.length}>
                <ul className="divide-y divide-border/60">
                  {championships.map((title, index) => (
                    <li
                      key={`${title.SeasonCode}-${title.TourTitleEn}-${index}`}
                      className="flex items-start gap-2.5 px-4 py-3"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400"
                      >
                        <Trophy className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium leading-snug text-foreground">
                          {cleanDisplayText(title.TourTitleEn) || translateKoreanTourTitle(title.TourTitle)}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                          {title.SeasonTitle}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            <Suspense fallback={null}>
              <UmbCareerCard
                nameKo={player.nameKo || null}
                nameEn={cleanDisplayText(raw.PlayerNameEN) || (player.name !== "—" ? player.name : null)}
                nation={player.nation !== "—" ? player.nation : null}
              />
            </Suspense>

            <Panel title="Profile">
              <dl className="px-4">
                {player.nameKo && <KeyValue label="Korean name">{player.nameKo}</KeyValue>}
                <KeyValue label="Nation">
                  <NationPlate code={player.nation} />
                </KeyValue>
                {player.birth && (
                  <KeyValue label="Born">
                    <span className="font-mono tabular-nums">
                      {player.birth}
                      {age !== null && <span className="text-muted-foreground"> · {age} yrs</span>}
                    </span>
                  </KeyValue>
                )}
                <KeyValue label="Circuit">{league.name}</KeyValue>
                <KeyValue label="Member code">
                  <span className="font-mono tabular-nums">{player.code}</span>
                </KeyValue>
              </dl>
              <div className="flex flex-col gap-1.5 border-t border-border/60 bg-secondary/40 px-4 py-3">
                <TextLink href={matchesHref}>All matches by {lastName}</TextLink>
                <TextLink href={`/compare?a=${player.code}`}>Compare head-to-head</TextLink>
              </div>
            </Panel>
          </aside>
        </div>
      </div>
    </>
  );
}

function shortTourLabel(title: string, fallbackIndex: number): string {
  const clean = cleanDisplayText(title);
  if (!clean) return `T${fallbackIndex}`;
  if (/world\s*championship/i.test(clean)) return "World";
  const dreamMatch = /dream(?:\s+tour)?\s+(?:(\d+)(?:st|nd|rd|th)|(opening)|(final))/i.exec(clean);
  if (dreamMatch) {
    if (dreamMatch[2]) return "Dream 1";
    if (dreamMatch[3]) return "Dream F";
    if (dreamMatch[1]) return `Dream ${dreamMatch[1]}`;
  }
  const chalMatch = /challeng?e(?:\s+tour)?\s+(?:(\d+)(?:st|nd|rd|th)|(opening)|(final))/i.exec(clean);
  if (chalMatch) {
    if (chalMatch[2]) return "Chl 1";
    if (chalMatch[3]) return "Chl F";
    if (chalMatch[1]) return `Chl ${chalMatch[1]}`;
  }
  const stripped = clean
    .replace(/Recreation area for Nationals\s*/i, "")
    .replace(/Eco-Friendly Building Materials\s*/i, "")
    .replace(/The Mishik Artisan Ramen\s*/i, "")
    .replace(/\b(LPBA|PBA)\b/gi, "")
    .replace(/\b(World\s+)?Championsh?i?p?s?\b/gi, "")
    .replace(/\b(Charity|Opening|Tour|Hangawi|VÉRITÉ HOMME|Savings Bank|Financial Capital|Resort|rent-a-car)\b/gi, "")
    .replace(/\b20\d{2}(-\d{2,4})?\b/g, "")
    .replace(/\b\d{2}-\d{2}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/nh\s*nonghyup|nhcard/i.test(stripped)) return "NH Card";
  if (/crown\s*haitai/i.test(stripped)) return "Crown";
  if (/hana\s*card/i.test(stripped)) return "Hana";
  if (/woori/i.test(stripped)) return "Woori";
  if (/welcome/i.test(stripped)) return "Welcome";
  if (/high1/i.test(stripped)) return "High1";
  if (/huons/i.test(stripped)) return "Huons";
  if (/harim/i.test(stripped)) return "Harim";
  if (/blueone/i.test(stripped)) return "BlueOne";
  if (/hanoi/i.test(stripped)) return "Hanoi";
  if (/^sk\b/i.test(stripped)) return "SK";
  if (/^sy\b/i.test(stripped)) return "SY";
  if (/^ts\b/i.test(stripped)) return "TS";
  const firstWord = stripped.split(/\s+/)[0] ?? "";
  if (firstWord.length >= 2) {
    return firstWord.length > 9 ? `${firstWord.slice(0, 8)}…` : firstWord;
  }
  return `T${fallbackIndex}`;
}

function rankTone(rank?: number, field?: number): "top" | "strong" | null {
  if (!rank || rank <= 0) return null;
  if (rank <= 3) return "top";
  if (field && field >= 8 && rank <= field && rank / field <= 0.25) return "strong";
  return null;
}

function HeroButton({ href, children, primary = false }: { href: string; children: ReactNode; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex h-10 items-center rounded-lg px-3 text-xs font-medium transition-colors hover:no-underline sm:h-8",
        primary
          ? "bg-white text-zinc-950 hover:bg-zinc-200"
          : "border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 hover:text-white",
      )}
    >
      {children}
    </Link>
  );
}

function HeroStat({
  label,
  value,
  hint,
  highlight = false,
}: {
  label: string;
  value: string;
  hint?: string;
  highlight?: boolean;
}) {
  return (
    <div className="border-b border-r border-zinc-800 px-4 py-3.5 even:border-r-0 last:col-span-2 last:border-b-0 last:border-r-0 lg:border-b-0 lg:even:border-r lg:last:col-span-1">
      <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">{label}</dt>
      <dd
        className={cn(
          "mt-1 font-mono text-2xl font-semibold leading-none tabular-nums",
          highlight ? "text-emerald-400" : "text-white",
        )}
      >
        {value}
      </dd>
      {hint && <dd className="mt-1 font-mono text-[11px] tabular-nums text-zinc-400">{hint}</dd>}
    </div>
  );
}

function RankText({ rank }: { rank?: number }) {
  if (!rank) return null;
  if (rank <= 3) {
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums",
          rank === 1 ? "bg-foreground text-background" : "bg-secondary text-foreground",
        )}
      >
        {ordinal(rank)}
      </span>
    );
  }
  return <span className="font-mono text-[11px] font-medium tabular-nums text-muted-foreground">{ordinal(rank)}</span>;
}

function HeadlineStat({
  label,
  value,
  rank,
  field,
  accent = false,
}: {
  label: string;
  value: string;
  rank?: number;
  field?: number;
  accent?: boolean;
}) {
  const knownField = rank && field && rank <= field ? field : 0;
  const topShare = knownField && rank ? Math.max(1, Math.ceil((rank / knownField) * 100)) : 0;
  return (
    <div className="border-b border-r border-border/60 px-4 py-4 even:border-r-0 md:border-b-0 md:even:border-r md:last:border-r-0">
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1.5 font-mono text-2xl font-semibold leading-none tabular-nums sm:text-3xl",
          accent ? "text-emerald-700 dark:text-emerald-400" : "text-foreground",
        )}
      >
        {value}
      </p>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
        {rank ? (
          <>
            <RankText rank={rank} />
            <span>{knownField ? `of ${grouped(knownField)}` : "on circuit"}</span>
            {topShare > 0 && topShare <= 25 && (
              <span className="rounded bg-emerald-500/10 px-1 py-px font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                Top {topShare}%
              </span>
            )}
          </>
        ) : (
          <span>—</span>
        )}
      </p>
    </div>
  );
}

function RecordBar({ label, wins, losses }: { label: string; wins: number; losses: number }) {
  const total = wins + losses;
  const share = total ? (wins / total) * 100 : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="font-mono text-xs font-semibold tabular-nums">
          <span className="text-emerald-700 dark:text-emerald-400">{wins}W</span>
          <span className="mx-1 text-muted-foreground">–</span>
          <span className="text-rose-700 dark:text-rose-400">{losses}L</span>
          <span className="ml-2 text-muted-foreground">{total ? `${share.toFixed(0)}%` : "—"}</span>
        </p>
      </div>
      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

function RateRow({
  label,
  shortHint,
  hint,
  value,
  rank,
  field,
}: {
  label: string;
  shortHint?: string;
  hint?: string;
  value: number;
  rank?: number;
  field?: number;
}) {
  const width = Math.max(0, Math.min(100, value || 0));
  const tone = rankTone(rank, field);
  return (
    <li className="grid grid-cols-[120px_minmax(0,1fr)_54px_42px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-secondary/40">
      <div className="min-w-0">
        {hint ? (
          <abbr
            title={hint}
            className="block truncate text-[13px] font-medium text-foreground underline-offset-4 decoration-dotted hover:underline"
          >
            {label}
          </abbr>
        ) : (
          <span className="block truncate text-[13px] font-medium text-foreground">{label}</span>
        )}
        {shortHint && (
          <span className="block truncate text-[10.5px] leading-tight text-muted-foreground">
            {shortHint}
          </span>
        )}
      </div>
      <span className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
        <span
          className={cn(
            "block h-full rounded-full",
            tone === "top" ? "bg-amber-500" : tone === "strong" ? "bg-emerald-500" : "bg-foreground/60",
          )}
          style={{ width: `${width}%` }}
        />
      </span>
      <span className="text-right font-mono text-xs font-semibold tabular-nums text-foreground">{percent(value)}</span>
      <span className="text-right">
        <RankText rank={rank} />
      </span>
    </li>
  );
}

function VolumeCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-lg font-semibold leading-none tabular-nums text-foreground">{value}</p>
    </div>
  );
}

function PlaceTag({ value }: { value: number | string | null | undefined }) {
  const n = Number(value);
  if (!n) return <p className="mt-1.5 text-xs text-muted-foreground">—</p>;
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
      <RankText rank={n} />
      <span>place</span>
    </p>
  );
}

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

async function UmbCareerCard({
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
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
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
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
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
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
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
                            "mono inline-grid h-4 w-4 shrink-0 place-items-center rounded text-[10px] font-bold",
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
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                          Upcoming
                        </span>
                      ) : (
                        <>
                          <span className="font-semibold text-foreground">{scoreLine}</span>
                          {self && self.average !== null && self.average > 0 && (
                            <span className="text-[11px] text-muted-foreground">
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
