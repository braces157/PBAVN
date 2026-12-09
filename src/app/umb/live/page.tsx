import type { Metadata } from "next";
import { getUmbLiveFeed } from "@/lib/umb/service";
import { matchPbaPlayerCode } from "@/lib/umb/player-bridge";
import { UmbLiveBoard } from "@/components/domain/umb/umb-live-board";
import {
  isPlayerTbd,
  stripUmbMatchForUi,
  umbPlayerLookupKey,
} from "@/components/domain/umb/umb-format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "UMB Live Arena",
  description:
    "Live Cuesco 3-cushion scoreboard tables with current run, innings, averages, timeouts, timezone-converted UMB schedule with country filters, and official SOOP live streams.",
  alternates: { canonical: "/umb/live" },
  openGraph: {
    title: "UMB Live Arena — PBA Hub",
    description:
      "Live Cuesco 3-cushion scoreboard tables with current run, innings, averages, timeouts, timezone-converted UMB schedule with country filters, and official SOOP live streams.",
    type: "website",
  },
};

export default async function UmbLivePage() {
  const feed = await getUmbLiveFeed();

  const pbaCodeByPlayerKey: Record<string, string> = {};
  const hasSchedule = (feed.scheduleMatches?.length ?? 0) > 0;
  const sourceMatches = hasSchedule ? feed.scheduleMatches : feed.todayMatches;
  for (const match of sourceMatches) {
    for (const player of match.players) {
      if (isPlayerTbd(player)) continue;
      const key = umbPlayerLookupKey(player);
      if (key in pbaCodeByPlayerKey) continue;
      const code = matchPbaPlayerCode({ nameKo: player.nameKo, nameEn: player.nameEn });
      if (code) pbaCodeByPlayerKey[key] = code;
    }
  }

  // Strip unused fields and avoid serializing todayMatches twice when scheduleMatches is populated.
  const slimFeed = {
    ...feed,
    scheduleMatches: hasSchedule ? feed.scheduleMatches.map(stripUmbMatchForUi) : [],
    todayMatches: hasSchedule ? [] : feed.todayMatches.map(stripUmbMatchForUi),
  };

  return <UmbLiveBoard initial={slimFeed} pbaCodeByPlayerKey={pbaCodeByPlayerKey} />;
}
