import { after } from "next/server";
import { useNeonFeed } from "../feed-cache";
import { database } from "../neon";
import { kstDay } from "../format";
import { getRanking, getTeamStandings, getTournaments } from "./api";
import { previousActiveDay } from "./calendar";
import { getDayBoard } from "./matches-on-day";
import { getActiveTeamSeason, getCurrentSeason, getPlayerMatchHistory } from "./service";
import { getPlayerProfile } from "./profile";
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

// Warm only a small batch per lease. Prioritize the latest finalists, then rotate
// through the leaders instead of downloading a whole season for every player.
async function syncProfiles(day: string | null) {
  const { SeasonCode: season } = await getCurrentSeason();
  const candidates = await database(2000)`
    WITH candidates AS (
      SELECT data->>'homeMemCode' AS code, 0 AS priority FROM public.pbavn_matches WHERE day = ${day}
      UNION ALL
      SELECT data->>'awayMemCode', 0 FROM public.pbavn_matches WHERE day = ${day}
      UNION ALL
      SELECT player_code, position FROM public.pbavn_rankings
        WHERE season = ${season} AND metric = 'prize' AND position <= 20
    )
    SELECT c.code FROM candidates c
    LEFT JOIN public.pbavn_player_profiles p ON p.code = c.code AND p.season_key = 'latest'
    WHERE c.code IS NOT NULL AND (p.fetched_at IS NULL OR p.fetched_at < now() - interval '1 hour')
    GROUP BY c.code, p.fetched_at
    ORDER BY p.fetched_at NULLS FIRST, min(c.priority), c.code
    LIMIT 2
  `;
  for (const { code } of candidates) {
    const profile = await getPlayerProfile(code);
    if (!profile || profile.seasonUnavailable || !profile.tourStats.length) continue;
    await getPlayerMatchHistory({
      memCode: code,
      seasonCode: profile.seasonCode,
      pbaType: profile.pbaType,
      nameEn: profile.raw.PlayerNameEN,
      nameEnShort: profile.raw.PlayerNameENShort,
    });
  }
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
      await syncProfiles(day);
    } catch {
      console.warn("Unable to start sports refresh.");
    }
  });
}
