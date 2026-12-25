import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { IN_PLAY, getScorecard, getSetInnings } from "@/lib/pba/scoreboard";
import { getPlayerCards } from "@/lib/pba/player-cards";
import { getTourTitleIndex, resolveMatchPlayerCodes } from "@/lib/pba/service";
import {
  analyseSet,
  compareTotals,
  isSingleGamePointsMatch,
  matchScoreLabel,
  summariseMatch,
  type AnalysedSet,
} from "@/lib/match";
import { youtubeWatchUrl } from "@/lib/format";
import { MatchHeader, MatchTotals } from "@/components/domain/match/match-summary";
import { LiveMatchRefresher } from "@/components/domain/match/live-match-refresher";
import { matchBalls } from "@/lib/ball";
import { matchHighlights } from "@/lib/match-highlights";
import { MatchHighlights } from "@/components/domain/match/match-highlights";
import { ScorecardSets } from "@/components/domain/match/set-panel";
import { ShotVod } from "@/components/domain/match/shot-vod";
import { findReplay, replayPath } from "@/lib/replay-store";
import { ShareButton } from "@/components/ui/share-button";
import { EmptyState, TextLink } from "@/components/ui/primitives";
import type { MatchTotalRow } from "@/lib/pba/scoreboard";

export const revalidate = 300;

const OFFICIAL = "https://app.pbatour.org/mob/contest_new/admin_en/live_info_setview.asp";

type Params = { pstCode: string };
type Search = "tour" | "seq" | "round" | "watch" | "live";

interface LoadedMatch {
  analysed: AnalysedSet[];
  totals: MatchTotalRow[];
}

const ROUND = /^[A-Za-z0-9 -]{1,24}$/;
const PST_CODE = /^\d{1,12}$/;

function readContext(search: Partial<Record<Search, string>>) {
  const tourCode = /^\d{1,6}$/.test(search.tour ?? "") ? search.tour! : null;
  const title = tourCode ? getTourTitleIndex().get(tourCode)?.titleEn ?? null : null;
  const eventSeq = /^[A-Za-z0-9_-]{1,32}$/.test(search.seq ?? "") ? search.seq! : null;
  // Links write round spaces as `_` (see matchContextHref); older shared links carry real spaces.
  const rawRound = search.round?.replace(/_/g, " ");
  const round = rawRound && ROUND.test(rawRound) ? rawRound.trim() : null;
  const watch = youtubeWatchUrl(search.watch);
  const live = search.live === "1";
  return { tourCode, title, eventSeq, round, watch, live };
}

async function readScorecard(pstCode: string, ttl?: number): Promise<LoadedMatch> {
  const scorecard = await getScorecard(pstCode, ttl);
  if (scorecard.sets.length === 0) return { analysed: [], totals: scorecard.totals };

  const innings = await Promise.all(scorecard.sets.map((set) => getSetInnings(set.pcgmCode, ttl)));
  return {
    analysed: scorecard.sets.map((set, index) => analyseSet(set, innings[index])),
    totals: scorecard.totals,
  };
}

class IncompleteScorecard extends Error {
  constructor(readonly card: LoadedMatch) {
    super("Incomplete scorecard");
  }
}

// The same scorecard is linked from several tours, rounds and player histories.
// Only the numeric match ID belongs in its cache key.
const settledScorecard = unstable_cache(async (pstCode: string) => {
  const card = await readScorecard(pstCode);
  if (!card.analysed.length || !card.totals.length ||
      card.analysed.some(set => !set.hasTurns || set.winner === null)) {
    throw new IncompleteScorecard(card);
  }
  return card;
}, ["pba-scorecard-v2"], { revalidate: 300 });

const loadMatch = cache(async (pstCode: string, live: boolean): Promise<LoadedMatch> => {
  if (live || process.env.PBA_OFFLINE === "1") return readScorecard(pstCode, IN_PLAY);
  try {
    return await settledScorecard(pstCode);
  } catch (error) {
    if (error instanceof IncompleteScorecard) return error.card;
    throw error;
  }
});

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: SearchParams<Search>;
}): Promise<Metadata> {
  const [{ pstCode }, search] = await Promise.all([params, readQuery(searchParams)]);
  if (!PST_CODE.test(pstCode)) {
    return { title: "Match not found" };
  }
  const context = readContext(search);
  const { analysed } = await loadMatch(pstCode, context.live);

  if (analysed.length === 0) {
    return {
      title: "Match card",
      description: "Per-set and turn-by-turn scoring from the PBA scoring terminal.",
      alternates: { canonical: `/matches/${pstCode}` },
    };
  }

  const names = analysed[0].sides.map((side) => side.name).filter(Boolean);
  const summary = summariseMatch(analysed);
  const pointsFormat = isSingleGamePointsMatch(analysed);
  const scoreLabel = matchScoreLabel(analysed, summary);
  const title = `${names.join(" vs ")} (${scoreLabel}) — Match Scorecard`;
  const description = pointsFormat
    ? `Points-format scorecard (race to ${analysed[0].target} pts)${context.title ? ` from ${context.title}` : ""}.`
    : `Set-by-set scorecard and turn-by-turn scoring${context.title ? ` from ${context.title}` : ""}. ${analysed.length} sets.`;

  return {
    title,
    description,
    alternates: { canonical: `/matches/${pstCode}` },
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function MatchPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: SearchParams<Search>;
}) {
  const [{ pstCode }, search] = await Promise.all([params, readQuery(searchParams)]);
  if (!PST_CODE.test(pstCode)) notFound();
  const context = readContext(search);
  const { analysed, totals } = await loadMatch(pstCode, context.live);

  if (analysed.length === 0) {
    return (
      <div className="wrap py-6">
        <h1 className="sr-only">Match #{pstCode} Scorecard</h1>
        <nav className="mb-4 flex items-center gap-1.5 text-xs text-muted-foreground" aria-label="Breadcrumb">
          <Link href="/schedule" className="hover:text-foreground">
            Schedule
          </Link>
          <span aria-hidden="true" className="text-border">/</span>
          <span className="text-foreground">Match #{pstCode}</span>
        </nav>
        <EmptyState
          title="No scorecard for this match"
          description="The scoring terminal has no record under this match code yet, or did not respond."
          action={<TextLink href="/live">Live match centre</TextLink>}
        />
      </div>
    );
  }

  const summary = summariseMatch(analysed);
  const baseRows = compareTotals(totals);
  const isSyntheticLive = context.live && analysed.length > 0 && analysed[0].sides.length === 2;
  const liveRows = isSyntheticLive
    ? [
          {
            label: "Sets won",
            left: String(summary.setsWon[0] ?? 0),
            right: String(summary.setsWon[1] ?? 0),
            better:
              (summary.setsWon[0] ?? 0) > (summary.setsWon[1] ?? 0)
                ? ("left" as const)
                : (summary.setsWon[1] ?? 0) > (summary.setsWon[0] ?? 0)
                  ? ("right" as const)
                  : ("none" as const),
          },
          {
            label: "Points",
            left: String(summary.totalPoints[0] ?? 0),
            right: String(summary.totalPoints[1] ?? 0),
            better:
              (summary.totalPoints[0] ?? 0) > (summary.totalPoints[1] ?? 0)
                ? ("left" as const)
                : (summary.totalPoints[1] ?? 0) > (summary.totalPoints[0] ?? 0)
                  ? ("right" as const)
                  : ("none" as const),
          },
          {
            label: "Innings",
            left: String(summary.totalInnings[0] ?? 0),
            right: String(summary.totalInnings[1] ?? 0),
            better: "none" as const,
          },
          {
            label: "Average",
            left: summary.average[0] != null ? summary.average[0].toFixed(3) : "—",
            right: summary.average[1] != null ? summary.average[1].toFixed(3) : "—",
            better:
              (summary.average[0] ?? 0) > (summary.average[1] ?? 0)
                ? ("left" as const)
                : (summary.average[1] ?? 0) > (summary.average[0] ?? 0)
                  ? ("right" as const)
                  : ("none" as const),
          },
          {
            label: "High run",
            left: (() => {
              const hr = Math.max(0, ...analysed.map((s) => s.sides[0]?.highRun ?? 0));
              return hr > 0 ? String(hr) : "—";
            })(),
            right: (() => {
              const hr = Math.max(0, ...analysed.map((s) => s.sides[1]?.highRun ?? 0));
              return hr > 0 ? String(hr) : "—";
            })(),
            better: (() => {
              const l = Math.max(0, ...analysed.map((s) => s.sides[0]?.highRun ?? 0));
              const r = Math.max(0, ...analysed.map((s) => s.sides[1]?.highRun ?? 0));
              return l > r ? ("left" as const) : r > l ? ("right" as const) : ("none" as const);
            })(),
          },
        ]
      : [];
  const coveredLabels = new Set([
    "sets",
    "sets won",
    "set score",
    "points",
    "point",
    "innings",
    "inning",
    "average",
    "avg",
    "high run",
    "hr",
  ]);
  const extraBaseRows = baseRows.filter((r) => !coveredLabels.has(r.label.toLowerCase()));
  const rows = isSyntheticLive ? [...liveRows, ...extraBaseRows] : baseRows;
  const names = analysed[0].sides.map((side) => side.name);
  const playerCodes = await resolveMatchPlayerCodes(names);
  const cards = await getPlayerCards(playerCodes);
  const fullNames = names.map((name, index) => cards[playerCodes[index] ?? ""]?.name ?? name);
  const photos = playerCodes.map((code) => cards[code ?? ""]?.photo ?? null);
  const covered = summary.coveredSets;
  const namedSets = analysed.map((set) => ({
    ...set,
    sides: set.sides.map((side) => ({ ...side, name: fullNames[side.index] ?? side.name })),
  }));
  const shareScore = matchScoreLabel(analysed, summary);

  return (
    <div className="wrap pb-10 pt-5">
      <nav className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground" aria-label="Breadcrumb">
        <div className="flex flex-wrap items-center gap-1.5">
          {context.live ? (
            <Link
              href="/live"
              className="inline-flex items-center gap-1.5 font-medium text-foreground transition-colors hover:text-[var(--pba)] hover:underline"
            >
              <span className="size-1.5 rounded-full bg-red-500" aria-hidden="true" />
              ← Live Arena
            </Link>
          ) : (
            <Link href="/schedule" className="transition-colors hover:text-foreground">
              Schedule
            </Link>
          )}
          {context.title ? (
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <span aria-hidden="true" className="text-border">/</span>
              {context.eventSeq ? (
                <Link href={`/schedule/${context.eventSeq}`} className="transition-colors hover:text-foreground">
                  {context.title}
                </Link>
              ) : (
                <span className="text-foreground">{context.title}</span>
              )}
            </span>
          ) : (
            <>
              <span aria-hidden="true" className="text-border">/</span>
              <span className="text-foreground">Match Scorecard</span>
            </>
          )}
          {context.round && (
            <>
              <span aria-hidden="true" className="text-border">/</span>
              <span className="text-foreground">{context.round}</span>
            </>
          )}
          <span aria-hidden="true" className="text-border">/</span>
          <span className="font-mono tabular-nums text-muted-foreground">#{pstCode}</span>
        </div>
        <div className="flex items-center gap-3">
          {covered < analysed.length && (
            <span>Inning detail for {covered} of {analysed.length} sets</span>
          )}
          <ShareButton
            title={`${names.join(" vs ")} (${shareScore}) — PBA Hub`}
            text={`Match scorecard: ${names.join(" vs ")} (${shareScore})`}
          />
        </div>
      </nav>

      <div className="mb-5 space-y-4">
        <MatchHeader
          analysed={analysed}
          summary={summary}
          round={context.round}
          eventTitle={context.title}
          eventHref={context.eventSeq ? `/schedule/${context.eventSeq}` : null}
          officialUrl={`${OFFICIAL}?PSTCode=${encodeURIComponent(pstCode)}`}
          watchUrl={context.watch}
          live={context.live}
          liveControls={context.live ? <LiveMatchRefresher syncedAt={new Date().toISOString()} /> : undefined}
          setNav={null}
          playerCodes={playerCodes}
          photos={photos}
          fullNames={fullNames}
        />
        {!context.live && <MatchHighlights items={matchHighlights(namedSets)} />}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">

          {!context.live && (replayPath(pstCode) || await findReplay(pstCode)) ? (
            <ShotVod key={pstCode} code={pstCode} sets={analysed}>
              <ScorecardSets sets={namedSets} live={false} />
            </ShotVod>
          ) : (
            <ScorecardSets sets={namedSets} live={context.live} />
          )}
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
          <MatchTotals rows={rows} names={fullNames} balls={matchBalls(analysed).balls} />
        </aside>
      </div>
    </div>
  );
}
