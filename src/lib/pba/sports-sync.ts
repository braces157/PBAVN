import { after } from "next/server";
import { pruneFeeds, useNeonFeed } from "../feed-cache";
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

// Prioritize missing snapshots, then rotate through recent players and both leaderboards.
async function syncProfiles(day: string | null) {
  const { SeasonCode: season } = await getCurrentSeason();
  const candidates = await database(2000)`
    WITH candidates AS (
      SELECT data->>'homeMemCode' AS code, 0 AS priority FROM public.pbavn_matches WHERE day = ${day}
      UNION ALL
      SELECT data->>'awayMemCode', 0 FROM public.pbavn_matches WHERE day = ${day}
      UNION ALL
      SELECT player_code, position FROM public.pbavn_rankings
        WHERE season = ${season} AND metric IN ('prize', 'point') AND position <= 100
    )
    SELECT c.code FROM candidates c
    LEFT JOIN public.pbavn_player_profiles p ON p.code = c.code AND p.season_key = 'latest'
    WHERE c.code ~ '^M[0-9]{1,12}$' AND (p.fetched_at IS NULL OR p.fetched_at < now() - interval '1 hour')
    GROUP BY c.code, p.fetched_at
    ORDER BY p.fetched_at NULLS FIRST, min(c.priority), c.code
    LIMIT 6
  `;
  async function warm(code: string) {
    const profile = await getPlayerProfile(code, undefined, true);
    if (!profile || profile.seasonUnavailable || profile.failures.length) return;
    await getPlayerMatchHistory({
      memCode: code,
      seasonCode: profile.seasonCode,
      pbaType: profile.pbaType,
      nameEn: profile.raw.PlayerNameEN,
      nameEnShort: profile.raw.PlayerNameENShort,
    }, true);
  }
  let failed = false;
  for (let i = 0; i < candidates.length; i += 2) {
    const batch = await Promise.allSettled(candidates.slice(i, i + 2).map(row => warm(row.code)));
    if (batch.some(result => result.status === "rejected")) failed = true;
  }
  if (failed) throw new Error("Player sync incomplete");
}

export async function syncSports() {
  if (!useNeonFeed(900)) throw new Error("Sports database unavailable");
  if (!await claimSportsRefresh()) return false;
  const day = previousActiveDay(kstDay());
  const results = await Promise.allSettled([syncTour(), syncStandings(), day && getDayBoard(day), pruneFeeds()]);
  await syncProfiles(day);
  if (results.some(result => result.status === "rejected")) throw new Error("Sports refresh incomplete");
  return true;
}

let nextCheck = 0;

export function refreshSportsAfterResponse() {
  if (!useNeonFeed(900) || Date.now() < nextCheck) return;
  after(async () => {
    if (Date.now() < nextCheck) return;
    nextCheck = Date.now() + 60_000;
    try {
      await syncSports();
    } catch {
      console.warn("Unable to start sports refresh.");
    }
  });
}
