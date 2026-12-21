import type { Metadata } from "next";
import type { UmbScheduleData, UmbTournament } from "@/lib/umb/types";
import Link from "next/link";
import { Suspense } from "react";
import { Radio } from "lucide-react";
import { getUmbScheduleData } from "@/lib/umb/service";
import { matchPbaPlayerCode } from "@/lib/umb/player-bridge";
import { PageHeader } from "@/components/domain/filter-bar";
import { ShareButton } from "@/components/ui/share-button";
import { EmptyState, TextLink } from "@/components/ui/primitives";
import { UmbDegradedBanner, UmbSubnav } from "@/components/domain/umb/umb-subnav";
import { UmbScheduleView } from "@/components/domain/umb/umb-schedule-view";
import {
  formatUmbDateRange,
  isPlayerTbd,
  isTournamentLive,
  stripUmbMatchForUi,
  umbPlayerLookupKey,
} from "@/components/domain/umb/umb-format";

export const revalidate = 30;

export const metadata: Metadata = {
  title: "UMB Player Schedule",
  description:
    "Filter UMB 3-Cushion World Cup and World Championship schedules by country (Vietnam, Korea, Spain, Turkey, Belgium…) and by player, with automatic local, KST, and venue timezone conversion.",
  alternates: { canonical: "/umb/schedule" },
  openGraph: {
    title: "UMB Player Schedule — PBA Hub",
    description:
      "Filter UMB 3-Cushion World Cup and World Championship schedules by country (Vietnam, Korea, Spain, Turkey, Belgium…) and by player, with automatic local, KST, and venue timezone conversion.",
    type: "website",
  },
};

function ScheduleHeader({ selectedTournament, count }: {
  selectedTournament: UmbTournament | null;
  count: number;
}) {
  const title = selectedTournament
    ? `${selectedTournament.titleEn} — Schedule`
    : "UMB Player Schedule";

  const descriptionParts = [
    selectedTournament
      ? formatUmbDateRange(selectedTournament.startDate, selectedTournament.endDate)
      : null,
    count > 0 ? `${count} matches` : null,
    "Local / KST / Venue timezone",
  ].filter(Boolean);

  return (
    <PageHeader
      eyebrow="UMB Schedule"
      title={title}
      description={descriptionParts.join(" · ")}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <UmbSubnav active="schedule" />
        <div className="flex flex-wrap items-center gap-2">
          {selectedTournament && isTournamentLive(selectedTournament) && (
            <Link
              href="/umb/live"
              prefetch={false}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-red-700 hover:text-white hover:no-underline sm:min-h-[32px]"
            >
              <Radio className="size-3.5" aria-hidden="true" />
              Live Arena
            </Link>
          )}
          <ShareButton title={`${title} — PBA Hub`} />
        </div>
      </div>
    </PageHeader>
  );
}

function scheduleDraw({ selectedTournament, matches }: UmbScheduleData) {
  // Resolve PBA crossover profile links server-side for every unique player.
  const pbaCodeByPlayerKey: Record<string, string> = {};
  for (const m of matches) {
    for (const p of m.players) {
      if (isPlayerTbd(p)) continue;
      const key = umbPlayerLookupKey(p);
      if (key in pbaCodeByPlayerKey) continue;
      const code = matchPbaPlayerCode({ nameKo: p.nameKo, nameEn: p.nameEn });
      if (code) pbaCodeByPlayerKey[key] = code;
    }
  }
  return {
    selectedTournament,
    matches: matches.map(stripUmbMatchForUi),
    pbaCodeByPlayerKey,
    header: <ScheduleHeader selectedTournament={selectedTournament} count={matches.length} />,
  };
}

async function loadDraw(gameNo: number) {
  "use server";
  if (!Number.isInteger(gameNo) || gameNo <= 0 || gameNo > 999999) return null;
  const data = await getUmbScheduleData(gameNo, { includeLiveTables: false });
  // The service falls back to the default tournament for unknown game numbers.
  if (!data.reachable || data.selectedTournament?.gameNo !== gameNo) return null;
  return scheduleDraw(data);
}

export default async function UmbSchedulePage() {
  const data = await getUmbScheduleData(undefined, { includeLiveTables: false });
  const fallbackHeader = <ScheduleHeader selectedTournament={null} count={0} />;
  if (!data.reachable && !data.matches.length) {
    return (
      <>
        {fallbackHeader}
        <div className="wrap space-y-5 py-6 pb-12">
          <UmbDegradedBanner message="SOOP Billiards schedule API is currently unreachable or running in offline mode." />
          <EmptyState
            title="UMB schedule unavailable"
            description="Could not load UMB tournament schedules while upstream feeds are offline."
            action={<TextLink href="/umb">Back to UMB Hub</TextLink>}
          />
        </div>
      </>
    );
  }

  return (
    <Suspense fallback={<>{fallbackHeader}<div className="h-[520px] rounded-xl border border-border bg-card" /></>}>
      <UmbScheduleView
        defaultDraw={scheduleDraw(data)}
        tournaments={data.tournaments.slice(0, 20)}
        fallbackHeader={fallbackHeader}
        loadDrawAction={loadDraw}
        reachable={data.reachable}
      />
    </Suspense>
  );
}
