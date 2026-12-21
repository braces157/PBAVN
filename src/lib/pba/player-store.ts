import { database } from "../neon.ts";
import { useNeonFeed } from "../feed-cache.ts";
import type { PlayerMatchHistory } from "./service";

const tables = {
  profile: "public.pbavn_player_profiles",
  history: "public.pbavn_player_histories",
};
const FRESH = 900;
type Defer = (work: () => Promise<void>) => void;

export function completeHistory(history: PlayerMatchHistory, code: string) {
  return !history.partial && history.toursFailed === 0 && !!history.searchTerm &&
    Array.isArray(history.matches) &&
    history.matches.every(match => match.sides.some(side => side.memCode === code));
}

export function playerStore<T>(kind: keyof typeof tables) {
  const memory = new Map<string, { value: T; fetched: number; until: number }>();
  const reads = new Map<string, Promise<T>>();
  const refreshing = new Set<string>();
  const renewals = new Map<string, Promise<T>>();
  let retryAt = 0;

  function remember(key: string, value: T, fetched: number) {
    const current = memory.get(key);
    if (current && current.fetched >= fetched) return current.value;
    if (!current && memory.size >= 96) memory.delete(memory.keys().next().value!);
    memory.set(key, { value, fetched, until: Math.min(Date.now() + 60_000, fetched + FRESH * 1000) });
    return value;
  }

  return async function read(
    code: string,
    season: string,
    load: (fresh: boolean) => Promise<T>,
    complete: (value: T) => boolean,
    defer: Defer,
    force = false,
  ): Promise<T> {
    if (!useNeonFeed(FRESH)) {
      if (force) throw new Error("Player storage unavailable");
      return load(false);
    }
    const key = code + ":" + season;
    if (force) return renew();
    const hot = memory.get(key);
    if (hot && hot.until > Date.now()) return hot.value;
    if (Date.now() < retryAt) return readFallback(false);
    const pending = reads.get(key);
    if (pending) return pending;

    function renew() {
      const running = renewals.get(key);
      if (running) return running;
      const task = publish().finally(() => renewals.delete(key));
      renewals.set(key, task);
      return task;
    }

    async function publish() {
      const started = Date.now();
      const value = await load(true);
      if (!complete(value)) throw new Error("Incomplete player snapshot");
      let written;
      try {
        const sql = database(2500);
        written = await sql`
          INSERT INTO ${sql.unsafe(tables[kind])} AS snapshot (code, season_key, data, fetched_at)
          VALUES (${code}, ${season}, ${JSON.stringify(value)}::jsonb, ${new Date(started).toISOString()})
          ON CONFLICT (code, season_key) DO UPDATE
          SET data = excluded.data, fetched_at = excluded.fetched_at
          WHERE snapshot.fetched_at < excluded.fetched_at
          RETURNING code
        `;
      } catch (error) {
        retryAt = Date.now() + 30_000;
        console.warn(`Neon player ${kind} write unavailable`);
        throw error;
      }
      if (!written.length) throw new Error("Player publication superseded");
      remember(key, value, started);
      return value;
    }

    async function readFallback(refresh: boolean) {
      const initial = await load(false);
      // Each publication replaces the entry, even when both reads started in the same millisecond.
      const published = memory.get(key);
      if (published && published !== hot) return published.value;
      if (refresh && complete(initial)) scheduleRefresh();
      return initial;
    }

    async function readSnapshot() {
      let row;
      try {
        const sql = database(1500);
        [row] = await sql`
          SELECT data, fetched_at FROM ${sql.unsafe(tables[kind])}
          WHERE code = ${code} AND season_key = ${season}
        `;
      } catch {
        retryAt = Date.now() + 30_000;
        console.warn(`Neon player ${kind} read unavailable`);
        return readFallback(false);
      }

      const latest = memory.get(key);
      if (latest && latest.until > Date.now() && (!row || latest.fetched >= new Date(row.fetched_at).getTime())) return latest.value;
      if (!row || !complete(row.data)) {
        // Transport caches may contain older data. Show it now, but only timestamp a fresh read.
        return readFallback(true);
      }
      const fetched = new Date(row.fetched_at).getTime();
      if (Date.now() < fetched + FRESH * 1000) return remember(key, row.data, fetched);

      scheduleRefresh();
      return row.data as T;
    }

    function scheduleRefresh() {
      if (!refreshing.has(key) && !renewals.has(key)) {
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
    }

    const task = readSnapshot().finally(() => reads.delete(key));
    reads.set(key, task);
    return task;
  };
}
