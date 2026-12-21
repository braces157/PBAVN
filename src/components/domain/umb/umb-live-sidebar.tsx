import Link from "next/link";
import { ArrowRight, Calendar, ExternalLink, Eye, MapPin, Tv } from "lucide-react";
import type { UmbLiveFeed, UmbLiveStream } from "@/lib/umb/types";
import { grouped } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { LiveChip } from "@/components/ui/primitives";
import { UmbCountryFlag, UmbEventLogo } from "./umb-media";
import { formatUmbDateRange, soopStreamUrl } from "./umb-format";

export function LiveSidebar({ activeTournament, officialStreams }: {
  activeTournament: UmbLiveFeed["activeTournament"];
  officialStreams: UmbLiveStream[];
}) {
  return (
    <aside className="min-w-0 space-y-5">
      {/* Official SOOP Streams */}
      <Card className="overflow-hidden" aria-label="SOOP live streams">
        <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
          <div className="flex items-center gap-2">
            <Tv className="size-4 text-muted-foreground" aria-hidden="true" />
            <h2 className="text-sm font-semibold tracking-tight text-foreground">SOOP Live Streams</h2>
          </div>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {officialStreams.length}
          </span>
        </div>

        {officialStreams.length === 0 ? (
          <div className="px-4 py-5 text-xs leading-relaxed text-muted-foreground">
            No active SOOP Billiards broadcasts detected right now. Official UMB World Cup streams appear here automatically during tournament play.
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {officialStreams.slice(0, 8).map((stream) => {
              const href = soopStreamUrl(stream.liveId, stream.broadNo);
              const inner = (
                <div className="flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-accent/50">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {stream.official && <LiveChip label="Official" />}
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {stream.liveId}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-foreground">
                      {stream.title || "UMB Live Broadcast"}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-muted-foreground">
                      <Eye className="size-3" aria-hidden="true" />
                      {grouped(stream.viewers)}
                    </span>
                    <ExternalLink className="size-3 text-muted-foreground" aria-hidden="true" />
                  </div>
                </div>
              );
              return (
                <li key={`${stream.broadNo}-${stream.liveId}`}>
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="block hover:no-underline"
                    >
                      {inner}
                    </a>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Active Tournament Spotlight Card */}
      {activeTournament && (
        <Card className="overflow-hidden" aria-label="Active tournament">
          <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">Current Stop</h2>
            <LiveChip label="In play" />
          </div>
          <div className="p-4">
            <div className="flex items-start gap-3">
              <UmbEventLogo
                logoUrl={activeTournament.logoUrl}
                title={activeTournament.titleEn}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/umb/tournaments/${activeTournament.gameNo}`}
                  prefetch={false}
                  className="text-sm font-semibold leading-snug text-foreground hover:text-[var(--pba)] hover:underline"
                >
                  {activeTournament.titleEn}
                </Link>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                  {(activeTournament.cityEn || activeTournament.countryCode) && (
                    <span className="inline-flex items-center gap-1">
                      <UmbCountryFlag code={activeTournament.countryCode} />
                      <MapPin className="size-3" aria-hidden="true" />
                      <span>{activeTournament.cityEn || activeTournament.countryCode}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Calendar className="size-3" aria-hidden="true" />
                    {formatUmbDateRange(activeTournament.startDate, activeTournament.endDate)}
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
              <Link
                href={`/umb/schedule?gameNo=${activeTournament.gameNo}&country=VN`}
                prefetch={false}
                className="text-xs font-medium text-[var(--pba)] hover:underline"
              >
                VN Schedule →
              </Link>
              <Link
                href={`/umb/tournaments/${activeTournament.gameNo}`}
                prefetch={false}
                className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:text-[var(--pba)] hover:underline"
              >
                Open draw
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Card>
      )}

      {/* Compact UMB Rules Note */}
      <Card className="p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          UMB Format Reference
        </h2>
        <dl className="mt-2.5 space-y-2 text-xs">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">Match distance</dt>
            <dd className="font-mono font-medium text-foreground">30 / 40 / 50 pts</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">Scoring</dt>
            <dd className="font-mono font-medium text-foreground">1 pt per carom</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">Shot clock</dt>
            <dd className="font-mono font-medium text-foreground">40s · 2 timeouts</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">Equalizing inning</dt>
            <dd className="font-mono font-medium text-foreground">Group &amp; KO</dd>
          </div>
        </dl>
      </Card>
    </aside>
  );
}
