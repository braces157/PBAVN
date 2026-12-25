import type { Metadata } from "next";
import { getUmbPlayers } from "@/lib/umb/service";
import { compactPlayers } from "./players-data";
import { grouped } from "@/lib/format";
import { PageHeader } from "@/components/domain/filter-bar";
import { Chip } from "@/components/ui/primitives";
import { UmbDegradedBanner, UmbSubnav } from "@/components/domain/umb/umb-subnav";
import { UmbPlayersDirectory } from "@/components/domain/umb/umb-players-directory";
import {
  DEFAULT_FILTERS,
  decodeDirectoryPlayer,
  directoryOptions,
  directoryResults,
} from "@/components/domain/umb/umb-directory-model";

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

  // Only the first page travels with the HTML; the directory fetches the rest on demand.
  const compactRows = compactPlayers(players);
  const decoded = compactRows.map(decodeDirectoryPlayer);
  const rowByNo = new Map(compactRows.map((row) => [row[0], row]));
  const firstPage = directoryResults(decoded, DEFAULT_FILTERS).slice(0, 60).map((p) => rowByNo.get(p.playerNo)!);
  const summary = { total: decoded.length, options: directoryOptions(decoded) };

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

        <UmbPlayersDirectory initialRows={firstPage} summary={summary} />
      </div>
    </>
  );
}
