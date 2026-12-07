import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowRight, ExternalLink, PlayCircle, Sparkles } from "lucide-react";
import {
  getUmbMatchRecord,
  getUmbTournamentMatches,
  getUmbTournaments,
} from "@/lib/umb/service";
import { matchPbaPlayerCode } from "@/lib/umb/player-bridge";
import type { UmbInningTurn, UmbMatch, UmbMatchPlayer } from "@/lib/umb/types";
import { UmbProgressionChart } from "@/components/domain/umb/umb-progression-chart";
import { ShareButton } from "@/components/ui/share-button";
import { Card } from "@/components/ui/card";
import { Chip, EmptyState, TextLink, cn } from "@/components/ui/primitives";
import { UmbDegradedBanner, UmbSubnav } from "@/components/domain/umb/umb-subnav";
import { UmbCountryFlag, UmbPlayerAvatar } from "@/components/domain/umb/umb-media";
import { UmbInningTable } from "@/components/domain/umb/umb-inning-table";
import { UmbKickoffTime } from "@/components/domain/umb/umb-time";
import {
  describeUmbStage,
  formatAvg,
  formatUmbPlayerName,
  soopVodUrl,
} from "@/components/domain/umb/umb-format";

export const revalidate = 300;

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

const loadMatchRecord = cache(async (matchNo: number) => getUmbMatchRecord(matchNo));

interface PageProps {
  params: Promise<{ matchNo: string }>;
  searchParams: Promise<{ game?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { matchNo } = await params;
  if (!MATCH_NO_RE.test(matchNo)) return { title: "Match not found" };
  const num = Number(matchNo);
  const { record } = await loadMatchRecord(num);

  if (!record || record.players.length < 2) {
    return {
      title: `UMB Match #${num} Scorecard`,
      description: "Per-inning 3-cushion scorecard and run progression from UMB / SOOP Billiards.",
      alternates: { canonical: `/umb/matches/${num}` },
    };
  }

  const p1 = record.players[0];
  const p2 = record.players[1];
  const title = `${formatUmbPlayerName(p1)} vs ${formatUmbPlayerName(p2)} (${p1.score}–${p2.score}) — UMB Scorecard`;
  const description = `Inning-by-inning 3-cushion scorecard and score progression${record.gameTitle ? ` from ${record.gameTitle}` : ""}.`;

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
  venueTimeZone: string | null;
  matchMeta: UmbMatch | null;
}> {
  try {
    let targetGameNo = hintGameNo;
    let venueTimeZone: string | null = null;
    if (targetGameNo === null && gameTitle) {
      const { tournaments } = await getUmbTournaments();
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
      return { gameNo: null, venueTimeZone: null, matchMeta: null };
    }
    const { tournament, matches } = await getUmbTournamentMatches(targetGameNo);
    const matchMeta = matches.find((m) => m.matchNo === matchNo) ?? null;
    return {
      gameNo: targetGameNo,
      venueTimeZone: tournament?.venueTimeZone ?? venueTimeZone,
      matchMeta,
    };
  } catch {
    return { gameNo: hintGameNo, venueTimeZone: null, matchMeta: null };
  }
}

export default async function UmbMatchDetailPage({ params, searchParams }: PageProps) {
  const [{ matchNo }, search] = await Promise.all([params, searchParams]);
  if (!MATCH_NO_RE.test(matchNo)) notFound();

  const num = Number(matchNo);
  const hintGameNo = search.game && GAME_NO_RE.test(search.game) ? Number(search.game) : null;
  const { reachable, record } = await loadMatchRecord(num);

  if (!record || record.players.length < 2) {
    return (
      <>
        <div className="border-b border-border bg-card">
          <div className="wrap py-3">
            <UmbSubnav active="none" />
          </div>
        </div>
        <div className="wrap space-y-4 py-6 pb-12">
          <h1 className="sr-only">UMB Match #{num} Scorecard</h1>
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
            title="Per-inning scorecard unavailable"
            description={
              reachable
                ? "SOOP Billiards did not publish per-inning data for this match (turn-by-turn sheets are available for UMB events from September 2024 onward)."
                : "Unable to load match data while upstream feeds are offline."
            }
            action={
              <TextLink href={hintGameNo !== null ? `/umb/tournaments/${hintGameNo}` : "/umb"}>
                {hintGameNo !== null ? "Back to tournament" : "Back to UMB Hub"}
              </TextLink>
            }
          />
        </div>
      </>
    );
  }

  const { gameNo, venueTimeZone, matchMeta } = await resolveMatchMeta(
    num,
    record.gameTitle,
    hintGameNo,
  );

  const metaPlayerFor = (base: UmbMatchPlayer, idx: number): UmbMatchPlayer | null => {
    if (!matchMeta) return null;
    if (base.playerNo > 0) {
      const byId = matchMeta.players.find((p) => p.playerNo === base.playerNo);
      if (byId) return byId;
    }
    return matchMeta.players[idx] ?? null;
  };

  const p1 = mergeMatchPlayer(record.players[0], metaPlayerFor(record.players[0], 0));
  const p2 = mergeMatchPlayer(record.players[1], metaPlayerFor(record.players[1], 1));
  const enrichedPlayers = [p1, p2];
  const stageBadge = matchMeta ? describeUmbStage(matchMeta.stageType, matchMeta.stageName) : null;
  const vodHref = matchMeta ? soopVodUrl(matchMeta.replayNo) : null;
  const name1 = formatUmbPlayerName(p1);
  const name2 = formatUmbPlayerName(p2);
  const pbaCode1 = matchPbaPlayerCode({ nameKo: p1.nameKo, nameEn: p1.nameEn });
  const pbaCode2 = matchPbaPlayerCode({ nameKo: p2.nameKo, nameEn: p2.nameEn });

  const p1Won = p1.result === "WIN";
  const p2Won = p2.result === "WIN";
  const isDraw = p1.result === "DRAW" && p2.result === "DRAW";
  const hasShootout = p1.extScore > 0 || p2.extScore > 0;

  const allInnings = record.sets.flatMap((s) => s.innings);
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
                {record.gameTitle || `Tournament #${gameNo}`}
              </Link>
            ) : (
              <span className="text-foreground">{record.gameTitle || "UMB Match"}</span>
            )}
            <span aria-hidden="true" className="text-border">/</span>
            <span className="font-mono tabular-nums text-muted-foreground">#{num}</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {totalInningsLabel > 0 ? `${totalInningsLabel} innings` : "UMB 3-Cushion"}
            </span>
            <ShareButton
              title={`${name1} vs ${name2} (${p1.score}–${p2.score}) — UMB Scorecard`}
              text={`UMB 3-cushion scorecard: ${name1} vs ${name2} (${p1.score}–${p2.score})`}
            />
          </div>
        </nav>

        {/* 2-Column Match Centre */}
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
                    {record.gameTitle ? (
                      gameNo !== null ? (
                        <Link href={`/umb/tournaments/${gameNo}`} prefetch={false} className="hover:underline">
                          {record.gameTitle}
                        </Link>
                      ) : (
                        record.gameTitle
                      )
                    ) : (
                      `${name1} vs ${name2}`
                    )}
                  </h1>
                  <Chip tone="neutral">{stageBadge ? stageBadge.label : "UMB 3-Cushion"}</Chip>
                  {matchMeta && matchMeta.tableNo > 0 && (
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      T{matchMeta.tableNo}
                    </span>
                  )}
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
                  <Chip tone="carom">{isDraw ? "FT · Draw" : hasShootout ? "FT · SO" : "FT"}</Chip>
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
                        {totalInningsLabel > 0 ? `${totalInningsLabel} innings` : "Caroms"}
                      </span>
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
              {vodHref && (
                <div className="flex flex-wrap items-center gap-2 border-t border-border/60 bg-secondary/30 px-4 py-2.5">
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
                </div>
              )}
            </section>

            {/* Progression Chart & Full Inning-by-Inning Table per Set */}
            {record.sets.length > 0 && record.sets.some((s) => s.innings.length > 0) ? (
              record.sets.map((set) => {
                if (set.innings.length === 0) return null;
                const last0 = set.innings.at(-1)?.players[0]?.sumScore ?? p1.score;
                const last1 = set.innings.at(-1)?.players[1]?.sumScore ?? p2.score;
                const peak = Math.max(last0, last1);
                const inferredTarget = peak === 30 || peak === 40 || peak === 50 ? peak : null;

                return (
                  <section
                    key={set.setNo}
                    aria-label={record.sets.length > 1 ? `Set ${set.setNo} scorecard` : "Match scorecard"}
                    className="overflow-hidden rounded-xl border border-border bg-card"
                  >
                    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-foreground">
                          {record.sets.length > 1 ? `Set ${set.setNo}` : "Score Progression & Inning Sheet"}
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
                Turn-by-turn inning details were not published for this match.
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
      </div>
    </>
  );
}
