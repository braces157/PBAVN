import type { Metadata } from "next";
import Link from "@/components/ui/link";
import {
  ArrowRight,
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  MapPin,
  Radio,
  Trophy,
  Users,
} from "lucide-react";
import { getUmbLiveFeed, getUmbRankings, getUmbTournaments } from "@/lib/umb/service";
import { matchPbaPlayerCode } from "@/lib/umb/player-bridge";
import { grouped } from "@/lib/format";
import { PageHeader } from "@/components/domain/filter-bar";
import { Card } from "@/components/ui/card";
import { Chip, LiveChip, RankBadge, SectionHeading, Stat, cn } from "@/components/ui/primitives";
import { UmbDegradedBanner, UmbSubnav } from "@/components/domain/umb/umb-subnav";
import { UmbCountryFlag, UmbEventLogo, UmbPlayerAvatar } from "@/components/domain/umb/umb-media";
import { UmbHubCatalog } from "@/components/domain/umb/umb-hub-catalog";
import { UmbHubRefresh } from "@/components/domain/umb/umb-hub-refresh";
import { UmbHubSchedulePreview } from "@/components/domain/umb/umb-hub-schedule-preview";
import { UmbKickoffTime } from "@/components/domain/umb/umb-time";
import {
  compareUmbMatchesSchedule,
  formatAvg,
  formatUmbDateRange,
  isLiveTableActive,
  isMatchFinished,
  isMatchLive,
  isPlayerTbd,
  isTournamentLive,
  safeExternalHttpsUrl,
  stripUmbMatchForUi,
  tournamentCategoryLabel,
  umbFlagCode,
} from "@/components/domain/umb/umb-format";

export const revalidate = 15;

export const metadata: Metadata = {
  title: "UMB 3-Cushion World Tour",
  description:
    "Live Cuesco tables, UMB 3-Cushion World Cups, World Championships, country player schedules, per-inning scorecards, and official WorldPlayers rankings.",
  alternates: { canonical: "/umb" },
  openGraph: {
    title: "UMB 3-Cushion World Tour — PBA Hub",
    description:
      "Live Cuesco tables, UMB 3-Cushion World Cups, World Championships, country player schedules, per-inning scorecards, and official WorldPlayers rankings.",
    type: "website",
  },
};

export default async function UmbHubPage() {
  const [tournamentsRes, liveFeed, rankings] = await Promise.all([
    getUmbTournaments(),
    getUmbLiveFeed(),
    getUmbRankings(),
  ]);

  const tournaments = tournamentsRes.tournaments;
  const spotlight =
    liveFeed.activeTournament ??
    tournaments.find(isTournamentLive) ??
    tournaments[0] ??
    null;
  const spotlightLive = spotlight ? isTournamentLive(spotlight) : false;

  const activeLiveTables = liveFeed.tables.filter(isLiveTableActive);
  const previewTables = liveFeed.tables.slice(0, 4);
  const scheduleMatches =
    liveFeed.scheduleMatches && liveFeed.scheduleMatches.length > 0
      ? liveFeed.scheduleMatches
      : liveFeed.todayMatches;

  // Keep /umb RSC payload lean: send live + next 24 upcoming (or latest 24) + pinned VN/KR slices.
  const previewScheduleMatches = (() => {
    if (scheduleMatches.length <= 36) return scheduleMatches.map(stripUmbMatchForUi);
    const ordered = [...scheduleMatches].sort(compareUmbMatchesSchedule);
    const picked = new Map<number, (typeof scheduleMatches)[number]>();
    for (const m of ordered) {
      if (isMatchLive(m)) picked.set(m.matchNo, m);
    }
    const nonFinished = ordered.filter((m) => !isMatchFinished(m));
    const core = nonFinished.length > 0 ? nonFinished.slice(0, 24) : ordered.slice(0, 24);
    for (const m of core) picked.set(m.matchNo, m);
    for (const pinned of ["VN", "KR"] as const) {
      let added = 0;
      for (const m of ordered) {
        if (added >= 8) break;
        if (m.players.some((p) => !isPlayerTbd(p) && umbFlagCode(p.nationality) === pinned)) {
          picked.set(m.matchNo, m);
          added += 1;
        }
      }
    }
    return [...picked.values()].map(stripUmbMatchForUi);
  })();

  const top10 = rankings.rows.slice(0, 10).map((row) => ({
    ...row,
    pbaMemCode: matchPbaPlayerCode({ nameEn: row.name }),
  }));
  const safePdfUrl = safeExternalHttpsUrl(rankings.pdfUrl);

  const anyDegraded = !tournamentsRes.reachable || !liveFeed.reachable || !rankings.reachable;
  const allOffline = !tournamentsRes.reachable && !liveFeed.reachable && !rankings.reachable;

  const headerDescParts = [
    tournaments.length > 0 ? `${tournaments.length} UMB stops` : null,
    activeLiveTables.length > 0
      ? `${activeLiveTables.length} live tables`
      : liveFeed.tables.length > 0
        ? `${liveFeed.tables.length} tables pre-session`
        : null,
    rankings.editionLabel || null,
  ].filter(Boolean);

  return (
    <>
      <UmbHubRefresh
        fetchedAt={liveFeed.fetchedAt}
        live={spotlightLive || activeLiveTables.length > 0}
        degraded={anyDegraded}
      />
      <PageHeader
        eyebrow="UMB 3-Cushion"
        title="UMB World Tour"
        description={
          headerDescParts.length > 0
            ? headerDescParts.join(" · ")
            : "World Cups, World Championships & WorldPlayers Rankings"
        }
      >
        <UmbSubnav active="overview" liveCount={activeLiveTables.length} />
      </PageHeader>

      <div className="wrap space-y-7 py-6 pb-12">
        {anyDegraded && (
          <UmbDegradedBanner
            message={
              allOffline
                ? "UMB, SOOP, and Cuesco feeds are unreachable or running in offline mode. Live tables, tournament archive, and rankings will populate once connectivity resumes."
                : "One or more upstream UMB feeds returned partial data. Available tournament, live, and ranking panels are shown below."
            }
          />
        )}

        {/* Active World Cup / Championship Spotlight */}
        {spotlight && (
          <section aria-label="Featured UMB tournament">
            <Card
              className={cn(
                "overflow-hidden p-5 sm:p-6",
                spotlightLive && "border-red-500/40",
              )}
            >
              <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                <div className="flex items-start gap-4">
                  <UmbEventLogo
                    logoUrl={spotlight.logoUrl}
                    title={spotlight.titleEn}
                    size="lg"
                    priority
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {spotlightLive ? (
                        <LiveChip label="In Play Now" />
                      ) : (
                        <Chip tone="carom">Latest Stop</Chip>
                      )}
                      <Chip tone="neutral">
                        {tournamentCategoryLabel(spotlight.eventCode, spotlight.titleEn)}
                      </Chip>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {formatUmbDateRange(spotlight.startDate, spotlight.endDate)}
                      </span>
                    </div>

                    <h2 className="mt-2 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                      <Link
                        href={`/umb/tournaments/${spotlight.gameNo}`}
                        prefetch={false}
                        className="hover:text-[var(--pba)] hover:no-underline"
                      >
                        {spotlight.titleEn}
                      </Link>
                    </h2>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {(spotlight.cityEn || spotlight.countryCode) && (
                        <span className="inline-flex items-center gap-1.5">
                          <UmbCountryFlag code={spotlight.countryCode} />
                          <MapPin className="size-3.5" aria-hidden="true" />
                          <span>
                            {spotlight.cityEn
                              ? `${spotlight.cityEn}${spotlight.countryCode ? `, ${spotlight.countryCode}` : ""}`
                              : spotlight.countryCode}
                          </span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Calendar className="size-3.5" aria-hidden="true" />
                        SOOP #{spotlight.gameNo} · Cuesco #{spotlight.cscNo}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 border-t border-border/70 pt-4 lg:border-t-0 lg:pt-0">
                  <div className="flex items-center gap-6">
                    <Stat
                      label={activeLiveTables.length > 0 ? "Live tables" : "Tables"}
                      value={grouped(
                        activeLiveTables.length > 0
                          ? activeLiveTables.length
                          : liveFeed.tables.length,
                      )}
                      accent={activeLiveTables.length > 0}
                    />
                    <Stat label="Matches" value={grouped(scheduleMatches.length)} />
                    <Stat label="Streams" value={grouped(liveFeed.streams.length)} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href="/umb/live"
                      prefetch={false}
                      className={cn(
                        "inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors hover:no-underline sm:min-h-[34px]",
                        activeLiveTables.length > 0
                          ? "bg-red-600 text-white hover:bg-red-700 hover:text-white"
                          : "border border-border bg-secondary text-foreground hover:bg-accent",
                      )}
                    >
                      <Radio className="size-3.5" aria-hidden="true" />
                      Live Arena
                    </Link>
                    <Link
                      href={`/umb/schedule?gameNo=${spotlight.gameNo}`}
                      prefetch={false}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--pba)]/35 bg-[var(--pba)]/8 px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-[var(--pba)]/15 hover:no-underline sm:min-h-[34px]"
                    >
                      <Users className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
                      <span>Country Schedule</span>
                    </Link>
                    <Link
                      href={`/umb/tournaments/${spotlight.gameNo}`}
                      prefetch={false}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[34px]"
                    >
                      <span>Draw</span>
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            </Card>
          </section>
        )}

        {/* Main 2-column content */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-7">
            {/* Cuesco Tables Preview (distinguishes LIVE vs Pre-session Scheduled!) */}
            {previewTables.length > 0 && (
              <section aria-label="Cuesco tables preview">
                <SectionHeading
                  eyebrow="Cuesco Scoring"
                  title={
                    activeLiveTables.length > 0
                      ? "Live Tables in Play"
                      : "Next Session Table Assignments"
                  }
                  action={
                    <Link
                      href="/umb/live"
                      prefetch={false}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--pba)] hover:underline"
                    >
                      <span>Open Live Arena ({liveFeed.tables.length})</span>
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  }
                />
                <div className={cn("mt-3 grid grid-cols-1 gap-3", previewTables.length > 1 && "sm:grid-cols-2")}>
                  {previewTables.map((table) => {
                    const isPaused = table.status === "paused";
                    const isScheduled = table.status === "scheduled";
                    const isPlaying = table.status === "playing";
                    return (
                      <Link
                        key={table.tableNo}
                        href="/umb/live"
                        prefetch={false}
                        className="group block overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-foreground/25 hover:no-underline"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-secondary/40 px-3.5 py-2 text-[12px]">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="font-mono font-semibold text-foreground">
                              T{table.tableNo}
                            </span>
                            {table.roundLabel && (
                              <span className="truncate text-muted-foreground">
                                · {table.roundLabel}
                              </span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {isScheduled ? (
                              <>
                                {table.kickoffIso && (
                                  <UmbKickoffTime
                                    kickoffIso={table.kickoffIso}
                                    venueTimeZone={spotlight?.venueTimeZone}
                                    className="text-[12px] text-muted-foreground"
                                  />
                                )}
                                <Chip tone="neutral">
                                  <Clock className="size-2.5" aria-hidden="true" />
                                  Scheduled
                                </Chip>
                              </>
                            ) : (
                              <>
                                <span className="font-mono tabular-nums text-muted-foreground">
                                  Inn {table.innings}
                                </span>
                                {isPaused ? (
                                  <Chip tone="amber">Break</Chip>
                                ) : isPlaying ? (
                                  <LiveChip label="Live" />
                                ) : (
                                  <Chip tone="neutral">Table</Chip>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                        <div className="divide-y divide-border/60">
                          {table.players.slice(0, 2).map((pl, idx) => (
                            <div
                              key={`${table.tableNo}-${idx}`}
                              className={cn(
                                "flex items-center justify-between gap-2 px-3.5 py-2.5",
                                pl.isCurrent && isPlaying && "bg-emerald-500/[0.06]",
                              )}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    "inline-block size-2 shrink-0 rounded-full",
                                    pl.isCurrent && isPlaying
                                      ? "bg-emerald-500 ring-2 ring-emerald-500/30"
                                      : "bg-border",
                                  )}
                                />
                                <UmbPlayerAvatar photoUrl={pl.photoUrl} name={pl.name || "TBD"} size="xs" />
                                <span className="min-w-0 break-words text-xs font-medium leading-snug text-foreground">
                                  {pl.name || "TBD"}
                                </span>
                                {!isScheduled && pl.currentRun > 0 && (
                                  <span className="rounded bg-emerald-500/15 px-1 py-px font-mono text-[12px] font-semibold text-emerald-800 dark:text-emerald-300">
                                    +{pl.currentRun}
                                  </span>
                                )}
                              </div>
                              {isScheduled ? (
                                <span className="font-mono text-xs text-muted-foreground">—</span>
                              ) : (
                                <div className="flex shrink-0 items-baseline gap-2 font-mono tabular-nums">
                                  <span className="text-[12px] text-muted-foreground">
                                    {formatAvg(pl.average)}
                                  </span>
                                  <span className="text-base font-bold text-foreground">
                                    {pl.score}
                                  </span>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Timezone-Aware Schedule Preview with Country Filter Chips */}
            <UmbHubSchedulePreview
              matches={previewScheduleMatches}
              totalMatchesCount={scheduleMatches.length}
              venueTimeZone={spotlight?.venueTimeZone ?? null}
              gameNo={spotlight?.gameNo ?? null}
            />

            {/* Tournament Catalog with status & year filters */}
            <section aria-label="UMB tournament catalog">
              <SectionHeading
                eyebrow="Tournament Archive"
                title="UMB Tournaments"
                description="World Cups, World Championships, National Teams, Ladies & Juniors since 2022."
              />
              <div className="mt-3">
                <UmbHubCatalog tournaments={tournaments} />
              </div>
            </section>
          </div>

          {/* Right Sidebar: Top-10 WorldPlayers Preview + Quick Links */}
          <aside className="min-w-0 space-y-5">
            <Card className="overflow-hidden" aria-label="UMB WorldPlayers top 10">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Trophy className="size-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <h2 className="text-sm font-semibold tracking-tight text-foreground">
                    WorldPlayers Top 10
                  </h2>
                </div>
                {rankings.editionLabel && (
                  <span className="font-mono text-[12px] text-muted-foreground">
                    {rankings.editionLabel.replace(/^Edition\s*/i, "Ed. ")}
                  </span>
                )}
              </div>

              {top10.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-muted-foreground">
                  Official UMB WorldPlayers rankings are temporarily unavailable.
                </div>
              ) : (
                <ul className="divide-y divide-border/60">
                  {top10.map((row) => (
                    <li
                      key={`${row.pos}-${row.name}`}
                      className="flex items-center justify-between gap-2.5 px-4 py-2.5 text-xs transition-colors hover:bg-accent/40"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <RankBadge rank={row.pos} size="sm" />
                        {row.playerNo ? (
                          <Link
                            href={`/umb/players/${row.playerNo}`}
                            prefetch={false}
                            className="shrink-0 hover:no-underline"
                            tabIndex={-1}
                            aria-hidden="true"
                          >
                            <UmbPlayerAvatar photoUrl={row.photoUrl} name={row.name} size="xs" />
                          </Link>
                        ) : (
                          <UmbPlayerAvatar photoUrl={row.photoUrl} name={row.name} size="xs" />
                        )}
                        <UmbCountryFlag code={row.federation} />
                        <div className="flex min-w-0 flex-col items-start gap-0.5">
                          {row.playerNo ? (
                            <Link
                              href={`/umb/players/${row.playerNo}`}
                              prefetch={false}
                              className="inline-flex min-h-[26px] max-w-full items-center truncate font-medium text-foreground hover:text-[var(--pba)] hover:underline"
                              title={row.name}
                            >
                              <span className="truncate">{row.name}</span>
                            </Link>
                          ) : (
                            <p className="truncate font-medium text-foreground" title={row.name}>
                              {row.name}
                            </p>
                          )}
                          {row.pbaMemCode && (
                            <Link
                              href={`/players/${encodeURIComponent(row.pbaMemCode)}`}
                              prefetch={false}
                              className="inline-flex min-h-[26px] items-center rounded border border-[var(--pba)]/25 bg-[var(--pba)]/8 px-1.5 font-mono text-[12px] font-semibold text-[var(--pba)] hover:bg-[var(--pba)]/15 hover:no-underline"
                            >
                              PBA Profile <span aria-hidden="true" className="ml-0.5">→</span>
                            </Link>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-foreground">
                        {grouped(row.points)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="border-t border-border bg-secondary/25 px-4 py-2.5">
                <Link
                  href="/umb/rankings"
                  prefetch={false}
                  className="inline-flex w-full items-center justify-between text-xs font-semibold text-[var(--pba)] hover:underline"
                >
                  <span>
                    Full WorldPlayers rankings
                    {rankings.rows.length > 0 ? ` (${grouped(rankings.rows.length)})` : ""}
                  </span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </Card>

            {/* Quick Country Schedule & Official Sources */}
            <Card className="overflow-hidden" aria-label="UMB quick links">
              <div className="border-b border-border bg-secondary/40 px-4 py-3">
                <h2 className="text-sm font-semibold tracking-tight text-foreground">Quick Links</h2>
              </div>
              <ul className="divide-y divide-border/60 text-xs">
                <li>
                  <Link
                    href="/umb/players"
                    prefetch={false}
                    className="flex items-center justify-between px-4 py-3 font-medium text-foreground transition-colors hover:bg-accent/45 hover:no-underline"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Users className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
                      UMB Players Directory (1,000+ profiles)
                    </span>
                    <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/umb/schedule?country=VN&view=players"
                    prefetch={false}
                    className="flex items-center justify-between px-4 py-3 font-medium text-foreground transition-colors hover:bg-accent/45 hover:no-underline"
                  >
                    <span className="inline-flex items-center gap-2">
                      <UmbCountryFlag code="VN" />
                      Vietnam Players Schedule (VN)
                    </span>
                    <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/umb/schedule?country=KR&view=players"
                    prefetch={false}
                    className="flex items-center justify-between px-4 py-3 font-medium text-foreground transition-colors hover:bg-accent/45 hover:no-underline"
                  >
                    <span className="inline-flex items-center gap-2">
                      <UmbCountryFlag code="KR" />
                      Korea Players Schedule (KR)
                    </span>
                    <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/umb/live"
                    prefetch={false}
                    className="flex items-center justify-between px-4 py-3 font-medium text-foreground transition-colors hover:bg-accent/45 hover:no-underline"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Radio className="size-3.5 text-red-600 dark:text-red-400" aria-hidden="true" />
                      UMB Live Arena &amp; Streams
                    </span>
                    <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
                <li>
                  <Link
                    href="/umb/rankings"
                    prefetch={false}
                    className="flex items-center justify-between px-4 py-3 font-medium text-foreground transition-colors hover:bg-accent/45 hover:no-underline"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Trophy className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      Searchable World Rankings
                    </span>
                    <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
                {safePdfUrl && (
                  <li>
                    <a
                      href={safePdfUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="flex items-center justify-between px-4 py-3 font-medium text-foreground transition-colors hover:bg-accent/45 hover:no-underline"
                    >
                      <span className="inline-flex items-center gap-2">
                        <FileText className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        Official WorldPlayers PDF
                      </span>
                      <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    </a>
                  </li>
                )}
                <li>
                  <a
                    href="https://www.umb-carom.org/"
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center justify-between px-4 py-3 font-medium text-foreground transition-colors hover:bg-accent/45 hover:no-underline"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Globe className="size-3.5 text-muted-foreground" aria-hidden="true" />
                      umb-carom.org (Official UMB)
                    </span>
                    <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </a>
                </li>
              </ul>
            </Card>
          </aside>
        </div>
      </div>
    </>
  );
}
