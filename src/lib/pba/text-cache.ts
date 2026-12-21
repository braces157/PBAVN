import { unstable_cache } from "next/cache";
import { defer, keepAlive } from "../background";
import { loadTextFeed, useNeonFeed } from "../feed-cache";
import { recordFailure } from "./failures";

let nextGeneration = 0;

export interface TextCacheEntry {
  generation: number;
  storedAt: number;
  value: string;
  parsed?: unknown;
  freshUntil: number;
  staleUntil: number;
}

const inFlight = new Map<string, Promise<TextCacheEntry>>();
const refreshInFlight = new Map<string, Promise<void>>();
const textCache = new Map<string, TextCacheEntry>();
const warmCooldown = new Map<string, number>();
const TEXT_CACHE_LIMIT = 1000;

/**
 * Fire-and-forget deduplicated background cache warmer. Keeps adjacent seasons
 * and All-Time aggregates hot in RAM without delaying the current response.
 */
export function warmInBackground(
  key: string,
  task: () => Promise<unknown>,
  cooldownMs = 10 * 60 * 1000,
): void {
  if (process.env.PBA_OFFLINE === "1") return;
  const now = Date.now();
  const until = warmCooldown.get(key);
  if (until && until > now) return;
  evictLru(warmCooldown, 500, (exp) => exp <= now);
  warmCooldown.set(key, now + cooldownMs);
  keepAlive(Promise.resolve()
    .then(task)
    .catch(() => {
      warmCooldown.delete(key);
    }));
}

export function evictLru<T>(cache: Map<string, T>, limit: number, isExpired: (v: T) => boolean): void {
  for (const [k, v] of cache) {
    if (isExpired(v)) cache.delete(k);
  }
  while (cache.size >= limit) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

function staleGrace(ttl: number) {
  return ttl > 15 ? Math.min(Math.max(ttl * 6, 3600), 86_400) * 1000 : 0;
}

function readTextCache(key: string, ttl: number): { entry: TextCacheEntry; stale: boolean } | undefined {
  const hit = textCache.get(key);
  if (!hit) return undefined;
  const now = Date.now();
  const deadline = hit.storedAt + ttl * 1000;
  if (now >= deadline + staleGrace(ttl)) return;
  if (hit.staleUntil <= now) {
    textCache.delete(key);
    return undefined;
  }
  textCache.delete(key);
  textCache.set(key, hit);
  return { entry: hit, stale: Math.min(hit.freshUntil, deadline) <= now };
}

function storeTextCache(
  key: string,
  generation: number,
  value: string,
  ttlSeconds: number,
  parsed?: unknown,
  fetchedAt = Date.now(),
): TextCacheEntry {
  const current = textCache.get(key);
  if (current && (current.generation > generation || current.storedAt > fetchedAt)) return current;
  const now = Date.now();
  const freshMs = Math.max(ttlSeconds, 0) * 1000;
  // Live feeds (<=15s) never serve stale past TTL; slower feeds allow SWR grace.
  const staleGraceMs = staleGrace(ttlSeconds);
  const entry: TextCacheEntry = {
    generation,
    storedAt: fetchedAt,
    value,
    ...(parsed !== undefined ? { parsed } : {}),
    freshUntil: fetchedAt + freshMs,
    staleUntil: fetchedAt + freshMs + staleGraceMs,
  };
  textCache.delete(key);
  evictLru(textCache, TEXT_CACHE_LIMIT, (v) => v.staleUntil <= now);
  textCache.set(key, entry);
  return entry;
}

function headerFingerprint(headers: Record<string, string>): string {
  return Object.keys(headers)
    .sort()
    .map((k) => `${k.toLowerCase()}:${headers[k]}`)
    .join("|");
}

export interface TextOptions {
  method: "GET" | "POST";
  headers: Record<string, string>;
  body?: string;
  timeoutMs: number;
  allowEmpty: boolean;
  expectJson?: boolean;
  revalidate: number;
}

export async function readText(
  url: string,
  options: TextOptions,
  readUpstream: () => Promise<string>,
): Promise<TextCacheEntry | null> {
  const hdrSig = headerFingerprint(options.headers);
  const modeSig = `${options.allowEmpty ? "e1" : "e0"}-${options.expectJson ? "j1" : "j0"}`;
  const cacheKey = `${modeSig}\0${options.method}\0${url}\0${options.body ?? ""}\0${hdrSig}`;

  const flightKey = options.revalidate <= 0 ? "fresh\0" + cacheKey : cacheKey;
  const shared = useNeonFeed(options.revalidate);
  const generation = ++nextGeneration;
  const fetchUpstreamText = async () => {
    const { value: text, parsed, fetchedAt } = await loadTextFeed(
      shared ? "pba" : null, cacheKey, options.revalidate, options.expectJson ? "json" : "text",
      readUpstream, defer,
    );
    // Fresh reads bypass lookup only. Ordinary callers still enforce their own TTL.
    const ttl = options.revalidate > 0 ? options.revalidate : 300;
    storeTextCache(cacheKey, generation, text, ttl, parsed, fetchedAt);
    return { text, fetchedAt };
  };

  if (options.revalidate > 0) {
    const hot = readTextCache(cacheKey, options.revalidate);
    if (hot) {
      if (hot.stale && !refreshInFlight.has(flightKey)) {
        const bg = fetchUpstreamText()
          .then(() => undefined)
          .catch(() => undefined)
          .finally(() => {
            refreshInFlight.delete(flightKey);
          });
        refreshInFlight.set(flightKey, bg);
        keepAlive(bg);
      }
      return hot.entry;
    }
  }

  // Short live TTLs (<=15s) and explicit fresh reads (<=0) bypass `unstable_cache`
  // so stale-while-revalidate cannot return an expired live score on the next poll.
  const usePersistentCache = !shared && options.revalidate > 15;
  const request = usePersistentCache
    ? unstable_cache(
        fetchUpstreamText,
        ["pba-upstream-v3", cacheKey],
        { revalidate: options.revalidate },
      )
    : null;

  let pending = inFlight.get("fresh\0" + cacheKey) ?? inFlight.get(flightKey);
  if (!pending) {
    pending = (async () => {
      const { text, fetchedAt } = request
        ? await request()
        : await fetchUpstreamText();
      const existing = textCache.get(cacheKey);
      if (existing && (existing.generation > generation || existing.storedAt >= fetchedAt)) return existing;
      const parsed = options.expectJson ? JSON.parse(text) : undefined;
      // Warm RAM cache on persistent-cache hits with a short fresh TTL so repeated
      // requests avoid disk deserialization and redundant JSON.parse().
      const ramTtl = options.revalidate > 0 ? Math.min(options.revalidate, 300) : 0;
      return storeTextCache(cacheKey, generation, text, ramTtl, parsed, fetchedAt);
    })().finally(() => {
      inFlight.delete(flightKey);
    });
    inFlight.set(flightKey, pending);
  }

  try {
    const entry = await pending;
    // A shared read with a longer TTL may have returned an older stored value.
    if (options.revalidate > 0 && entry.storedAt + options.revalidate * 1000 <= Date.now()) {
      return readText(url, { ...options, revalidate: 0 }, readUpstream);
    }
    return entry;
  } catch {
    recordFailure(url);
    return null;
  }
}
