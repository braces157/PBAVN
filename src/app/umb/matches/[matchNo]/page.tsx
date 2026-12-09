import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowRight, ExternalLink, Film, PlayCircle, Sparkles, Tv } from "lucide-react";
import {
  getUmbLiveFeed,
  getUmbMatchRecord,
  getUmbTournamentMatches,
  getUmbTournaments,
} from "@/lib/umb/service";
import { matchPbaPlayerCode } from "@/lib/umb/player-bridge";
import type {
  UmbInningTurn,
  UmbLiveStream,
  UmbLiveTable,
  UmbMatch,
  UmbMatchPlayer,
} from "@/lib/umb/types";
import { UmbProgressionChart } from "@/components/domain/umb/umb-progression-chart";
import { ShareButton } from "@/components/ui/share-button";
import { Card } from "@/components/ui/card";
import { Chip, EmptyState, LiveChip, TextLink, cn } from "@/components/ui/primitives";
import { UmbDegradedBanner, UmbSubnav } from "@/components/domain/umb/umb-subnav";
import { UmbCountryFlag, UmbPlayerAvatar } from "@/components/domain/umb/umb-media";
import { UmbInningTable } from "@/components/domain/umb/umb-inning-table";
import { UmbLiveMatchCentre } from "@/components/domain/umb/umb-live-match-centre";
import { UmbKickoffTime } from "@/components/domain/umb/umb-time";
import {
  describeUmbStage,
  formatAvg,
  formatUmbPlayerName,
  isLiveTableActive,
  isMatchFinished,
  isMatchLive,
  isTournamentLive,
  soopStreamUrl,
  soopVodUrl,
} from "@/components/domain/umb/umb-format";

export const dynamic = "force-dynamic";

const MATCH_NO_RE = /^\d{1,10}$/;
const GAME_NO_RE = /^\d{1,6}$/;

const BALL_DOTS = [
  "bg-white border border-zinc-600/80 shadow-xs dark:border-white/40",
  "bg-red-600 ring-1 ring-red-500/30 dark:bg-red-500",
];

const PLAYER_TONES = [
  "text-zinc-900 dark:text-zinc-100",
  "text-red-700 dark:text-red-400",
];

const loadMatchRecord = cache(async (matchNo: number, shortCache = false) =>
  getUmbMatchRecord(matchNo, { shortCache }),
);

interface PageProps {
  params: Promise<{ matchNo: string }>;
  searchParams: Promise<{ game?: string }>;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const [{ matchNo }, search] = await Promise.all([params, searchParams]);
  if (!MATCH_NO_RE.test(matchNo)) return { title: "Match not found" };
  const num = Number(matchNo);
  const hintGameNo = search.game && GAME_NO_RE.test(search.game) ? Number(search.game) : null;
  const { record } = await loadMatchRecord(num, hintGameNo !== null);

  if (!record || record.players.length < 2) {
    return {
      title: `UMB Match #${num} Detail`,
      description: "Live score, watch link, and per-inning 3-cushion scorecard from UMB / SOOP Billiards.",
      alternates: { canonical: `/umb/matches/${num}` },
    };
  }

  const p1 = record.players[0];
  const p2 = record.players[1];
  const hasFinal = p1.result === "WIN" || p2.result === "WIN" || p1.result === "DRAW";
  const scorePart = hasFinal || p1.score > 0 || p2.score > 0 ? ` (${p1.score}–${p2.score})` : "";
  const title = `${formatUmbPlayerName(p1)} vs ${formatUmbPlayerName(p2)}${scorePart} — UMB Match`;
  const description = `Live scoreboard, official SOOP watch link, and inning-by-inning 3-cushion scorecard${record.gameTitle ? ` from ${record.gameTitle}` : ""}.`;

  return {
    title,
    description,
    alternates: { canonical: `/umb/matches/${num}` },
    openGraph: { title, description, type: "website" },
  };
}

interface StatCompareRow {
  label: string;
  left: string;
  right: string;
  leftVal: number;
  rightVal: number;
  better: "left" | "right" | "none";
}

function summarizeInnings(innings: UmbInningTurn[], playerIdx: number) {
  let turns = 0;
  let scoring = 0;
  let fivePlus = 0;
  let best = 0;
  for (const row of innings) {
    const slot = row.players[playerIdx];
    if (!slot) continue;
    turns += 1;
    if (slot.addScore > 0) scoring += 1;
    if (slot.addScore >= 5) fivePlus += 1;
    if (slot.addScore > best) best = slot.addScore;
  }
  const pct = turns > 0 ? Math.round((scoring / turns) * 100) : 0;
  return { turns, scoring, fivePlus, best, pct };
}

function mergeMatchPlayer(
  base: UmbMatchPlayer,
  meta?: UmbMatchPlayer | null,
): UmbMatchPlayer {
  if (!meta) return base;
  return {
    ...base,
    nameEn: base.nameEn || meta.nameEn,
    nameKo: base.nameKo || meta.nameKo,
    nick: base.nick || meta.nick,
    nationality: base.nationality || meta.nationality,
    photoUrl: base.photoUrl ?? meta.photoUrl,
    flagUrl: base.flagUrl ?? meta.flagUrl,
    brokeFirst: base.brokeFirst || meta.brokeFirst,
    extScore: base.extScore || meta.extScore,
  };
}

async function resolveMatchMeta(
  matchNo: number,
  gameTitle: string,
  hintGameNo: number | null,
): Promise<{
  gameNo: number | null;
  tournamentTitle: string;
  tournamentLive: boolean;
  venueTimeZone: string | null;
  matchMeta: UmbMatch | null;
}> {
  try {
    let targetGameNo = hintGameNo;
    let venueTimeZone: string | null = null;
    if (targetGameNo === null) {
      const { tournaments } = await getUmbTournaments();
      if (gameTitle) {
        const needle = gameTitle.trim().toLowerCase();
        const hit = tournaments.find(
          (t) =>
            t.titleEn.trim().toLowerCase() === needle ||
            t.titleKo.trim().toLowerCase() === needle,
        );
        if (hit) {
          targetGameNo = hit.gameNo;
          venueTimeZone = hit.venueTimeZone ?? null;
        }
      }
      if (targetGameNo === null) {
        const active = tournaments.find(isTournamentLive);
        if (active) {
          targetGameNo = active.gameNo;
          venueTimeZone = active.venueTimeZone ?? null;
        }
      }
    }
    if (targetGameNo === null) {
      return {
        gameNo: null,
        tournamentTitle: gameTitle,
        tournamentLive: false,
        venueTimeZone: null,
        matchMeta: null,
      };
    }
    const { tournament, matches } = await getUmbTournamentMatches(targetGameNo);
    const matchMeta = matches.find((m) => m.matchNo === matchNo) ?? null;
    return {
      gameNo: targetGameNo,
      tournamentTitle: tournament?.titleEn || gameTitle,
      tournamentLive: tournament ? isTournamentLive(tournament) : false,
      venueTimeZone: tournament?.venueTimeZone ?? venueTimeZone,
      matchMeta,
    };
  } catch {
    return {
      gameNo: hintGameNo,
      tournamentTitle: gameTitle,
      tournamentLive: false,
      venueTimeZone: null,
      matchMeta: null,
    };
  }
}

function findMatchingLiveStream(
  streams: UmbLiveStream[],
  matchNo: number,
  tableNo: number,
  liveId: string,
  broadNo: number,
): UmbLiveStream | null {
  if (streams.length === 0) return null;
  if (broadNo > 0) {
    const byBroad = streams.find((s) => s.broadNo === broadNo);
    if (byBroad) return byBroad;
  }
  const byMatch =
    streams.find((s) => s.matchNo === matchNo && s.official) ??
    streams.find((s) => s.matchNo === matchNo);
  if (byMatch) return byMatch;
  if (liveId) {
    const lower = liveId.toLowerCase();
    const byId =
      streams.find((s) => s.official && s.liveId.toLowerCase() === lower) ??
      streams.find((s) => s.liveId.toLowerCase() === lower);
    if (byId) return byId;
  }
  if (tableNo > 0) {
    return (
      streams.find((s) => s.official && s.tableNo === tableNo) ??
      streams.find((s) => s.official && s.liveId.toLowerCase() === `afbilliards${tableNo}`) ??
      null
    );
  }
  return null;
}

export default async function UmbMatchDetailPage({ params, searchParams }: PageProps) {
  const [{ matchNo }, search] = await Promise.all([params, searchParams]);
  if (!MATCH_NO_RE.test(matchNo)) notFound();

  const num = Number(matchNo);
  const hintGameNo = search.game && GAME_NO_RE.test(search.game) ? Number(search.game) : null;

  // Fetch record + tournament metadata in parallel when game hint is known, using short cache
  // on active tournaments so live matches never get stuck on an empty `set_list` for 30m.
  const [recordRes, initialMeta] = await Promise.all([
    loadMatchRecord(num, hintGameNo !== null),
    hintGameNo !== null ? resolveMatchMeta(num, "", hintGameNo) : Promise.resolve(null),
  ]);
  const { reachable, record } = recordRes;

  const resolvedMeta =
    initialMeta && (initialMeta.matchMeta || !record?.gameTitle)
      ? initialMeta
      : await resolveMatchMeta(num, record?.gameTitle ?? "", hintGameNo);

  const { gameNo, tournamentTitle, tournamentLive, venueTimeZone, matchMeta } = resolvedMeta;

  const basePlayers: UmbMatchPlayer[] =
    record && record.players.length >= 2
      ? record.players
      : matchMeta && matchMeta.players.length >= 2
        ? matchMeta.players
        : [];

  if (basePlayers.length < 2) {
    return (
      <>
        <div className="border-b border-border bg-card">
          <div className="wrap py-3">
            <UmbSubnav active="none" />
          </div>
        </div>
        <div className="wrap space-y-4 py-6 pb-12">
          <h1 className="sr-only">UMB Match #{num} Detail</h1>
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
          >
            <Link href="/umb" prefetch={false} className="hover:text-foreground">
              UMB Hub
            </Link>
            {hintGameNo !== null && (
              <>
                <span aria-hidden="true" className="text-border">/</span>
                <Link href={`/umb/tournaments/${hintGameNo}`} prefetch={false} className="hover:text-foreground">
                  Tournament #{hintGameNo}
                </Link>
              </>
            )}
            <span aria-hidden="true" className="text-border">/</span>
            <span className="font-mono text-foreground">Match #{num}</span>
          </nav>

          {!reachable && (
            <UmbDegradedBanner message="SOOP Billiards match record API is currently unreachable or running in offline mode." />
          )}

          <EmptyState
            title="Match details unavailable"
            description={
              reachable
                ? "SOOP Billiards has not published player or scorecard data for this match yet."
                : "Unable to load match data while upstream feeds are offline."
            }
            action={
              <TextLink href={hintGameNo !== null ? `/umb/tournaments/${hintGameNo}` : "/umb/live"}>
                {hintGameNo !== null ? "Back to tournament" : "Back to UMB Live Arena"}
              </TextLink>
            }
          />
        </div>
      </>
    );
  }

  const metaPlayerFor = (base: UmbMatchPlayer, idx: number): UmbMatchPlayer | null => {
    if (!matchMeta) return null;
    if (base.playerNo > 0) {
      const byId = matchMeta.players.find((p) => p.playerNo === base.playerNo);
      if (byId) return byId;
    }
    return matchMeta.players[idx] ?? null;
  };

  let p1 = mergeMatchPlayer(basePlayers[0], metaPlayerFor(basePlayers[0], 0));
  let p2 = mergeMatchPlayer(basePlayers[1], metaPlayerFor(basePlayers[1], 1));

  const recordSets = record?.sets ?? [];
  const allInnings = recordSets.flatMap((s) => s.innings);
  const hasFinalResult =
    p1.result === "WIN" ||
    p2.result === "WIN" ||
    (p1.result === "DRAW" && p2.result === "DRAW");

  const matchMetaIsFinished = matchMeta ? isMatchFinished(matchMeta) : false;
  const matchMetaIsLive = matchMeta ? isMatchLive(matchMeta) : false;
  const shouldCheckLive = !hasFinalResult && !matchMetaIsFinished && (matchMetaIsLive || tournamentLive);

  let liveTable: UmbLiveTable | null = null;
  let liveStream: UmbLiveStream | null = null;

  if (shouldCheckLive) {
    const liveFeed = await getUmbLiveFeed({ includeSchedule: false });
    liveTable =
      liveFeed.tables.find((t) => t.matchNo === num) ??
      (matchMeta && matchMeta.tableNo > 0
        ? liveFeed.tables.find(
            (t) =>
              t.tableNo === matchMeta.tableNo &&
              t.players.some(
                (tp) =>
                  tp.playerNo !== null &&
                  tp.playerNo !== undefined &&
                  (tp.playerNo === p1.playerNo || tp.playerNo === p2.playerNo),
              ),
          )
        : undefined) ??
      null;

    liveStream = findMatchingLiveStream(
      liveFeed.streams,
      num,
      liveTable?.tableNo ?? matchMeta?.tableNo ?? 0,
      liveTable?.liveId || matchMeta?.liveId || "",
      liveTable?.broadNo || matchMeta?.broadNo || 0,
    );

    // Overlay real-time Cuesco score, innings, average, and high run onto p1 & p2 for SSR.
    if (liveTable && isLiveTableActive(liveTable) && liveTable.players.length >= 2) {
      const [tp0, tp1] = liveTable.players;
      const swapped =
        (p1.playerNo > 0 && tp1.playerNo === p1.playerNo) ||
        (p2.playerNo > 0 && tp0.playerNo === p2.playerNo);
      const lp1 = swapped ? tp1 : tp0;
      const lp2 = swapped ? tp0 : tp1;
      p1 = {
        ...p1,
        score: lp1.score,
        innings: liveTable.innings > 0 ? liveTable.innings : p1.innings,
        average: lp1.average ?? p1.average,
        highRun1: Math.max(lp1.highRun, p1.highRun1),
        highRun2: Math.max(lp1.highRun2 ?? 0, p1.highRun2),
        extScore: Math.max(lp1.extScore ?? 0, p1.extScore),
        brokeFirst: Boolean(lp1.brokeFirst || p1.brokeFirst),
      };
      p2 = {
        ...p2,
        score: lp2.score,
        innings: liveTable.innings > 0 ? liveTable.innings : p2.innings,
        average: lp2.average ?? p2.average,
        highRun1: Math.max(lp2.highRun, p2.highRun1),
        highRun2: Math.max(lp2.highRun2 ?? 0, p2.highRun2),
        extScore: Math.max(lp2.extScore ?? 0, p2.extScore),
        brokeFirst: Boolean(lp2.brokeFirst || p2.brokeFirst),
      };
    }
  }

  const isLive = !hasFinalResult && !matchMetaIsFinished && (matchMetaIsLive || Boolean(liveTable && isLiveTableActive(liveTable)));
  const isFinished = hasFinalResult || matchMetaIsFinished || (!isLive && allInnings.length > 0);
  const isUpcoming = !isLive && !isFinished;

  const enrichedPlayers = [p1, p2];
  const stageBadge = matchMeta ? describeUmbStage(matchMeta.stageType, matchMeta.stageName) : null;
  const vodHref = matchMeta ? soopVodUrl(matchMeta.replayNo) : null;
  const highlightHref = matchMeta ? soopVodUrl(matchMeta.highlightNo) : null;
  const effectiveLiveId = liveStream?.liveId || liveTable?.liveId || matchMeta?.liveId || "";
  const effectiveBroadNo = liveStream?.broadNo || liveTable?.broadNo || matchMeta?.broadNo || 0;
  const watchStreamHref = !isFinished ? soopStreamUrl(effectiveLiveId, effectiveBroadNo) : null;
  const isActiveBroadcast = Boolean(watchStreamHref && effectiveBroadNo > 0);
  const streamViewers = liveStream?.viewers ?? liveTable?.viewers ?? matchMeta?.viewers ?? 0;

  const displayGameTitle = record?.gameTitle || tournamentTitle || "";
  const name1 = formatUmbPlayerName(p1);
  const name2 = formatUmbPlayerName(p2);
  const pbaCode1 = matchPbaPlayerCode({ nameKo: p1.nameKo, nameEn: p1.nameEn });
  const pbaCode2 = matchPbaPlayerCode({ nameKo: p2.nameKo, nameEn: p2.nameEn });

  const p1Won = isFinished && p1.result === "WIN";
  const p2Won = isFinished && p2.result === "WIN";
  const isDraw = isFinished && p1.result === "DRAW" && p2.result === "DRAW";
  const hasShootout = p1.extScore > 0 || p2.extScore > 0;

  const sum0 = summarizeInnings(allInnings, 0);
  const sum1 = summarizeInnings(allInnings, 1);
  const totalInningsLabel = Math.max(p1.innings, p2.innings, allInnings.length);

  const compareRows: StatCompareRow[] = [
    {
      label: "Total Points",
      left: String(p1.score),
      right: String(p2.score),
      leftVal: p1.score,
      rightVal: p2.score,
      better: p1.score > p2.score ? "left" : p2.score > p1.score ? "right" : "none",
    },
    {
      label: "Innings",
      left: String(p1.innings || sum0.turns),
      right: String(p2.innings || sum1.turns),
      leftVal: p1.innings || sum0.turns,
      rightVal: p2.innings || sum1.turns,
      better: "none",
    },
    {
      label: "Average",
      left: formatAvg(p1.average),
      right: formatAvg(p2.average),
      leftVal: p1.average ?? 0,
      rightVal: p2.average ?? 0,
      better:
        (p1.average ?? 0) > (p2.average ?? 0)
          ? "left"
          : (p2.average ?? 0) > (p1.average ?? 0)
            ? "right"
            : "none",
    },
    {
      label: "High Run 1",
      left: String(p1.highRun1 || sum0.best),
      right: String(p2.highRun1 || sum1.best),
      leftVal: p1.highRun1 || sum0.best,
      rightVal: p2.highRun1 || sum1.best,
      better:
        (p1.highRun1 || sum0.best) > (p2.highRun1 || sum1.best)
          ? "left"
          : (p2.highRun1 || sum1.best) > (p1.highRun1 || sum0.best)
            ? "right"
            : "none",
    },
    ...(p1.highRun2 > 0 || p2.highRun2 > 0
      ? [
          {
            label: "High Run 2",
            left: p1.highRun2 > 0 ? String(p1.highRun2) : "—",
            right: p2.highRun2 > 0 ? String(p2.highRun2) : "—",
            leftVal: p1.highRun2,
            rightVal: p2.highRun2,
            better:
              p1.highRun2 > p2.highRun2
                ? ("left" as const)
                : p2.highRun2 > p1.highRun2
                  ? ("right" as const)
                  : ("none" as const),
          },
        ]
      : []),
    ...(allInnings.length > 0
      ? [
          {
            label: "Scoring Innings",
            left: `${sum0.pct}% (${sum0.scoring}/${sum0.turns})`,
            right: `${sum1.pct}% (${sum1.scoring}/${sum1.turns})`,
            leftVal: sum0.pct,
            rightVal: sum1.pct,
            better: sum0.pct > sum1.pct ? ("left" as const) : sum1.pct > sum0.pct ? ("right" as const) : ("none" as const),
          },
          {
            label: "5+ Point Runs",
            left: String(sum0.fivePlus),
            right: String(sum1.fivePlus),
            leftVal: sum0.fivePlus,
            rightVal: sum1.fivePlus,
            better:
              sum0.fivePlus > sum1.fivePlus
                ? ("left" as const)
                : sum1.fivePlus > sum0.fivePlus
                  ? ("right" as const)
                  : ("none" as const),
          },
        ]
      : []),
  ];

  const h2hHref =
    pbaCode1 && pbaCode2
      ? `/compare?a=${encodeURIComponent(pbaCode1)}&b=${encodeURIComponent(pbaCode2)}`
      : null;

  return (
    <>
      <div className="border-b border-border bg-card">
        <div className="wrap py-3">
          <UmbSubnav active="none" />
        </div>
      </div>

      <div className="wrap pb-12 pt-5">
        {/* Breadcrumb & share bar */}
        <nav
          aria-label="Breadcrumb"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <Link href="/umb" prefetch={false} className="transition-colors hover:text-foreground">
              UMB Hub
            </Link>
            <span aria-hidden="true" className="text-border">/</span>
            {gameNo !== null ? (
              <Link
                href={`/umb/tournaments/${gameNo}`}
                prefetch={false}
                className="transition-colors hover:text-foreground"
              >
                {displayGameTitle || `Tournament #${gameNo}`}
              </Link>
            ) : (
              <span className="text-foreground">{displayGameTitle || "UMB Match"}</span>
            )}
            <span aria-hidden="true" className="text-border">/</span>
            <span className="font-mono tabular-nums text-muted-foreground">#{num}</span>
          </div>

          <div className="flex items-center gap-3">
            {isLive && (
              <Link
                href="/umb/live"
                prefetch={false}
                className="font-medium text-red-700 hover:underline dark:text-red-400"
              >
                Live Arena
              </Link>
            )}
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {totalInningsLabel > 0
                ? `${totalInningsLabel} innings`
                : isLive
                  ? "In play"
                  : isUpcoming
                    ? "Scheduled"
                    : "UMB 3-Cushion"}
            </span>
            <ShareButton
              title={`${name1} vs ${name2}${isUpcoming ? "" : ` (${p1.score}–${p2.score})`} — UMB Match`}
              text={`UMB 3-cushion match: ${name1} vs ${name2}${isUpcoming ? "" : ` (${p1.score}–${p2.score})`}`}
            />
          </div>
        </nav>

        {/* Live / Active-Tournament Upcoming -> Unified Auto-Sync Broadcast Match Centre */}
        {isLive || (isUpcoming && tournamentLive) ? (
          <UmbLiveMatchCentre
            matchNo={num}
            gameNo={gameNo}
            gameTitle={displayGameTitle}
            stageLabel={stageBadge ? stageBadge.label : "UMB 3-Cushion"}
            groupName={matchMeta?.groupName ?? ""}
            tableNo={liveTable?.tableNo ?? matchMeta?.tableNo ?? 0}
            kickoffIso={matchMeta?.kickoffIso ?? liveTable?.kickoffIso ?? null}
            datetime={matchMeta?.datetime ?? ""}
            venueTimeZone={venueTimeZone}
            initialPlayers={[p1, p2]}
            pbaCodes={[pbaCode1, pbaCode2]}
            initialTable={liveTable}
            initialStream={liveStream}
            fallbackLiveId={effectiveLiveId}
            fallbackBroadNo={effectiveBroadNo}
            isInitiallyLive={isLive}
          />
        ) : (
        /* Completed Match -> Static Official Scorecard & Progression Centre */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px]">
          <div className="min-w-0 space-y-5">
            {/* Scoreboard Header Card */}
            <section
              aria-label="Match scoreboard"
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-sm font-semibold text-foreground">
                    {displayGameTitle ? (
                      gameNo !== null ? (
                        <Link href={`/umb/tournaments/${gameNo}`} prefetch={false} className="hover:underline">
                          {displayGameTitle}
                        </Link>
                      ) : (
                        displayGameTitle
                      )
                    ) : (
                      `${name1} vs ${name2}`
                    )}
                  </h1>
                  <Chip tone="neutral">{stageBadge ? stageBadge.label : "UMB 3-Cushion"}</Chip>
                  {matchMeta?.groupName && (
                    <span className="font-mono text-xs text-muted-foreground">
                      Grp {matchMeta.groupName}
                    </span>
                  )}
                  {(matchMeta?.tableNo || liveTable?.tableNo) ? (
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      T{matchMeta?.tableNo || liveTable?.tableNo}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {matchMeta && (matchMeta.kickoffIso || matchMeta.datetime) && (
                    <UmbKickoffTime
                      kickoffIso={matchMeta.kickoffIso}
                      datetime={matchMeta.datetime}
                      venueTimeZone={venueTimeZone}
                      showDate
                      className="text-xs text-muted-foreground"
                    />
                  )}
                  {hasShootout && (
                    <Chip tone="amber">
                      SO {p1.extScore}–{p2.extScore}
                    </Chip>
                  )}
                  {isLive ? (
                    <LiveChip label={liveTable?.status === "paused" ? "Break" : "Live"} />
                  ) : isUpcoming ? (
                    <Chip tone="amber">Upcoming</Chip>
                  ) : (
                    <Chip tone="carom">{isDraw ? "FT · Draw" : hasShootout ? "FT · SO" : "FT"}</Chip>
                  )}
                </div>
              </header>

              <div className="grid grid-cols-1 items-center gap-4 px-4 py-5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-5 sm:px-6">
                {/* Player 1 */}
                <div className="flex items-center gap-3">
                  {p1.playerNo > 0 ? (
                    <Link
                      href={`/umb/players/${p1.playerNo}`}
                      prefetch={false}
                      className="shrink-0 hover:no-underline"
                      tabIndex={-1}
                      aria-hidden="true"
                    >
                      <UmbPlayerAvatar photoUrl={p1.photoUrl} name={name1} size="md" ring={p1Won} priority />
                    </Link>
                  ) : (
                    <UmbPlayerAvatar photoUrl={p1.photoUrl} name={name1} size="md" ring={p1Won} priority />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn("inline-block size-2.5 shrink-0 rounded-full", BALL_DOTS[0])}
                        title="White cue ball"
                        aria-hidden="true"
                      />
                      <UmbCountryFlag code={p1.nationality} />
                      {p1.playerNo > 0 ? (
                        <Link
                          href={`/umb/players/${p1.playerNo}`}
                          prefetch={false}
                          className={cn(
                            "truncate text-base hover:text-[var(--pba)] hover:underline sm:text-lg",
                            p1Won ? "font-bold text-foreground" : "font-semibold text-foreground",
                          )}
                        >
                          {name1}
                        </Link>
                      ) : pbaCode1 ? (
                        <Link
                          href={`/players/${encodeURIComponent(pbaCode1)}`}
                          prefetch={false}
                          className={cn(
                            "truncate text-base hover:underline sm:text-lg",
                            p1Won ? "font-bold text-foreground" : "font-semibold text-foreground",
                          )}
                        >
                          {name1}
                        </Link>
                      ) : (
                        <span
                          className={cn(
                            "truncate text-base sm:text-lg",
                            p1Won ? "font-bold text-foreground" : "font-semibold text-foreground",
                          )}
                        >
                          {name1}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="font-mono tabular-nums">
                        AVG {formatAvg(p1.average)} · HR {p1.highRun1}
                        {p1.highRun2 > 0 ? `/${p1.highRun2}` : ""}
                      </span>
                      {p1.brokeFirst && (
                        <span className="rounded bg-secondary px-1.5 py-px font-mono text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          Break
                        </span>
                      )}
                      {pbaCode1 && (
                        <Link
                          href={`/players/${encodeURIComponent(pbaCode1)}`}
                          prefetch={false}
                          className="rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--pba)] hover:underline"
                        >
                          PBA ↗
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                {/* Center Score Box */}
                <div className="flex justify-center">
                  <div className="flex flex-col items-center rounded-lg border border-border bg-secondary/50 px-4 py-2.5">
                    {isUpcoming && p1.score === 0 && p2.score === 0 ? (
                      <>
                        <span className="font-mono text-2xl font-bold leading-none tracking-wider text-muted-foreground sm:text-3xl">
                          VS
                        </span>
                        <span className="mt-1 font-mono text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                          Scheduled
                        </span>
                      </>
                    ) : (
                      <>
                        <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                          <span
                            className={cn(
                              "text-3xl leading-none sm:text-4xl",
                              p1Won
                                ? "font-bold text-zinc-950 dark:text-white"
                                : p2Won
                                  ? "font-semibold text-muted-foreground"
                                  : "font-semibold text-foreground",
                            )}
                          >
                            {p1.score}
                          </span>
                          <span className="text-lg font-medium text-muted-foreground" aria-hidden="true">
                            –
                          </span>
                          <span
                            className={cn(
                              "text-3xl leading-none sm:text-4xl",
                              p2Won
                                ? "font-bold text-red-700 dark:text-red-400"
                                : p1Won
                                  ? "font-semibold text-muted-foreground"
                                  : "font-semibold text-red-700 dark:text-red-400",
                            )}
                          >
                            {p2.score}
                          </span>
                        </div>
                        {hasShootout ? (
                          <span className="mt-1 font-mono text-[10.5px] font-semibold text-amber-800 dark:text-amber-300">
                            Shootout {p1.extScore}–{p2.extScore}
                          </span>
                        ) : (
                          <span className="mt-1 font-mono text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                            {totalInningsLabel > 0
                              ? `${totalInningsLabel} innings`
                              : isLive
                                ? "Live"
                                : "Caroms"}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Player 2 */}
                <div className="flex flex-row-reverse items-center gap-3 sm:flex-row sm:justify-end">
                  <div className="min-w-0 flex-1 sm:text-right">
                    <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                      {p2.playerNo > 0 ? (
                        <Link
                          href={`/umb/players/${p2.playerNo}`}
                          prefetch={false}
                          className={cn(
                            "truncate text-base text-red-700 hover:underline dark:text-red-400 sm:text-lg",
                            p2Won ? "font-bold" : "font-semibold",
                          )}
                        >
                          {name2}
                        </Link>
                      ) : pbaCode2 ? (
                        <Link
                          href={`/players/${encodeURIComponent(pbaCode2)}`}
                          prefetch={false}
                          className={cn(
                            "truncate text-base text-red-700 hover:underline dark:text-red-400 sm:text-lg",
                            p2Won ? "font-bold" : "font-semibold",
                          )}
                        >
                          {name2}
                        </Link>
                      ) : (
                        <span
                          className={cn(
                            "truncate text-base text-red-700 dark:text-red-400 sm:text-lg",
                            p2Won ? "font-bold" : "font-semibold",
                          )}
                        >
                          {name2}
                        </span>
                      )}
                      <UmbCountryFlag code={p2.nationality} />
                      <span
                        className={cn("inline-block size-2.5 shrink-0 rounded-full", BALL_DOTS[1])}
                        title="Red cue ball"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground sm:justify-end">
                      {pbaCode2 && (
                        <Link
                          href={`/players/${encodeURIComponent(pbaCode2)}`}
                          prefetch={false}
                          className="rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[10px] font-semibold text-[var(--pba)] hover:underline"
                        >
                          PBA ↗
                        </Link>
                      )}
                      {p2.brokeFirst && (
                        <span className="rounded bg-secondary px-1.5 py-px font-mono text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          Break
                        </span>
                      )}
                      <span className="font-mono tabular-nums">
                        AVG {formatAvg(p2.average)} · HR {p2.highRun1}
                        {p2.highRun2 > 0 ? `/${p2.highRun2}` : ""}
                      </span>
                    </div>
                  </div>
                  {p2.playerNo > 0 ? (
                    <Link
                      href={`/umb/players/${p2.playerNo}`}
                      prefetch={false}
                      className="shrink-0 hover:no-underline"
                      tabIndex={-1}
                      aria-hidden="true"
                    >
                      <UmbPlayerAvatar photoUrl={p2.photoUrl} name={name2} size="md" ring={p2Won} priority />
                    </Link>
                  ) : (
                    <UmbPlayerAvatar photoUrl={p2.photoUrl} name={name2} size="md" ring={p2Won} priority />
                  )}
                </div>
              </div>
              {(watchStreamHref || vodHref || highlightHref) && (
                <div className="flex flex-wrap items-center gap-2 border-t border-border/60 bg-secondary/30 px-4 py-2.5">
                  {watchStreamHref && (
                    <a
                      href={watchStreamHref}
                      target="_blank"
                      rel="noreferrer noopener"
                      className={cn(
                        "inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors hover:no-underline sm:min-h-[30px]",
                        isActiveBroadcast
                          ? "bg-red-600 text-white hover:bg-red-700 hover:text-white"
                          : "border border-border bg-background text-foreground hover:bg-accent",
                      )}
                    >
                      <Tv className="size-3.5" aria-hidden="true" />
                      <span>
                        {isActiveBroadcast
                          ? "Watch Live on SOOP"
                          : `Watch on SOOP (${effectiveLiveId})`}
                      </span>
                      {streamViewers > 0 && (
                        <span className="font-mono text-[10.5px] opacity-85">
                          · {streamViewers.toLocaleString("en-US")}
                        </span>
                      )}
                      <ExternalLink className="size-3 opacity-80" aria-hidden="true" />
                    </a>
                  )}
                  {vodHref && (
                    <a
                      href={vodHref}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[30px]"
                    >
                      <PlayCircle className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
                      <span>Watch SOOP VOD Replay</span>
                      <ExternalLink className="size-3 text-muted-foreground" aria-hidden="true" />
                    </a>
                  )}
                  {highlightHref && (
                    <a
                      href={highlightHref}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[30px]"
                    >
                      <Film className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
                      <span>Watch Highlights</span>
                      <ExternalLink className="size-3 text-muted-foreground" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}
            </section>

            {/* Progression Chart & Full Inning-by-Inning Table per Set */}
            {recordSets.length > 0 && recordSets.some((s) => s.innings.length > 0) ? (
              recordSets.map((set) => {
                if (set.innings.length === 0) return null;
                const last0 = set.innings.at(-1)?.players[0]?.sumScore ?? p1.score;
                const last1 = set.innings.at(-1)?.players[1]?.sumScore ?? p2.score;
                const peak = Math.max(last0, last1);
                const inferredTarget = peak === 30 || peak === 40 || peak === 50 ? peak : null;

                return (
                  <section
                    key={set.setNo}
                    aria-label={recordSets.length > 1 ? `Set ${set.setNo} scorecard` : "Match scorecard"}
                    className="overflow-hidden rounded-xl border border-border bg-card"
                  >
                    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-foreground">
                          {recordSets.length > 1 ? `Set ${set.setNo}` : "Score Progression & Inning Sheet"}
                        </h2>
                        {inferredTarget && (
                          <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-wide text-muted-foreground">
                            Race to {inferredTarget}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {set.innings.length} innings
                      </span>
                    </header>

                    <div className="space-y-4 p-4">
                      <UmbProgressionChart
                        innings={set.innings.length}
                        target={inferredTarget}
                        series={[
                          {
                            name: name1,
                            values: set.innings.map((turn) => turn.players[0]?.sumScore ?? 0),
                            runs: set.innings.map((turn) => turn.players[0]?.addScore ?? 0),
                            tone: PLAYER_TONES[0],
                          },
                          {
                            name: name2,
                            values: set.innings.map((turn) => turn.players[1]?.sumScore ?? 0),
                            runs: set.innings.map((turn) => turn.players[1]?.addScore ?? 0),
                            tone: PLAYER_TONES[1],
                          },
                        ]}
                      />

                      <div>
                        <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                          Inning-by-Inning Sheet
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Amber badge highlights each player&apos;s highest run; Run is inning caroms and Tot is cumulative score.
                        </p>
                      </div>

                      <div className="overflow-hidden rounded-lg border border-border">
                        <UmbInningTable players={enrichedPlayers} innings={set.innings} setNo={set.setNo} />
                      </div>
                    </div>
                  </section>
                );
              })
            ) : (
              <Card className="p-6 text-center text-xs text-muted-foreground">
                {isUpcoming
                  ? "This match has not started yet. Live telemetry and turn-by-turn inning details will appear once play begins."
                  : "Turn-by-turn inning details were not published for this match."}
              </Card>
            )}
          </div>

          {/* Right Rail: Match Totals & PBA Cross-Tour Links */}
          <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
            <Card className="overflow-hidden" aria-label="Match comparison stats">
              <header className="border-b border-border bg-secondary/40 px-4 py-3">
                <h2 className="text-sm font-semibold text-foreground">Match Comparison</h2>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className={cn("inline-flex min-w-0 items-center gap-1.5", PLAYER_TONES[0])}>
                    <span className={cn("size-2 shrink-0 rounded-full", BALL_DOTS[0])} aria-hidden="true" />
                    <span className="truncate">{name1}</span>
                  </span>
                  <span className={cn("inline-flex min-w-0 items-center gap-1.5", PLAYER_TONES[1])}>
                    <span className="truncate">{name2}</span>
                    <span className={cn("size-2 shrink-0 rounded-full", BALL_DOTS[1])} aria-hidden="true" />
                  </span>
                </div>
              </header>

              <dl className="divide-y divide-border/60">
                {compareRows.map((row) => {
                  const total = row.leftVal + row.rightVal;
                  const leftPct = total > 0 ? Math.round((row.leftVal / total) * 100) : 50;
                  const rightPct = 100 - leftPct;
                  return (
                    <div key={row.label} className="space-y-1.5 px-4 py-3">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <dd
                          className={cn(
                            "font-mono tabular-nums",
                            row.better === "left"
                              ? "font-bold text-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          {row.left}
                        </dd>
                        <dt className="text-[11px] font-medium text-muted-foreground">{row.label}</dt>
                        <dd
                          className={cn(
                            "font-mono tabular-nums",
                            row.better === "right"
                              ? "font-bold text-red-700 dark:text-red-400"
                              : "text-muted-foreground",
                          )}
                        >
                          {row.right}
                        </dd>
                      </div>
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full bg-zinc-900 dark:bg-zinc-200"
                          style={{ width: `${leftPct}%` }}
                        />
                        <div
                          className="h-full bg-red-600 dark:bg-red-500"
                          style={{ width: `${rightPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </dl>
            </Card>

            {/* Cross-Tour PBA Profiles Card */}
            {(pbaCode1 || pbaCode2) && (
              <Card className="overflow-hidden" aria-label="PBA Tour player profiles">
                <header className="flex items-center gap-2 border-b border-border bg-secondary/40 px-4 py-3">
                  <Sparkles className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-foreground">PBA Tour Profiles</h2>
                </header>
                <div className="divide-y divide-border/60">
                  {[
                    { code: pbaCode1, name: name1, nation: p1.nationality },
                    { code: pbaCode2, name: name2, nation: p2.nationality },
                  ]
                    .filter((item): item is { code: string; name: string; nation: string } => Boolean(item.code))
                    .map((item) => (
                      <Link
                        key={item.code}
                        href={`/players/${encodeURIComponent(item.code)}`}
                        prefetch={false}
                        className="flex items-center justify-between gap-2 px-4 py-3 text-xs font-medium text-foreground transition-colors hover:bg-accent/50 hover:no-underline"
                      >
                        <span className="inline-flex min-w-0 items-center gap-2">
                          <UmbCountryFlag code={item.nation} />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--pba)]">
                          PBA Stats
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </span>
                      </Link>
                    ))}
                  {h2hHref && (
                    <Link
                      href={h2hHref}
                      prefetch={false}
                      className="flex items-center justify-between bg-secondary/25 px-4 py-3 text-xs font-semibold text-[var(--pba)] transition-colors hover:bg-accent/50 hover:no-underline"
                    >
                      <span>Compare Head-to-Head on PBA Hub</span>
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </Card>
            )}

            {/* Source Attribution */}
            <Card className="p-4 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Scorecard Source</p>
              <p className="mt-1 leading-relaxed">
                Official per-inning carom data from SOOP Billiards &amp; UMB tournament records.
              </p>
              <a
                href="https://billiards.sooplive.com/"
                target="_blank"
                rel="noreferrer noopener"
                className="mt-2.5 inline-flex items-center gap-1 font-medium text-[var(--pba)] hover:underline"
              >
                <span>SOOP Billiards</span>
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </Card>
          </aside>
        </div>
        )}
      </div>
    </>
  );
}
