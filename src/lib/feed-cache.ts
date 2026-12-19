import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gzip, gunzip } from "node:zlib";
import { database } from "./neon.ts";

const compress = promisify(gzip);
const decompress = promisify(gunzip);
const MAX_PAYLOAD = 1024 * 1024;
const MAX_DECODED = 16 * 1024 * 1024;
const retryAfter = { read: 0, write: 0 };
type Defer = (work: () => Promise<void>) => void;

export function useNeonFeed(ttl: number): boolean {
  // Keep builds reproducible without access to the production database.
  return ttl >= 300 && !!process.env.NEON_LINK && process.env.PBA_OFFLINE !== "1" &&
    process.env.NEXT_PHASE !== "phase-production-build" && Date.now() >= retryAfter.read;
}

function backoff(operation: "read" | "write", error: unknown) {
  if (Date.now() >= retryAfter[operation]) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    const kind = cause instanceof Error ? cause.name : "unknown";
    console.warn(`Neon feed cache ${operation} failed (${kind}). Bypassing for 30s.`);
  }
  retryAfter[operation] = Date.now() + 30_000;
}

export interface Feed<T> {
  value: T;
  fetchedAt: number;
}

type Source = "pba" | "umb" | "translation";

export async function loadTextFeed(
  source: Source | null,
  key: string,
  ttl: number,
  format: "text" | "json" | "optional-json",
  load: () => Promise<string>,
  defer?: Defer,
) {
  const parse = (text: string) =>
    format === "json" || (format === "optional-json" && text.trim()) ? JSON.parse(text) : undefined;
  let parsed: unknown;
  const validated = async () => {
    const text = await load();
    parsed = parse(text);
    return text;
  };
  const feed = source
    ? await loadFeed(source, key, ttl, validated, defer)
    : { value: await validated(), fetchedAt: Date.now() };
  if (parsed === undefined) parsed = parse(feed.value);
  return { ...feed, parsed };
}

/** Caller owns request deduplication. Persist only successful, validated, public feed results. */
export async function loadFeed<T>(
  source: Source,
  key: string,
  ttl: number,
  load: () => Promise<T>,
  defer?: Defer,
): Promise<Feed<T>> {
  if (!useNeonFeed(ttl)) return { value: await load(), fetchedAt: Date.now() };

  // The transport keys contain NUL separators, headers and sometimes form bodies.
  const hash = createHash("sha256").update(JSON.stringify([1, source, key])).digest("hex");
  try {
    const [row] = await database(1800)`
      SELECT payload, fetched_at FROM public.pbavn_feed_cache
      WHERE cache_key = ${hash} AND expires_at > now()
    `;
    if (row) {
      const fetchedAt = new Date(row.fetched_at).getTime();
      if (fetchedAt + ttl * 1000 > Date.now()) {
        const bytes = await decompress(Buffer.from(row.payload, "base64"), { maxOutputLength: MAX_DECODED });
        return { value: JSON.parse(bytes.toString("utf8")), fetchedAt };
      }
    }
  } catch (error) {
    backoff("read", error);
    return { value: await load(), fetchedAt: Date.now() };
  }

  // A slow refresh from another instance must not overwrite a newer snapshot.
  const fetchedAt = Date.now();
  const value = await load();
  const write = async () => {
    try {
      const json = JSON.stringify(value);
      if (Buffer.byteLength(json) <= MAX_DECODED) {
        const payload = (await compress(json, { level: 3 })).toString("base64");
        if (payload.length <= MAX_PAYLOAD && useNeonFeed(ttl) && Date.now() >= retryAfter.write) {
          await database(1800)`
            INSERT INTO public.pbavn_feed_cache AS feed (cache_key, source, payload, fetched_at, expires_at)
            VALUES (${hash}, ${source}, ${payload}, ${new Date(fetchedAt).toISOString()},
                    ${new Date(fetchedAt + ttl * 1000).toISOString()})
            ON CONFLICT (cache_key) DO UPDATE SET payload = excluded.payload,
              fetched_at = excluded.fetched_at, expires_at = excluded.expires_at
            WHERE feed.fetched_at < excluded.fetched_at
          `;
        }
      }
    } catch (error) {
      backoff("write", error);
    }
  };
  if (Date.now() >= retryAfter.write) {
    if (defer) defer(write);
    else await write();
  }
  return { value, fetchedAt };
}

export async function pruneFeeds() {
  let deleted = 0;
  for (let batch = 0; batch < 6; batch++) {
    const [row] = await database(3000)`
      WITH removed AS (
        DELETE FROM public.pbavn_feed_cache WHERE cache_key IN (
          SELECT cache_key FROM public.pbavn_feed_cache WHERE expires_at <= now()
          ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED
        ) RETURNING 1
      ) SELECT count(*)::int AS total FROM removed
    `;
    deleted += row.total;
    if (row.total < 500) return { status: "completed", deleted };
  }
  const [remaining] = await database(3000)`
    SELECT EXISTS(SELECT 1 FROM public.pbavn_feed_cache WHERE expires_at <= now()) AS backlog
  `;
  return { status: remaining.backlog ? "retry" : "completed", deleted };
}
