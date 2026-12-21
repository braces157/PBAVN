import { defer, keepAlive } from "../background";
import { unstable_cache } from "next/cache";
import { loadFeed, useNeonFeed, type Feed } from "../feed-cache";
import { isUmbOffline, readUmbResponse, type UmbFetchOptions } from "./transport";

const textCache = new Map<string, Response & { staleUntil: number }>();
const inFlight = new Map<string, Promise<Response>>();
const CACHE_LIMIT = 400;
const SHORT_TTL_STALE_GRACE_MS = 120_000;

export function buildUmbCacheKey(params: {
  url: string;
  method?: "GET" | "POST";
  body?: string;
  headers?: Record<string, string>;
  allowEmpty?: boolean;
  expectJson?: boolean;
}): string {
  const method = params.method ?? "GET";
  const headers = params.headers ?? {};
  const hdrSig = Object.keys(headers)
    .sort()
    .map((k) => `${k.toLowerCase()}:${headers[k]}`)
    .join("|");
  const modeSig = `${params.allowEmpty ? "e1" : "e0"}-${params.expectJson ? "j1" : "j0"}`;
  return `${modeSig}\0${method}\0${params.url}\0${params.body ?? ""}\0${hdrSig}`;
}

export function computeUmbStaleGraceMs(
  ttlSeconds: number,
  overrideGraceSeconds?: number,
): number {
  if (ttlSeconds <= 0) return 0;
  if (overrideGraceSeconds !== undefined) {
    return Math.max(overrideGraceSeconds, 0) * 1000;
  }
  if (ttlSeconds <= 15) {
    // Enable non-blocking stale-while-revalidate even for short live TTLs.
    return SHORT_TTL_STALE_GRACE_MS;
  }
  return Math.min(Math.max(ttlSeconds * 4, 1800), 43_200) * 1000;
}

function evictLru(now: number): void {
  for (const [k, v] of textCache) {
    if (v.staleUntil <= now) textCache.delete(k);
  }
  while (textCache.size >= CACHE_LIMIT) {
    const oldest = textCache.keys().next().value;
    if (oldest === undefined) break;
    textCache.delete(oldest);
  }
}

// Next can return a stale result while revalidating. Timestamp the load, never the read.
export function timedLoader<T>(loader: () => Promise<T>): () => Promise<Feed<T>> {
  return async () => ({ value: await loader(), fetchedAt: Date.now() });
}

/**
 * Stores compact parsed feeds in Neon when configured. Next.js falls back
 * to direct execution when invoked outside a Next.js incrementalCache context
 * (e.g. standalone scripts or CLI tests).
 */
export async function runWithPersistentCache<T>(
  keyParts: string[],
  revalidate: number,
  loader: () => Promise<T>,
): Promise<Feed<T>> {
  if (useNeonFeed(revalidate)) {
    return loadFeed("umb", JSON.stringify(keyParts), revalidate, loader, defer);
  }
  const timedLoad = timedLoader(loader);
  const cached = unstable_cache(timedLoad, ["umb-timed-v1", ...keyParts], { revalidate });
  try {
    return await cached();
  } catch (err) {
    if (err instanceof Error && err.message.includes("incrementalCache")) return timedLoad();
    throw err;
  }
}

type Options = UmbFetchOptions & { expectJson: boolean };
type Response = Feed<string> & { parsed?: unknown };

function deadline(fetchedAt: number, ttl: number, grace?: number): number {
  return fetchedAt + ttl * 1000 + computeUmbStaleGraceMs(ttl, grace);
}

async function loadResponse(url: string, key: string, options: Options, ttl: number): Promise<Response> {
  let loadedText: string | undefined;
  let parsed: unknown;
  const parse = (text: string) => options.expectJson && text.trim() ? JSON.parse(text) : undefined;
  const load = async () => {
    const text = await readUmbResponse(url, options);
    loadedText = text;
    parsed = parse(text); // Validate before persistence.
    return text;
  };
  const direct = timedLoader(load);
  const feed = ttl > 15 && options.persistent !== false
    ? await runWithPersistentCache(["umb-upstream", key], ttl, load)
    : await direct();
  return { ...feed, parsed: loadedText === feed.value ? parsed : parse(feed.value) };
}

// Explicit refreshes can race both cold loads and background revalidation.
// Only the newest flight for a key owns its RAM write, even after eviction.
const writers = new Map<string, symbol>();

function request(
  url: string,
  key: string,
  options: Options,
  ttl: number,
  direct: boolean,
): Promise<Response> {
  const flightKey = ttl <= 0 ? "fresh\0" + key : direct ? "refresh\0" + key : key;
  const pending = inFlight.get(flightKey);
  if (pending) return pending;

  const token = Symbol();
  const writeTtl = ttl > 0 ? ttl : textCache.has(key) || writers.has(key) ? 10 : 0;
  writers.set(key, token);
  const flight = loadResponse(url, key, options, direct ? 0 : ttl)
    .then(entry => {
      const staleUntil = deadline(entry.fetchedAt, writeTtl, options.staleGraceSeconds);
      const now = Date.now();
      if (writers.get(key) === token && staleUntil > now) {
        textCache.delete(key);
        evictLru(now);
        textCache.set(key, { ...entry, staleUntil });
      }
      return entry;
    })
    .finally(() => {
      if (writers.get(key) === token) writers.delete(key);
      inFlight.delete(flightKey);
    });
  inFlight.set(flightKey, flight);
  return flight;
}

export async function fetchCachedEntry(url: string, options: Options): Promise<Response | null> {
  if (isUmbOffline()) return null;
  const ttl = options.revalidate ?? 60;
  const key = buildUmbCacheKey({ url, ...options });
  const usable = (entry: Response) =>
    Date.now() < deadline(entry.fetchedAt, ttl, options.staleGraceSeconds);

  try {
    if (ttl <= 0) return await request(url, key, options, ttl, true);
    const hit = textCache.get(key);
    if (hit && Date.now() < hit.staleUntil && usable(hit)) {
      textCache.delete(key);
      textCache.set(key, hit);
      if (Date.now() >= hit.fetchedAt + ttl * 1000) {
        keepAlive(request(url, key, options, ttl, true));
      }
      return hit;
    }

    // A persistent hit or a shared in-flight request may belong to a longer-lived reader.
    const entry = await request(url, key, options, ttl, false);
    if (usable(entry)) return entry;
    return await request(url, key, options, ttl, true);
  } catch {
    return null;
  }
}
