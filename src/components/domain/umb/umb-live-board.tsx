"use client";

import { useUmbLiveFeed } from "./use-umb-live-feed";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Users } from "lucide-react";
import type { UmbLiveFeed } from "@/lib/umb/types";
import { UmbSubnav } from "./umb-subnav";
import { useUmbTzMode } from "./umb-time";
import { isLiveTableActive } from "./umb-format";
import { LiveArena } from "./umb-live-arena";
import { LiveSchedule } from "./umb-live-schedule";
import { LiveSidebar } from "./umb-live-sidebar";

export function UmbLiveBoard({
  initial,
  pbaCodeByPlayerKey,
}: {
  initial: UmbLiveFeed;
  pbaCodeByPlayerKey: Record<string, string>;
}) {
  const live = useUmbLiveFeed(initial);
  const { feed } = live;
  const [countryFilter, setCountryFilter] = useState<string>("ALL");
  const activeTournament = feed.activeTournament;
  const venueTimeZone = activeTournament?.venueTimeZone ?? null;
  const zone = useUmbTzMode(venueTimeZone);
  const activeTables = useMemo(
    () => feed.tables.filter(isLiveTableActive),
    [feed.tables],
  );
  const officialStreams = useMemo(
    () =>
      [...feed.streams].sort((a, b) => {
        if (a.official !== b.official) return a.official ? -1 : 1;
        return b.viewers - a.viewers;
      }),
    [feed.streams],
  );

  const fullScheduleHref =
    countryFilter !== "ALL"
      ? `/umb/schedule?country=${encodeURIComponent(countryFilter)}`
      : "/umb/schedule";

  return (
    <div>
      {/* Consistent UMB sub-navigation strip */}
      <div className="border-b border-border bg-card">
        <div className="wrap flex flex-wrap items-center justify-between gap-3 py-3">
          <UmbSubnav active="live" liveCount={activeTables.length} />
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={fullScheduleHref}
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--pba)] hover:underline"
            >
              <Users className="size-3.5" aria-hidden="true" />
              <span>Country Schedule</span>
            </Link>
            {activeTournament && (
              <Link
                href={`/umb/tournaments/${activeTournament.gameNo}`}
                prefetch={false}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
              >
                <span>Tournament Centre</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>

      <LiveArena live={live} zone={zone} activeTables={activeTables} officialStreams={officialStreams} />

      <div className="wrap py-6 pb-12">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_328px]">
          <LiveSchedule
            live={live}
            zone={zone}
            activeTables={activeTables}
            officialStreams={officialStreams}
            countryFilter={countryFilter}
            setCountryFilter={setCountryFilter}
            fullScheduleHref={fullScheduleHref}
            pbaCodeByPlayerKey={pbaCodeByPlayerKey}
          />
          <LiveSidebar activeTournament={activeTournament} officialStreams={officialStreams} />
        </div>
      </div>
    </div>
  );
}
