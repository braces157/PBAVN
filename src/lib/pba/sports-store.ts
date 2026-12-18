import { database } from "../neon.ts";
import { useNeonFeed } from "../feed-cache.ts";
import type { RawRankingRow, RawTeamStat, RawTournament } from "./types";
import type { DayMatch } from "./matches-on-day";

type Sports = {
  tournaments: { scope: { season: string }; row: RawTournament };
  rankings: { scope: { season: string; league: string; metric: "point" | "prize" }; row: RawRankingRow };
  teams: { scope: { season: string; league: string; round: string }; row: RawTeamStat };
  matches: { scope: { day: string; event: string }; row: Omit<DayMatch, "event"> };
};

const tables = {
  tournaments: "public.pbavn_tournaments",
  rankings: "public.pbavn_rankings",
  teams: "public.pbavn_team_stats",
  matches: "public.pbavn_matches",
} as const;

type Kind = keyof Sports;
type Row<K extends Kind> = Sports[K]["row"];
const memory = new Map<string, { until: number; rows: Row<Kind>[] }>();
const pending = new Map<string, Promise<Row<Kind>[]>>();
let retryAt = 0;

function valid(kind: Kind, row: Row<Kind>) {
  switch (kind) {
    case "matches": return "key" in row && row.key && row.state === "final" && row.home && row.away;
    case "rankings": return "MemCode" in row && row.MemCode;
    case "teams": return "팀코드" in row && row.팀코드 != null;
    case "tournaments": return "SEQ" in row && row.SEQ;
  }
}

function pause(kind: Kind) {
  if (Date.now() >= retryAt) console.warn(`Neon ${kind} unavailable. Falling back to the feed.`);
  retryAt = Date.now() + 30_000;
}

export async function sportsRows<K extends Kind>(
  kind: K,
  scope: Sports[K]["scope"],
  seconds: number,
  load: (fresh: boolean) => Promise<Row<K>[]>,
): Promise<Row<K>[]> {
  if (!useNeonFeed(seconds) || Date.now() < retryAt) return load(false);
  const group = JSON.stringify(scope, Object.keys(scope).sort());
  const key = kind + ":" + group;
  const hot = memory.get(key);
  if (hot && hot.until > Date.now()) return hot.rows as Row<K>[];
  const existing = pending.get(key);
  if (existing) return existing as Promise<Row<K>[]>;

  function remember(rows: Row<K>[], fetched: number) {
    if (memory.size >= 64) memory.delete(memory.keys().next().value!);
    memory.set(key, { rows, until: Math.min(fetched + seconds * 1000, Date.now() + 120_000) });
    return rows;
  }

  const task = (async () => {
    try {
      const sql = database(1800);
      const records = await sql`
        SELECT data, fetched_at FROM ${sql.unsafe(tables[kind])}
        WHERE scope = ${group}::jsonb AND fetched_at > now() - ${seconds} * interval '1 second'
        ORDER BY position
      `;
      if (records.length) {
        return remember(records.map(r => r.data), new Date(records[0].fetched_at).getTime());
      }
    } catch {
      pause(kind);
      return load(false);
    }

    const started = Date.now();
    let rows: Row<K>[];
    try {
      rows = await load(true);
    } catch (error) {
      if (kind === "matches") throw error;
      return load(false);
    }
    // A regular feed read may serve stale data during an outage. Never date it as fresh.
    if (!rows.length || !rows.every(row => valid(kind, row))) {
      return kind === "matches" ? rows : load(false);
    }
    if (Date.now() < retryAt || !useNeonFeed(seconds)) return rows;
    try {
      const sql = database(3500);
      const table = sql.unsafe(tables[kind]);
      const timestamp = new Date(started).toISOString();
      // Serialize only writers of the same slice. An earlier fetch finishing late
      // cannot replace newer rows. A failed insert rolls back the whole replacement.
      const [, , inserted] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`,
        sql`DELETE FROM ${table} WHERE scope = ${group}::jsonb AND fetched_at <= ${timestamp}`,
        sql`INSERT INTO ${table} (scope, position, data, fetched_at)
            SELECT ${group}::jsonb, pos, item, ${timestamp}::timestamptz
            FROM jsonb_array_elements(${JSON.stringify(rows)}::jsonb) WITH ORDINALITY AS entries(item, pos)
            WHERE NOT EXISTS (SELECT 1 FROM ${table} WHERE scope = ${group}::jsonb)
            RETURNING position`,
      ]);
      if (!inserted.length) return rows;
    } catch {
      pause(kind);
    }
    return remember(rows, started);
  })().finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

export async function claimSportsRefresh() {
  const [claim] = await database(2000)`
    INSERT INTO public.pbavn_sports_sync (id, next_check) VALUES (1, now() + interval '5 minutes')
    ON CONFLICT (id) DO UPDATE SET next_check = excluded.next_check
    WHERE pbavn_sports_sync.next_check <= now() RETURNING id
  `;
  return !!claim;
}
