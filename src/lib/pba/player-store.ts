import { database } from "../neon.ts";
import { useNeonFeed } from "../feed-cache.ts";

const tables = {
  profile: "public.pbavn_player_profiles",
  history: "public.pbavn_player_histories",
};
const FRESH = 900;
const MAX_AGE = 86_400;
type Defer = (work: () => Promise<void>) => void;

export function playerStore<T>(kind: keyof typeof tables) {
  const memory = new Map<string, { value: T; until: number }>();
  const reads = new Map<string, Promise<T>>();
  const refreshing = new Set<string>();
  let retryAt = 0;

  function remember(key: string, value: T, fetched: number) {
    if (memory.size >= 96) memory.delete(memory.keys().next().value!);
    memory.set(key, { value, until: Math.min(Date.now() + 60_000, fetched + FRESH * 1000) });
    return value;
  }

  return async function read(
    code: string,
    season: string,
    load: (fresh: boolean) => Promise<T>,
    complete: (value: T) => boolean,
    defer: Defer,
  ): Promise<T> {
    if (!useNeonFeed(FRESH) || Date.now() < retryAt) return load(false);
    const key = code + ":" + season;
    const hot = memory.get(key);
    if (hot && hot.until > Date.now()) return hot.value;
    const pending = reads.get(key);
    if (pending) return pending;

    async function renew() {
      const started = Date.now();
      const value = await load(true);
      if (!complete(value)) return value;
      try {
        const sql = database(2500);
        const written = await sql`
          INSERT INTO ${sql.unsafe(tables[kind])} AS snapshot (code, season_key, data, fetched_at)
          VALUES (${code}, ${season}, ${JSON.stringify(value)}::jsonb, ${new Date(started).toISOString()})
          ON CONFLICT (code, season_key) DO UPDATE
          SET data = excluded.data, fetched_at = excluded.fetched_at
          WHERE snapshot.fetched_at < excluded.fetched_at
          RETURNING code
        `;
        if (written.length) remember(key, value, started);
      } catch {
        retryAt = Date.now() + 30_000;
        console.warn(`Neon player ${kind} write unavailable`);
      }
      return value;
    }

    async function readSnapshot() {
      let row;
      try {
        const sql = database(1500);
        [row] = await sql`
          SELECT data, fetched_at FROM ${sql.unsafe(tables[kind])}
          WHERE code = ${code} AND season_key = ${season}
            AND fetched_at > now() - ${MAX_AGE} * interval '1 second'
        `;
      } catch {
        retryAt = Date.now() + 30_000;
        console.warn(`Neon player ${kind} read unavailable`);
        return load(false);
      }

      if (!row || !complete(row.data)) return renew();
      const fetched = new Date(row.fetched_at).getTime();
      if (Date.now() < fetched + FRESH * 1000) return remember(key, row.data, fetched);

      if (!refreshing.has(key)) {
        refreshing.add(key);
        defer(async () => {
          try {
            await renew();
          } catch {
            console.warn(`Player ${kind} refresh failed`);
          } finally {
            refreshing.delete(key);
          }
        });
      }
      return row.data as T;
    }

    const task = readSnapshot().finally(() => reads.delete(key));
    reads.set(key, task);
    return task;
  };
}
