import type { Metadata } from "next";
import { HomeArenaHub } from "@/components/domain/home-arena-hub";
import { refreshSportsAfterResponse } from "@/lib/pba/sports-sync";
import { loadHome } from "./_home/home-loader";
import { homeModel } from "./_home/home-model";
import { HomeLeftRail } from "./_home/home-left-rail";
import { HomeRightRail } from "./_home/home-right-rail";

export const revalidate = 60;
export const maxDuration = 60;

export const metadata: Metadata = {
  title: { absolute: "PBA Hub — Matches, Live Arena & Standings" },
  description:
    "Live 3-cushion carom scores, PBA and LPBA tournament schedules, match cards, prize rankings and Team League standings.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "PBA Hub — Matches, Live Arena & Standings",
    description:
      "Live 3-cushion carom scores, PBA and LPBA tournament schedules, match cards, prize rankings and Team League standings.",
    type: "website",
  },
};

export default async function HomePage() {
  refreshSportsAfterResponse();
  const data = await loadHome();
  const { initialLive, days, teamFallback, leadStories, leftRail, rightRail } = homeModel(data);
  const { feed } = data;
  const leftRailSlot = <HomeLeftRail {...leftRail} />;
  const rightRailSlot = <HomeRightRail {...rightRail} />;

  return (
    <HomeArenaHub
      initialLive={initialLive}
      initialFeedReachable={feed.reachable}
      initialFetchedAt={feed.fetchedAt}
      days={days}
      teamFallback={teamFallback}
      leadStories={leadStories}
      leftRailSlot={leftRailSlot}
      rightRailSlot={rightRailSlot}
    />
  );
}
