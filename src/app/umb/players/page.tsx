import type { Metadata } from "next";
import { Suspense } from "react";
import { getUmbPlayers } from "@/lib/umb/service";
import { grouped } from "@/lib/format";
import { PageHeader } from "@/components/domain/filter-bar";
import { Chip } from "@/components/ui/primitives";
import { UmbDegradedBanner, UmbSubnav } from "@/components/domain/umb/umb-subnav";
import {
  UmbPlayersDirectory,
  type UmbPlayerDirectoryTuple,
} from "@/components/domain/umb/umb-players-directory";
import { packUmbPhotoUrl } from "@/components/domain/umb/umb-format";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "UMB Players Directory",
  description:
    "Browse 1,000+ international UMB 3-Cushion players with official portraits, career averages, best high runs, win-loss records, WorldPlayers rankings, and PBA crossover profiles.",
  alternates: { canonical: "/umb/players" },
  openGraph: {
    title: "UMB Players Directory — PBA Hub",
    description:
      "Browse 1,000+ international UMB 3-Cushion players with official portraits, career averages, best high runs, win-loss records, WorldPlayers rankings, and PBA crossover profiles.",
    type: "website",
  },
};

export default async function UmbPlayersPage() {
  const { reachable, editionLabel, players } = await getUmbPlayers();

  const portraitCount = players.filter((p) => Boolean(p.photoUrl)).length;
  const crossoverCount = players.filter((p) => Boolean(p.pbaMemCode)).length;

  const compactRows: UmbPlayerDirectoryTuple[] = players.map((p) => [
    p.playerNo,
    p.nameEn || p.nick || "",
    p.nameKo,
    p.nationality,
    packUmbPhotoUrl(p.photoUrl),
    p.matches,
    p.wins,
    p.losses,
    p.draws,
    p.average,
    p.bestHighRun,
    p.eventsCount,
    p.worldRank,
    p.worldPoints,
    p.pbaMemCode,
  ]);

  return (
    <>
      <PageHeader
        eyebrow="UMB Directory"
        title="UMB Players"
        description={`${grouped(players.length)} players · ${grouped(portraitCount)} portraits · 2022–2026 UMB archive${crossoverCount > 0 ? ` · ${crossoverCount} PBA crossover` : ""}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <UmbSubnav active="players" />
          {editionLabel && <Chip tone="carom">{editionLabel}</Chip>}
        </div>
      </PageHeader>

      <div className="wrap space-y-5 py-6 pb-12">
        {!reachable && (
          <UmbDegradedBanner message="Live UMB WorldPlayers rankings could not be reached — displaying cached 2022–2026 career stats and portraits from the UMB player index." />
        )}

        <Suspense fallback={<div className="h-[520px] rounded-xl border border-border bg-card" />}>
          <UmbPlayersDirectory rows={compactRows} />
        </Suspense>
      </div>
    </>
  );
}
