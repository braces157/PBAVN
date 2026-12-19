import { defer, keepAlive } from "../background";
import { readFileSync } from "node:fs";
import { Agent as HttpAgent, request as httpRequest } from "node:http";
import { Agent as HttpsAgent, request as httpsRequest } from "node:https";
import tls from "node:tls";
import { promisify } from "node:util";
import { brotliDecompress, gunzip, inflate } from "node:zlib";
import { unstable_cache } from "next/cache";
import { loadFeed, loadTextFeed, useNeonFeed, type Feed } from "../feed-cache";

/**
 * Server-side HTTP/HTTPS transport for UMB upstream sources:
 *  - HTTPS only: `billiards.sooplive.com`, `www.umb-carom.org`
 *  - Plain HTTP only: `umb.cuesco.net`, `score.cuesco.net`, `umbeu.cueuny.com`
 *    (Cuesco live scoring endpoints do not serve TLS; `https://` times out.)
 */

export const SOOP_ORIGIN = "https://billiards.sooplive.com";
export const UMB_ORIGIN = "https://www.umb-carom.org";
export const CUESCO_WEB_ORIGIN = "http://umb.cuesco.net";
export const CUESCO_SCORE_ORIGIN = "http://score.cuesco.net";
export const CUESCO_TABLES_ORIGIN = "http://umbeu.cueuny.com";

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_TEXT_BYTES = 8 * 1024 * 1024;

const ALLOWED_HTTPS_HOSTS = new Set([
  "billiards.sooplive.com",
  "www.umb-carom.org",
]);

const ALLOWED_HTTP_HOSTS = new Set([
  "umb.cuesco.net",
  "score.cuesco.net",
  "umbeu.cueuny.com",
]);

export function isUmbOffline(): boolean {
  return process.env.PBA_OFFLINE === "1";
}

export function assertAllowedUmbUrl(url: string): URL {
  const parsed = new URL(url);
  if (parsed.username || parsed.password) {
    throw new Error("UMB_UPSTREAM_CREDENTIALS_DISALLOWED");
  }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol === "https:") {
    if (!ALLOWED_HTTPS_HOSTS.has(host)) {
      throw new Error(`UMB_UPSTREAM_DISALLOWED_HTTPS_HOST_${host}`);
    }
    if (parsed.port && parsed.port !== "443") {
      throw new Error(`UMB_UPSTREAM_DISALLOWED_PORT_${parsed.port}`);
    }
    return parsed;
  }
  if (parsed.protocol === "http:") {
    if (!ALLOWED_HTTP_HOSTS.has(host)) {
      throw new Error(`UMB_UPSTREAM_DISALLOWED_HTTP_HOST_${host}`);
    }
    if (parsed.port && parsed.port !== "80") {
      throw new Error(`UMB_UPSTREAM_DISALLOWED_PORT_${parsed.port}`);
    }
    return parsed;
  }
  throw new Error(`UMB_UPSTREAM_DISALLOWED_PROTOCOL_${parsed.protocol}`);
}

const BASE_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  Accept: "application/json, text/html, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9,ko;q=0.8",
};

function extraCaRoots(): string[] {
  const path = process.env.NODE_EXTRA_CA_CERTS;
  if (!path) return [];
  try {
    return readFileSync(path, "utf8")
      .split("-----END CERTIFICATE-----")
      .filter((block) => block.includes("-----BEGIN CERTIFICATE-----"))
      .map((block) => `${block}-----END CERTIFICATE-----`);
  } catch {
    return [];
  }
}

const httpsAgent = new HttpsAgent({
  keepAlive: true,
  maxSockets: 24,
  maxFreeSockets: 12,
  ca: [...tls.rootCertificates, ...extraCaRoots()],
  rejectUnauthorized: true,
});

const httpAgent = new HttpAgent({
  keepAlive: true,
  maxSockets: 24,
  maxFreeSockets: 12,
});

const gunzipAsync = promisify(gunzip);
const inflateAsync = promisify(inflate);
const brotliAsync = promisify(brotliDecompress);

async function decodeBody(
  body: Buffer,
  encoding: string | undefined,
  maxBytes: number,
): Promise<Buffer> {
  if (body.length === 0 || !encoding) return body;
  const enc = encoding.toLowerCase();
  let decoded: Buffer;
  if (enc.includes("gzip")) decoded = await gunzipAsync(body, { maxOutputLength: maxBytes });
  else if (enc.includes("br")) decoded = await brotliAsync(body, { maxOutputLength: maxBytes });
  else if (enc.includes("deflate")) decoded = await inflateAsync(body, { maxOutputLength: maxBytes });
  else decoded = body;
  if (decoded.length > maxBytes) {
    throw new Error("UMB_UPSTREAM_TOO_LARGE");
  }
  return decoded;
}

interface RawResponse {
  status: number;
  body: Buffer;
  contentType: string;
}

function sendUmbRequest(
  url: string,
  options: {
    method: "GET" | "POST";
    headers: Record<string, string>;
    body?: string;
    timeoutMs: number;
    maxBytes: number;
  },
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    let target: URL;
    try {
      target = assertAllowedUmbUrl(url);
    } catch (err) {
      reject(err);
      return;
    }

    let settled = false;
    let timer: NodeJS.Timeout | undefined;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      fn();
    };

    const headers: Record<string, string | number> = {
      ...BASE_HEADERS,
      ...options.headers,
      "Accept-Encoding": "gzip, deflate, br",
      ...(options.body !== undefined ? { "Content-Length": Buffer.byteLength(options.body) } : {}),
    };

    const onResponse = (response: import("node:http").IncomingMessage) => {
      const chunks: Buffer[] = [];
      let received = 0;

      response.on("data", (chunk: Buffer) => {
        received += chunk.length;
        if (received > options.maxBytes) {
          const err = new Error("UMB_UPSTREAM_TOO_LARGE");
          response.destroy(err);
          finish(() => reject(err));
          return;
        }
        chunks.push(chunk);
      });

      response.on("error", (err) => finish(() => reject(err)));

      response.on("close", () => {
        if (!response.complete) {
          finish(() => reject(new Error("UMB_UPSTREAM_INCOMPLETE")));
        }
      });

      response.on("end", () => {
        if (!response.complete) {
          finish(() => reject(new Error("UMB_UPSTREAM_INCOMPLETE")));
          return;
        }
        const raw = Buffer.concat(chunks);
        const encoding = Array.isArray(response.headers["content-encoding"])
          ? response.headers["content-encoding"][0]
          : response.headers["content-encoding"];
        decodeBody(raw, encoding, options.maxBytes).then(
          (body) =>
            finish(() =>
              resolve({
                status: response.statusCode ?? 0,
                body,
                contentType: String(response.headers["content-type"] ?? ""),
              }),
            ),
          (err) => finish(() => reject(err)),
        );
      });
    };

    const req =
      target.protocol === "https:"
        ? httpsRequest(
            {
              protocol: target.protocol,
              hostname: target.hostname,
              port: 443,
              path: `${target.pathname}${target.search}`,
              method: options.method,
              agent: httpsAgent,
              headers,
              servername: target.hostname,
            },
            onResponse,
          )
        : httpRequest(
            {
              protocol: target.protocol,
              hostname: target.hostname,
              port: 80,
              path: `${target.pathname}${target.search}`,
              method: options.method,
              agent: httpAgent,
              headers,
            },
            onResponse,
          );

    timer = setTimeout(() => {
      const err = new Error("UMB_UPSTREAM_TIMEOUT");
      req.destroy(err);
      finish(() => reject(err));
    }, options.timeoutMs);

    req.on("error", (err) => finish(() => reject(err)));
    if (options.body !== undefined) req.write(options.body);
    req.end();
  });
}

interface CacheEntry {
  value: string;
  parsed?: unknown;
  storedAt: number;
  freshUntil: number;
  staleUntil: number;
}

const textCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<CacheEntry>>();
const refreshInFlight = new Map<string, Promise<void>>();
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

function readCache(
  key: string,
  requestedTtlSeconds: number,
): { entry: CacheEntry; stale: boolean } | undefined {
  const hit = textCache.get(key);
  if (!hit) return undefined;
  const now = Date.now();
  if (hit.staleUntil <= now) {
    textCache.delete(key);
    return undefined;
  }
  textCache.delete(key);
  textCache.set(key, hit);
  const callerFreshUntil = hit.storedAt + Math.max(requestedTtlSeconds, 0) * 1000;
  return { entry: hit, stale: callerFreshUntil <= now };
}

function storeCache(
  key: string,
  value: string,
  ttlSeconds: number,
  parsed?: unknown,
  staleGraceSeconds?: number,
  fetchedAt = Date.now(),
): CacheEntry {
  const now = Date.now();
  const freshMs = Math.max(ttlSeconds, 0) * 1000;
  const staleGraceMs = computeUmbStaleGraceMs(ttlSeconds, staleGraceSeconds);
  const entry: CacheEntry = {
    value,
    ...(parsed !== undefined ? { parsed } : {}),
    storedAt: fetchedAt,
    freshUntil: fetchedAt + freshMs,
    staleUntil: fetchedAt + freshMs + staleGraceMs,
  };
  if (ttlSeconds > 0) {
    evictLru(now);
    textCache.set(key, entry);
  }
  return entry;
}

export interface UmbFetchOptions {
  /** Seconds to cache the response. `<= 0` bypasses caches (`fresh` mode). */
  revalidate?: number;
  /** Optional override for stale-while-revalidate grace window in seconds. */
  staleGraceSeconds?: number;
  timeoutMs?: number;
  maxBytes?: number;
  method?: "GET" | "POST";
  body?: string;
  headers?: Record<string, string>;
  allowEmpty?: boolean;
  /** Set false for responses >1.5MB (e.g. full UMB ranking HTML) to skip Next data cache. */
  persistent?: boolean;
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
  const cached = unstable_cache(loader, keyParts, { revalidate });
  try {
    return { value: await cached(), fetchedAt: Date.now() };
  } catch (err) {
    if (err instanceof Error && err.message.includes("incrementalCache")) {
      return { value: await loader(), fetchedAt: Date.now() };
    }
    throw err;
  }
}

async function fetchCachedEntry(
  url: string,
  options: UmbFetchOptions & { expectJson: boolean },
): Promise<CacheEntry | null> {
  if (isUmbOffline()) return null;

  const method = options.method ?? "GET";
  const revalidate = options.revalidate ?? 60;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? MAX_TEXT_BYTES;
  const allowEmpty = options.allowEmpty ?? false;
  const headers = options.headers ?? {};
  const body = options.body;

  const hdrSig = Object.keys(headers)
    .sort()
    .map((k) => `${k.toLowerCase()}:${headers[k]}`)
    .join("|");
  const modeSig = `${allowEmpty ? "e1" : "e0"}-${options.expectJson ? "j1" : "j0"}`;
  // Intentionally excludes `revalidate` so callers with different TTLs share one RAM entry & in-flight promise.
  const cacheKey = buildUmbCacheKey({
    url,
    method,
    body,
    headers,
    allowEmpty,
    expectJson: options.expectJson,
  });
  const flightKey = revalidate > 0 ? cacheKey : `fresh\0${cacheKey}`;

  const shared = options.persistent !== false && useNeonFeed(revalidate);
  const readUpstream = async (
    targetUrl: string,
    reqMethod: "GET" | "POST",
    reqBody: string | undefined,
  ): Promise<string> => {
    const res = await sendUmbRequest(targetUrl, {
      method: reqMethod,
      headers,
      body: reqBody,
      timeoutMs,
      maxBytes,
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`UMB_UPSTREAM_STATUS_${res.status}`);
    }
    if (res.body.length === 0 && !allowEmpty) {
      throw new Error("UMB_UPSTREAM_EMPTY");
    }
    return res.body.toString("utf8");
  };

  const fetchUpstream = async (target: string, method: "GET" | "POST", body?: string) => {
    const { value: text, parsed, fetchedAt } = await loadTextFeed(
      shared ? "umb" : null, cacheKey, revalidate, options.expectJson ? "optional-json" : "text",
      () => readUpstream(target, method, body), defer,
    );
    if (revalidate > 0) {
      storeCache(cacheKey, text, revalidate, parsed, options.staleGraceSeconds, fetchedAt);
    } else if (textCache.has(cacheKey)) {
      // Freshen an existing RAM entry after an explicit `fresh` fetch so non-fresh readers see newer data.
      storeCache(cacheKey, text, 10, parsed, options.staleGraceSeconds);
    }
    return text;
  };

  if (revalidate > 0) {
    const hot = readCache(cacheKey, revalidate);
    if (hot) {
      if (hot.stale && !refreshInFlight.has(cacheKey)) {
        const bg = fetchUpstream(url, method, body)
          .then(() => undefined)
          .catch(() => undefined)
          .finally(() => {
            refreshInFlight.delete(cacheKey);
          });
        refreshInFlight.set(cacheKey, bg);
        keepAlive(bg);
      }
      return hot.entry;
    }
  }

  const usePersistent = !shared && options.persistent !== false && revalidate > 15;

  const cachedFetcher = usePersistent
    ? unstable_cache(
        async (
          targetUrl: string,
          reqMethod: "GET" | "POST",
          reqBody: string | undefined,
          _mode: string,
          _hdr: string,
        ) => fetchUpstream(targetUrl, reqMethod, reqBody),
        ["umb-upstream", modeSig],
        { revalidate },
      )
    : null;

  let pending = inFlight.get(flightKey);
  if (!pending) {
    pending = (async () => {
      let text: string;
      if (cachedFetcher) {
        try {
          text = await cachedFetcher(url, method, body, modeSig, hdrSig);
        } catch (err) {
          if (err instanceof Error && err.message.includes("incrementalCache")) {
            text = await fetchUpstream(url, method, body);
          } else {
            throw err;
          }
        }
      } else {
        text = await fetchUpstream(url, method, body);
      }
      const existing = textCache.get(cacheKey);
      if (existing && existing.value === text) return existing;
      const parsed = options.expectJson && text.trim().length > 0 ? JSON.parse(text) : undefined;
      const ramTtl = revalidate > 0 ? Math.min(revalidate, 300) : 0;
      return storeCache(cacheKey, text, ramTtl, parsed, options.staleGraceSeconds);
    })().finally(() => {
      inFlight.delete(flightKey);
    });
    inFlight.set(flightKey, pending);
  }

  try {
    return await pending;
  } catch {
    return null;
  }
}

export async function fetchUmbText(
  url: string,
  options: UmbFetchOptions = {},
): Promise<string | null> {
  const entry = await fetchCachedEntry(url, { ...options, expectJson: false });
  return entry ? entry.value : null;
}

export async function fetchUmbJson<T = unknown>(
  url: string,
  options: UmbFetchOptions = {},
): Promise<T | null> {
  const entry = await fetchCachedEntry(url, { ...options, expectJson: true });
  if (!entry) return null;
  if (entry.parsed !== undefined) return entry.parsed as T;
  if (entry.value.trim().length === 0) return null;
  try {
    return JSON.parse(entry.value) as T;
  } catch {
    return null;
  }
}
