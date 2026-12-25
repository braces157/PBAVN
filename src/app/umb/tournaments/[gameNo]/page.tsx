import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Calendar, MapPin, Radio, Users } from "lucide-react";
import { getUmbTournamentMatches } from "@/lib/umb/service";
import { matchPbaPlayerCode } from "@/lib/umb/player-bridge";
import { PageHeader } from "@/components/domain/filter-bar";
import { ShareButton } from "@/components/ui/share-button";
import { Chip, EmptyState, LiveChip, TextLink } from "@/components/ui/primitives";
import { UmbDegradedBanner, UmbSubnav } from "@/components/domain/umb/umb-subnav";
import { UmbCountryFlag, UmbEventLogo } from "@/components/domain/umb/umb-media";
import { UmbTournamentMatches } from "@/components/domain/umb/umb-tournament-matches";
import {
  formatUmbDateRange,
  isPlayerTbd,
  isTournamentLive,
  stripUmbMatchForUi,
  tournamentCategoryLabel,
  umbPlayerLookupKey,
} from "@/components/domain/umb/umb-format";

export const revalidate = 30;
export function generateStaticParams() {
  return [];
}

const GAME_NO_RE = /^\d{1,6}$/;

const loadTournament = cache(async (gameNo: number) => getUmbTournamentMatches(gameNo));

interface PageProps {
  params: Promise<{ gameNo: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { gameNo } = await params;
  if (!GAME_NO_RE.test(gameNo)) return { title: "Tournament not found" };
  const num = Number(gameNo);
  const { tournament, matches } = await loadTournament(num);
  const title = tournament?.titleEn ?? `UMB Tournament #${num}`;
  const description = tournament
    ? `${tournament.titleEn}${tournament.cityEn ? ` in ${tournament.cityEn}` : ""} — ${matches.length} matches, stage brackets, averages, high runs, per-inning scorecards, and SOOP VOD replays.`
    : `UMB 3-cushion tournament results, stage draws, and per-inning match scorecards.`;

  return {
    title,
    description,
    alternates: { canonical: `/umb/tournaments/${num}` },
    openGraph: { title: `${title} — PBA Hub`, description, type: "website" },
  };
}

export default async function UmbTournamentPage({ params }: PageProps) {
  const { gameNo } = await params;
  if (!GAME_NO_RE.test(gameNo)) notFound();
  const num = Number(gameNo);

  const { reachable, tournament, matches } = await loadTournament(num);

  // Resolve PBA cross-tour links server-side for every unique non-TBD player in the tournament.
  const pbaCodeByPlayerKey: Record<string, string> = {};
  const uniquePlayers = new Set<string>();
  let recordCount = 0;
  let vodCount = 0;

  for (const m of matches) {
    if (m.hasRecord) recordCount += 1;
    if (m.replayNo > 0 || m.highlightNo > 0) vodCount += 1;
    for (const p of m.players) {
      if (isPlayerTbd(p)) continue;
      const key = umbPlayerLookupKey(p);
      uniquePlayers.add(key);
      if (key in pbaCodeByPlayerKey) continue;
      const code = matchPbaPlayerCode({ nameKo: p.nameKo, nameEn: p.nameEn });
      if (code) pbaCodeByPlayerKey[key] = code;
    }
  }

  const live = tournament ? isTournamentLive(tournament) : false;
  const title = tournament?.titleEn ?? `UMB Tournament #${num}`;
  const category = tournament
    ? tournamentCategoryLabel(tournament.eventCode, tournament.titleEn)
    : "UMB Event";

  return (
    <>
      <PageHeader
        eyebrow="UMB Tournament Centre"
        title={title}
        description={
          tournament
            ? `${category} · ${formatUmbDateRange(tournament.startDate, tournament.endDate)}`
            : `SOOP Game #${num}`
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <UmbSubnav active="none" />
            <div className="flex flex-wrap items-center gap-2">
              {live && (
                <Link
                  href="/umb/live"
                  prefetch={false}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-red-700 hover:text-white hover:no-underline sm:min-h-[32px]"
                >
                  <Radio className="size-3.5" aria-hidden="true" />
                  Live Arena
                </Link>
              )}
              <Link
                href={`/umb/schedule?gameNo=${num}`}
                prefetch={false}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px]"
              >
                <Users className="size-3.5 text-[var(--pba)]" aria-hidden="true" />
                <span>Country Schedule</span>
              </Link>
              <ShareButton title={`${title} — UMB Tournament Centre`} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-secondary/35 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <UmbEventLogo logoUrl={tournament?.logoUrl} title={title} size="sm" />
              <div className="min-w-0">
                <nav
                  aria-label="Breadcrumb"
                  className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
                >
                  <Link href="/umb" prefetch={false} className="hover:text-foreground">
                    UMB Hub
                  </Link>
                  <span aria-hidden="true" className="text-border">/</span>
                  <span className="truncate font-medium text-foreground">{title}</span>
                </nav>

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {live ? <LiveChip label="In play" /> : <Chip tone="neutral">{tournament?.status || "Archive"}</Chip>}
                  {(tournament?.cityEn || tournament?.countryCode) && (
                    <span className="inline-flex items-center gap-1.5">
                      <UmbCountryFlag code={tournament.countryCode} />
                      <MapPin className="size-3" aria-hidden="true" />
                      <span>
                        {tournament.cityEn
                          ? `${tournament.cityEn}${tournament.countryCode ? `, ${tournament.countryCode}` : ""}`
                          : tournament.countryCode}
                      </span>
                    </span>
                  )}
                  {tournament && (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Calendar className="size-3" aria-hidden="true" />
                      {formatUmbDateRange(tournament.startDate, tournament.endDate)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
              <Chip tone="carom">{matches.length} matches</Chip>
              {uniquePlayers.size > 0 && <Chip tone="neutral">{uniquePlayers.size} players</Chip>}
              {recordCount > 0 && <Chip tone="cloth">{recordCount} scorecards</Chip>}
              {vodCount > 0 && <Chip tone="neutral">{vodCount} VODs</Chip>}
            </div>
          </div>
        </div>
      </PageHeader>

      <div className="wrap space-y-5 py-6 pb-12">
        {!reachable && (
          <UmbDegradedBanner message="SOOP Billiards tournament endpoint is currently unreachable or running in offline mode." />
        )}

        {!reachable && !tournament && matches.length === 0 ? (
          <EmptyState
            title="Tournament data unavailable"
            description="Could not load matches for this UMB tournament while upstream feeds are offline."
            action={<TextLink href="/umb">Back to UMB Hub</TextLink>}
          />
        ) : (
          <UmbTournamentMatches
            gameNo={num}
            venueTimeZone={tournament?.venueTimeZone ?? null}
            matches={matches.map(stripUmbMatchForUi)}
            pbaCodeByPlayerKey={pbaCodeByPlayerKey}
          />
        )}
      </div>
    </>
  );
}
