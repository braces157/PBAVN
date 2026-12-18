import { after } from "next/server";
import { useNeonFeed } from "../feed-cache";
import { kstDay } from "../format";
import { getRanking, getTeamStandings, getTournaments } from "./api";
import { previousActiveDay } from "./calendar";
import { getDayBoard } from "./matches-on-day";
import { getActiveTeamSeason, getCurrentSeason } from "./service";
import { claimSportsRefresh } from "./sports-store";

async function syncStandings() {
  const active = await getActiveTeamSeason();
  if (!active) return;
  const seasonCode = active.season.시즌코드;
  const leagueCode = String(active.season.리그코드);
  const rounds = new Set(["0", String(active.liveRound?.라운드코드 ?? "0")]);
  await Promise.all([...rounds].map(roundCode => getTeamStandings({ seasonCode, leagueCode, roundCode })));
}

async function syncTour() {
  const { SeasonCode: season } = await getCurrentSeason();
  await Promise.all([
    getTournaments({ season }),
    ...["PBA1", "LPBA1", "PBA2"].flatMap(leagueCode =>
      (["prize", "point"] as const).map(kind => getRanking({ leagueCode, season, kind })),
    ),
  ]);
}

let nextCheck = 0;

export function refreshSportsAfterResponse() {
  if (!useNeonFeed(900) || Date.now() < nextCheck) return;
  after(async () => {
    if (Date.now() < nextCheck) return;
    nextCheck = Date.now() + 60_000;
    try {
      if (!await claimSportsRefresh()) return;
      const day = previousActiveDay(kstDay());
      const results = await Promise.allSettled([syncTour(), syncStandings(), day && getDayBoard(day)]);
      if (results.some(result => result.status === "rejected")) {
        console.warn("A sports feed failed to refresh.");
      }
    } catch {
      console.warn("Unable to start sports refresh.");
    }
  });
}
