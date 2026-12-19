import { after } from "next/server";
import { useNeonFeed } from "../feed-cache";
import { database } from "../neon";
import { kstDay } from "../format";
import { getRanking, getTeamStandings, getTournaments } from "./api";
import { previousActiveDay } from "./calendar";
import { getDayBoard } from "./matches-on-day";
import { getActiveTeamSeason, getCurrentSeason, getPlayerMatchHistory } from "./service";
import { completeHistory } from "./player-store";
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
    LEFT JOIN public.pbavn_player_histories h ON h.code = c.code
      AND h.season_key = concat(p.data->>'seasonCode', ':', p.data->>'pbaType')
    WHERE c.code ~ '^M[0-9]{1,12}$' AND (p.fetched_at IS NULL OR h.fetched_at IS NULL
      OR least(p.fetched_at, h.fetched_at) < now() - interval '1 hour')
    GROUP BY c.code, p.fetched_at
    ORDER BY p.fetched_at NULLS FIRST, min(c.priority), c.code
    LIMIT 6
  `;
  async function warm(code: string) {
    const profile = await getPlayerProfile(code, undefined, true);
    if (!profile || profile.seasonUnavailable || profile.failures.length) throw new Error("Incomplete profile");
    const history = await getPlayerMatchHistory({
      memCode: code,
      seasonCode: profile.seasonCode,
      pbaType: profile.pbaType,
      nameEn: profile.raw.PlayerNameEN,
      nameEnShort: profile.raw.PlayerNameENShort,
    }, true);
    if (!completeHistory(history, code)) throw new Error("Incomplete history");
  }
  let failed = 0;
  for (let i = 0; i < candidates.length; i += 2) {
    const batch = await Promise.allSettled(candidates.slice(i, i + 2).map(row => warm(row.code)));
    failed += batch.filter(result => result.status === "rejected").length;
  }
  return { warmed: candidates.length - failed, failed };
}

export async function syncSports() {
  if (!useNeonFeed(900)) throw new Error("Sports database unavailable");
  if (!await claimSportsRefresh()) return { status: "skipped" };
  const day = previousActiveDay(kstDay());
  const results = await Promise.allSettled([syncTour(), syncStandings(), day && getDayBoard(day)]);
  const profiles = await syncProfiles(day);
  const failed = results.some(result => result.status === "rejected") || profiles.failed > 0;
  return { status: failed ? "retry" : "completed", ...profiles };
}

let nextCheck = 0;

export function refreshSportsAfterResponse() {
  if (!useNeonFeed(900) || Date.now() < nextCheck) return;
  after(async () => {
    if (Date.now() < nextCheck) return;
    nextCheck = Date.now() + 60_000;
    try {
      if ((await syncSports()).status === "retry") console.warn("Incomplete sports refresh");
    } catch {
      console.warn("Unable to start sports refresh.");
    }
  });
}
