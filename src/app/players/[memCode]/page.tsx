import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getPlayerProfile } from "@/lib/pba/profile";
import { normalizePlayer } from "@/lib/normalize";
import { ProfileMatchHistory, ProfileMatchHistorySkeleton } from "@/components/domain/player-match-history";
import { isValidMemCode } from "@/lib/security";
import { profileModel } from "./profile-model";
import { ProfileHero } from "./profile-hero";
import { SeasonStats } from "./season-stats";
import { TourResults } from "./tour-results";
import { CareerSidebar } from "./career-sidebar";

export const revalidate = 900;

interface PageProps {
  params: Promise<{ memCode: string }>;
  searchParams: SearchParams<"season">;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { memCode } = await params;
  if (!isValidMemCode(memCode)) return { title: "Player not found" };
  const profile = await getPlayerProfile(memCode, (await readQuery(searchParams)).season);
  if (!profile) return { title: "Player not found" };
  const player = normalizePlayer(profile.raw);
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
  const { season: seasonParam } = await readQuery(searchParams);

  const profile = await getPlayerProfile(memCode, seasonParam);
  if (!profile) notFound();
  const model = profileModel(memCode, profile);
  const { raw, seasonCode, seasonTitle, player, pbaType, hasData, line } = model;

  return (
    <>
      <ProfileHero model={model} />
      <div className="wrap py-6">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-6">
            <SeasonStats model={model} />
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
            <TourResults model={model} />
          </div>
          <CareerSidebar model={model} />
        </div>
      </div>
    </>
  );
}
