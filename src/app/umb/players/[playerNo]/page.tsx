import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  ArrowRight,
  Calendar,
  MapPin,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { getUmbPlayerDetails, getUmbPlayerHero } from "@/lib/umb/service";
import { grouped } from "@/lib/format";
import { ShareButton } from "@/components/ui/share-button";
import { Card } from "@/components/ui/card";
import { Chip, LiveChip, RankBadge, Stat } from "@/components/ui/primitives";
import { UmbDegradedBanner, UmbSubnav } from "@/components/domain/umb/umb-subnav";
import {
  UmbCountryFlag,
  UmbCountryPlate,
  UmbEventLogo,
  UmbPlayerAvatar,
} from "@/components/domain/umb/umb-media";
import {
  UmbPlayerMatches,
  type ProfileMatchItem,
} from "@/components/domain/umb/umb-player-matches";
import {
  federationLabel,
  formatAvg,
  formatUmbDateRange,
  isTournamentLive,
  stripUmbMatchForUi,
  umbFlagCode,
} from "@/components/domain/umb/umb-format";

export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

const PLAYER_NO_RE = /^\d{1,8}$/;

interface PageProps {
  params: Promise<{ playerNo: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { playerNo } = await params;
  if (!PLAYER_NO_RE.test(playerNo)) return { title: "Player not found" };
  const num = Number(playerNo);
  const hero = getUmbPlayerHero(num);
  if (!hero) return { title: "Player not found" };

  const name = hero.nameEn || hero.nick || hero.nameKo || `UMB Player #${num}`;
  const avgBit = hero.average !== null ? `${hero.average.toFixed(3)} AVG · ` : "";
  const title = `${name} — UMB 3-Cushion Profile`;
  const description = `${avgBit}${hero.wins}W–${hero.losses}L across ${hero.matches} UMB matches (HR ${hero.bestHighRun}). Upcoming schedule, recent scorecards, and tournament log.`;

  return {
    title,
    description,
    alternates: { canonical: `/umb/players/${num}` },
    openGraph: { title: `${title} — PBA Hub`, description, type: "website" },
  };
}

function PlayerDetailsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_328px]" aria-busy="true">
      <div className="space-y-4">
        <div className="h-6 w-48 animate-pulse rounded bg-secondary" />
        <div className="space-y-2 rounded-xl border border-border bg-card p-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-secondary/60" />
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-xl border border-border bg-card" />
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    </div>
  );
}

async function PlayerDetailsSection({
  playerNo,
  countryIso2,
}: {
  playerNo: number;
  countryIso2: string;
}) {
  const details = await getUmbPlayerDetails(playerNo);
  if (!details) return null;

  const { reachable, worldRank, worldPoints, upcomingMatches, recentMatches, tournamentsPlayed } =
    details;

  // Map gameNo -> venueTimeZone from tournamentsPlayed so every match converts cleanly.
  const tzByGameNo = new Map<number, string | null>(
    tournamentsPlayed.map((t) => [t.gameNo, t.venueTimeZone ?? null]),
  );

  const enrichedUpcoming: ProfileMatchItem[] = upcomingMatches.map((m) => ({
    ...stripUmbMatchForUi(m),
    tournamentTitle: m.tournamentTitle,
    venueTimeZone: tzByGameNo.get(m.gameNo) ?? null,
  }));
  const enrichedRecent: ProfileMatchItem[] = recentMatches.map((m) => ({
    ...stripUmbMatchForUi(m),
    tournamentTitle: m.tournamentTitle,
    venueTimeZone: tzByGameNo.get(m.gameNo) ?? null,
  }));

  const primaryVenueTz =
    enrichedUpcoming[0]?.venueTimeZone ??
    tournamentsPlayed.find(isTournamentLive)?.venueTimeZone ??
    tournamentsPlayed[0]?.venueTimeZone ??
    null;

  return (
    <>
      {!reachable && (
        <UmbDegradedBanner message="Live UMB/SOOP feeds are unreachable or running in offline mode. Displaying cached 2022–2026 career stats and portrait." />
      )}

      {/* 2-Column Body: Upcoming & Recent Matches | WorldPlayers Standing & Recent Tournaments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_328px]">
        <div className="min-w-0">
          <UmbPlayerMatches
            playerNo={playerNo}
            countryIso2={countryIso2}
            upcomingMatches={enrichedUpcoming}
            recentMatches={enrichedRecent}
            primaryVenueTimeZone={primaryVenueTz}
          />
        </div>

        <aside className="min-w-0 space-y-5">
          {/* WorldPlayers Standing Card */}
          {worldRank !== null && (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <Trophy className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-foreground">WorldPlayers Standing</h2>
                </div>
                <RankBadge rank={worldRank} size="sm" />
              </div>
              <div className="flex items-center justify-between px-4 py-3.5 text-xs">
                <div>
                  <p className="text-muted-foreground">Official UMB Points</p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                    {worldPoints !== null ? grouped(worldPoints) : "—"}
                  </p>
                </div>
                <Link
                  href="/umb/rankings"
                  prefetch={false}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--pba)] hover:underline"
                >
                  <span>Full table</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </Card>
          )}

          {/* Recent Tournaments */}
          <Card className="overflow-hidden" aria-label="Recent UMB tournaments played">
            <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
              <h2 className="text-sm font-semibold text-foreground">Recent Tournaments</h2>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {tournamentsPlayed.length}
              </span>
            </div>

            {tournamentsPlayed.length === 0 ? (
              <p className="px-4 py-5 text-xs text-muted-foreground">
                Tournament list unavailable offline.
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {tournamentsPlayed.map((t) => {
                  const live = isTournamentLive(t);
                  return (
                    <li key={t.gameNo}>
                      <Link
                        href={`/umb/tournaments/${t.gameNo}`}
                        prefetch={false}
                        className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-accent/45 hover:no-underline"
                      >
                        <UmbEventLogo logoUrl={t.logoUrl} title={t.titleEn} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {live && <LiveChip label="Live" />}
                            <span className="inline-flex items-center gap-1 font-mono text-[12px] tabular-nums text-muted-foreground">
                              <Calendar className="size-3" aria-hidden="true" />
                              {formatUmbDateRange(t.startDate, t.endDate)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-foreground group-hover:text-[var(--pba)]">
                            {t.titleEn}
                          </p>
                          {(t.cityEn || t.countryCode) && (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-muted-foreground">
                              <UmbCountryFlag code={t.countryCode} />
                              <MapPin className="size-2.5" aria-hidden="true" />
                              <span>{t.cityEn || t.countryCode}</span>
                            </p>
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}

export default async function UmbPlayerProfilePage({ params }: PageProps) {
  const { playerNo } = await params;
  if (!PLAYER_NO_RE.test(playerNo)) notFound();

  const num = Number(playerNo);
  const player = getUmbPlayerHero(num);
  if (!player) notFound();

  const name = (player.nameEn || player.nick || player.nameKo || `Player #${num}`).trim();
  const iso2 = umbFlagCode(player.nationality);
  const winPct =
    player.matches > 0 ? Math.round((player.wins / player.matches) * 100) : null;
  const recordLabel = `${player.wins}–${player.losses}${player.draws > 0 ? `–${player.draws}` : ""}`;

  return (
    <>
      <div className="border-b border-border bg-card">
        <div className="wrap py-3">
          <UmbSubnav active="players" />
        </div>
      </div>

      <div className="wrap space-y-6 pb-12 pt-5">
        {/* Breadcrumb & Share */}
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <Link href="/umb" prefetch={false} className="hover:text-foreground">
              UMB Hub
            </Link>
            <span aria-hidden="true" className="text-border">/</span>
            <Link href="/umb/players" prefetch={false} className="hover:text-foreground">
              Players
            </Link>
            <span aria-hidden="true" className="text-border">/</span>
            <span className="font-medium text-foreground">{name}</span>
          </div>

          <ShareButton
            title={`${name} — UMB 3-Cushion Profile`}
            text={`UMB career stats & schedule for ${name}`}
          />
        </nav>

        {/* Instant Zero-Network Profile Hero Card */}
        <section aria-label="Player profile overview">
          <Card className="overflow-hidden">
            <div className="flex flex-col justify-between gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
              <div className="flex items-center gap-4">
                <UmbPlayerAvatar
                  photoUrl={player.photoUrl}
                  name={name}
                  size="xl"
                  priority
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <UmbCountryPlate code={player.nationality} />
                    <Chip tone="neutral" className="font-mono">
                      SOOP #{player.playerNo}
                    </Chip>
                  </div>

                  <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                    {name}
                  </h1>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {player.nameKo && player.nameKo !== name && (
                      <span className="font-medium text-foreground/80">{player.nameKo}</span>
                    )}
                    {iso2 && <span>{federationLabel(iso2)}</span>}
                    {player.lastMatchDate && (
                      <span className="font-mono tabular-nums">
                        Last match: {player.lastMatchDate}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {player.pbaMemCode && (
                  <Link
                    href={`/players/${encodeURIComponent(player.pbaMemCode)}`}
                    prefetch={false}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--pba)]/40 bg-[var(--pba)]/10 px-3.5 text-xs font-semibold text-[var(--pba)] transition-colors hover:bg-[var(--pba)]/18 hover:no-underline sm:min-h-[34px]"
                  >
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    <span>PBA Tour Profile</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                )}

                {iso2 && (
                  <Link
                    href={`/umb/schedule?country=${encodeURIComponent(iso2)}&view=players`}
                    prefetch={false}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[34px]"
                  >
                    <Users className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>{iso2} Schedule</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Career Stats Strip */}
            <dl className="grid grid-cols-2 gap-px border-t border-border bg-border sm:grid-cols-5">
              <div className="bg-card px-4 py-3.5 sm:px-5">
                <Stat
                  label="Career AVG"
                  value={formatAvg(player.average)}
                  hint={
                    player.totalInnings > 0
                      ? `${grouped(player.totalScore)} pts / ${grouped(player.totalInnings)} inn`
                      : "2022–2026 UMB"
                  }
                />
              </div>
              <div className="bg-card px-4 py-3.5 sm:px-5">
                <Stat
                  label="Best High Run"
                  value={player.bestHighRun > 0 ? String(player.bestHighRun) : "—"}
                  hint="Single-inning high"
                />
              </div>
              <div className="bg-card px-4 py-3.5 sm:px-5">
                <Stat
                  label="Record (W–L)"
                  value={recordLabel}
                  hint={winPct !== null ? `${winPct}% win rate` : "No decisions"}
                  accent={winPct !== null && winPct >= 55}
                />
              </div>
              <div className="bg-card px-4 py-3.5 sm:px-5">
                <Stat
                  label="Matches"
                  value={grouped(player.matches)}
                  hint="2022–2026 archive"
                />
              </div>
              <div className="col-span-2 bg-card px-4 py-3.5 sm:col-span-1 sm:px-5">
                <Stat
                  label="Tournaments"
                  value={grouped(player.eventsCount)}
                  hint="UMB events played"
                />
              </div>
            </dl>
          </Card>
        </section>

        {/* Streamed Live Details (Rankings, Upcoming Schedule, Recent Matches & Tournaments) */}
        <Suspense fallback={<PlayerDetailsSkeleton />}>
          <PlayerDetailsSection playerNo={num} countryIso2={iso2} />
        </Suspense>
      </div>
    </>
  );
}
