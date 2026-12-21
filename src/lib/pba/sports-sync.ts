import { after } from "next/server";
import { useNeonFeed } from "../feed-cache";
import { database } from "../neon";
import { kstDay } from "../format";
import { getRanking, getTeamStandings, getTournaments, seasonTtl, TOURNAMENT_TTL } from "./api";
import { previousActiveDay } from "./calendar";
import { HISTORICAL_DAY_TTL } from "./day-cache";
import { getDayBoard } from "./matches-on-day";
import { getActiveTeamSeason, getCurrentSeason, getPlayerMatchHistory } from "./service";
import { completeHistory } from "./player-store";
import { getPlayerProfile } from "./profile";
import { claimSportsRefresh } from "./sports-store";

interface Publication {
  table: "pbavn_tournaments" | "pbavn_rankings" | "pbavn_team_stats" | "pbavn_matches";
  scopes: Record<string, string>[];
  seconds: number;
}

// Display reads may return feed rows when storage failed. Check all requested
// slices in one database round trip. Each slice is replaced atomically, so
// position one proves a nonempty publication without reading every player.
async function published(slices: Publication[]): Promise<boolean> {
  const sql = database(2000);
  const counts = await sql.transaction(slices.map(({ table, scopes, seconds }) => sql`
    SELECT count(*)::int AS total FROM ${sql.unsafe("public." + table)}
    WHERE scope IN (SELECT value FROM jsonb_array_elements(${JSON.stringify(scopes)}::jsonb))
      AND position = 1 AND fetched_at > now() - ${seconds} * interval '1 second'
  `));
  return slices.every(({ scopes }, i) => counts[i][0]?.total === scopes.length);
}

async function syncStandings(): Promise<Publication[] | null> {
  const active = await getActiveTeamSeason();
  if (!active || !active.rounds.length) return null;
  const season = active.season.시즌코드;
  const league = String(active.season.리그코드);
  const rounds = new Set(["0", String(active.liveRound?.라운드코드 ?? "0")]);
  const scopes = [...rounds].map(round => ({ season, league, round }));
  const rows = await Promise.all(scopes.map(({ round }) =>
    getTeamStandings({ seasonCode: season, leagueCode: league, roundCode: round })));
  if (rows.some(list => !list.length)) return null;
  return [{ table: "pbavn_team_stats", scopes, seconds: seasonTtl(season, true) }];
}

async function syncTour(): Promise<Publication[] | null> {
  const { SeasonCode: season } = await getCurrentSeason();
  const rankings = ["PBA1", "LPBA1", "PBA2"].flatMap(league =>
    (["prize", "point"] as const).map(metric => ({ season, league, metric })));
  const rows = await Promise.all([
    getTournaments({ season }),
    ...rankings.map(({ league, metric }) => getRanking({ leagueCode: league, season, kind: metric })),
  ]);
  if (rows.some(list => !list.length)) return null;
  return [
    { table: "pbavn_tournaments", scopes: [{ season }], seconds: TOURNAMENT_TTL },
    { table: "pbavn_rankings", scopes: rankings, seconds: seasonTtl(season) },
  ];
}

async function syncDay(day: string | null): Promise<Publication[] | null> {
  if (!day) return [];
  const board = await getDayBoard(day);
  if (board.partial || board.matches.some(match => match.state !== "final")) return null;
  const events = new Set(board.matches.map(match => match.event?.id));
  const scopes = [...events].flatMap(event => event ? [{ day, event }] : []);
  return scopes.length ? [{ table: "pbavn_matches", scopes, seconds: HISTORICAL_DAY_TTL }] : [];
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
  const results = await Promise.allSettled([syncTour(), syncStandings(), syncDay(day)]);
  const profiles = await syncProfiles(day);
  const slices: Publication[] = [];
  for (const result of results) {
    if (result.status === "rejected" || !result.value) return { status: "retry", ...profiles };
    slices.push(...result.value);
  }
  const complete = profiles.failed === 0 && await published(slices).catch(() => false);
  return { status: complete ? "completed" : "retry", ...profiles };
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
