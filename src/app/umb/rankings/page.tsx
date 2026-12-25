import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { ExternalLink, FileText } from "lucide-react";
import { getUmbRankings } from "@/lib/umb/service";
import { matchPbaPlayerCode } from "@/lib/umb/player-bridge";
import { compactRankings, summarizeRankings } from "./rankings-data";
import { grouped } from "@/lib/format";
import { PageHeader } from "@/components/domain/filter-bar";
import { Badge } from "@/components/ui/badge";
import { Chip, EmptyState, RankBadge } from "@/components/ui/primitives";
import { UmbDegradedBanner, UmbSubnav } from "@/components/domain/umb/umb-subnav";
import { UmbCountryPlate, UmbPlayerAvatar } from "@/components/domain/umb/umb-media";
import { UmbRankingsView } from "@/components/domain/umb/umb-rankings-view";
import { safeExternalHttpsUrl } from "@/components/domain/umb/umb-format";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "UMB WorldPlayers Rankings",
  description:
    "Official UMB 3-Cushion WorldPlayers rankings across 3,650+ international players — filter by Vietnam (VN), Korea (KR), federation, and PBA crossover profiles.",
  alternates: { canonical: "/umb/rankings" },
  openGraph: {
    title: "UMB WorldPlayers Rankings — PBA Hub",
    description:
      "Official UMB 3-Cushion WorldPlayers rankings across 3,650+ international players — filter by Vietnam (VN), Korea (KR), federation, and PBA crossover profiles.",
    type: "website",
  },
};

export default async function UmbRankingsPage() {
  const rankings = await getUmbRankings();

  const compactRows = compactRankings(rankings.rows);
  const summary = summarizeRankings(compactRows);
  // Only the first page travels with the HTML; the view fetches the rest on demand.
  const firstPage = [...compactRows].sort((a, b) => a[0] - b[0]).slice(0, 100);

  const podium = rankings.rows.slice(0, 3).map((row) => ({
    ...row,
    pbaMemCode: matchPbaPlayerCode({ nameEn: row.name }),
  }));
  const safePdfUrl = safeExternalHttpsUrl(rankings.pdfUrl);

  return (
    <>
      <PageHeader
        eyebrow="World Rankings"
        title="UMB WorldPlayers Rankings"
        description={
          rankings.rows.length > 0
            ? `${rankings.editionLabel || "Official WorldPlayers"} · ${grouped(rankings.rows.length)} players · ${summary.federations.length} federations`
            : "Official UMB 3-Cushion WorldPlayers Standings"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <UmbSubnav active="rankings" />
          <div className="flex flex-wrap items-center gap-2">
            {rankings.editionLabel && <Chip tone="carom">{rankings.editionLabel}</Chip>}
            {safePdfUrl && (
              <a
                href={safePdfUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px]"
              >
                <FileText className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span>Official PDF</span>
                <ExternalLink className="size-3 text-muted-foreground" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </PageHeader>

      <div className="wrap space-y-5 py-5 pb-12 sm:py-6">
        {!rankings.reachable && (
          <UmbDegradedBanner message="Official UMB rankings page (umb-carom.org/ranking) is currently unreachable or running in offline mode." />
        )}

        {rankings.rows.length === 0 ? (
          <EmptyState
            title="No UMB ranking table loaded"
            description="Official WorldPlayers standings from umb-carom.org could not be retrieved right now."
            action={
              <Link
                href="/umb"
                prefetch={false}
                className="mt-1 inline-flex h-8 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent hover:no-underline"
              >
                Back to UMB Hub
              </Link>
            }
          />
        ) : (
          <>
            {/* Top 3 World Podium */}
            <div className="grid gap-3.5 sm:grid-cols-3">
              {podium.map((row, idx) => (
                <div
                  key={`${row.pos}-${row.name}`}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-accent/35"
                >
                  <RankBadge rank={row.pos} />
                  {row.playerNo ? (
                    <Link
                      href={`/umb/players/${row.playerNo}`}
                      prefetch={false}
                      className="shrink-0 hover:no-underline"
                      tabIndex={-1}
                      aria-hidden="true"
                    >
                      <UmbPlayerAvatar photoUrl={row.photoUrl} name={row.name} size="md" ring={idx === 0} priority />
                    </Link>
                  ) : (
                    <UmbPlayerAvatar photoUrl={row.photoUrl} name={row.name} size="md" ring={idx === 0} priority />
                  )}
                  <div className="min-w-0 flex-1">
                    {row.playerNo ? (
                      <Link
                        href={`/umb/players/${row.playerNo}`}
                        prefetch={false}
                        className="block truncate text-sm font-semibold text-foreground hover:text-[var(--pba)] hover:underline"
                        title={row.name}
                      >
                        {row.name}
                      </Link>
                    ) : (
                      <p className="truncate text-sm font-semibold text-foreground" title={row.name}>
                        {row.name}
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <UmbCountryPlate code={row.federation} />
                      {row.pbaMemCode && (
                        <Link
                          href={`/players/${encodeURIComponent(row.pbaMemCode)}`}
                          prefetch={false}
                          className="rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[12px] font-semibold text-[var(--pba)] hover:underline"
                        >
                          PBA ↗
                        </Link>
                      )}
                    </div>
                  </div>
                  <Badge
                    variant={idx === 0 ? "default" : "secondary"}
                    className="shrink-0 font-mono text-[12px] tabular-nums"
                  >
                    {grouped(row.points)} pts
                  </Badge>
                </div>
              ))}
            </div>

            {/* Edition & Crossover summary strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 px-4 py-3 text-xs text-muted-foreground">
              <p>
                <strong className="font-semibold text-foreground">UMB WorldPlayers:</strong>{" "}
                Rolling 3-cushion ranking from World Cups, World Championships &amp; Continental Championships
                {summary.crossover > 0 ? ` · ${summary.crossover} PBA crossover profiles linked.` : "."}
              </p>
              <a
                href="https://www.umb-carom.org/ranking"
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--pba)] hover:underline"
              >
                <span>umb-carom.org/ranking</span>
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </div>

            {/* Full Searchable & Filterable Table */}
            <UmbRankingsView initialRows={firstPage} summary={summary} />
          </>
        )}
      </div>
    </>
  );
}
