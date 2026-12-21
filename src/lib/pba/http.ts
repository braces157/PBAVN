import { defer, keepAlive } from "../background";
import { readFileSync } from "node:fs";
import { Agent as HttpAgent, request as httpRequest } from "node:http";
import tls from "node:tls";
import { Agent as HttpsAgent, request as httpsRequest } from "node:https";
import { promisify } from "node:util";
import { brotliDecompress, gunzip, inflate } from "node:zlib";
import { unstable_cache } from "next/cache";
import { loadTextFeed, useNeonFeed } from "../feed-cache";
import { recordFailure } from "./failures";
import { GLOBALSIGN_GCCR46_ALPHASSLCA2025_PEM } from "./certs";

/**
 * Transport for the pbatour.org data API.
 *
 * The quirks that shape it:
 *
 *  1. The upstream service sends no CORS headers, so every call happens on the
 *     server.
 *  2. Its TLS chain omits the intermediate certificate. Browsers paper over
 *     that by fetching the missing link; Node does not, so a plain `fetch`
 *     fails with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. Every HTTPS call therefore
 *     goes over `node:https` with the missing intermediate pinned from
 *     ./certs, which verifies the chain fully instead of disabling
 *     verification. Trying `fetch` first only ever paid a doomed round trip,
 *     so it is gone.
 *  3. The upstream can be very slow on large queries — the full 2000-player
 *     directory answers in about eight seconds. Neon or Next.js stores each
 *     response for the endpoint's revalidate window. Unlike an in-process
 *     map, it survives restarts and, on a serverless host, is shared by every
 *     instance, so an expensive query is paid once per window, not once per
 *     visitor. It also reuses POST responses, which Next's fetch cache never
 *     does.
 *  4. The team-league terminal is plain HTTP and answers form posts; it
 *     shares the same cached path over `node:http`.
 */

/**
 * Set `PBA_OFFLINE=1` to make every call fail. Used to exercise the degraded-data
 * path and the partial-data banner without touching the network.
 */
const FORCED_OFFLINE = process.env.PBA_OFFLINE === "1";

export const SITE_ORIGIN = "https://www.pbatour.org";
export const APP_ORIGIN = "https://app.pbatour.org";
/** The team-league terminal: plain HTTP, POST form bodies, no TLS. */
export const TEAM_ORIGIN = "http://team.pbatour.org";
/** Player photos, team logos, sponsor artwork and tournament logos live here. */
export const ASSET_ORIGIN = "https://pbatour.org/resources/upload";

/** The upstream serves identical data on `/en` and `/ko`; we always prefer `_EN` fields. */
const LANG = "en";

const DEFAULT_TIMEOUT_MS = 12_000;
const MAX_TEXT_BYTES = 10 * 1024 * 1024;
const MAX_BINARY_BYTES = 15 * 1024 * 1024;

const ALLOWED_UPSTREAM_HOSTS = new Set([
  "pbatour.org",
  "www.pbatour.org",
  "app.pbatour.org",
  "team.pbatour.org",
]);

function assertAllowedUpstream(url: string): URL {
  const parsed = new URL(url);
  if (parsed.username || parsed.password) {
    throw new Error("PBA_UPSTREAM_CREDENTIALS_DISALLOWED");
  }
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_UPSTREAM_HOSTS.has(host)) {
    throw new Error(`PBA_UPSTREAM_DISALLOWED_HOST_${host}`);
  }
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && host === "team.pbatour.org")) {
    throw new Error(`PBA_UPSTREAM_DISALLOWED_PROTOCOL_${parsed.protocol}`);
  }
  const expectedPort = parsed.protocol === "https:" ? "443" : "80";
  if (parsed.port && parsed.port !== expectedPort) {
    throw new Error(`PBA_UPSTREAM_DISALLOWED_PORT_${parsed.port}`);
  }
  return parsed;
}

const BASE_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9,ko;q=0.8",
  Referer: `${SITE_ORIGIN}/${LANG}/index`,
  "X-Requested-With": "XMLHttpRequest",
};

export interface FetchOptions {
  /** Seconds the response may be served before a background refresh. */
  revalidate?: number;
  timeoutMs?: number;
  method?: "GET" | "POST";
  body?: string;
  headers?: Record<string, string>;
  /** A 200 with an empty body is a real answer, not a failure. Opt-in per call. */
  allowEmpty?: boolean;
}

export interface PbaEnvelope<T> {
  resultCode?: string;
  resultMsg?: string;
  list?: T[];
  data?: T;
  result?: { list?: T[]; data?: T[] };
  page?: { totcnt?: number; curPage?: number; nTotalPageSize?: number };
  [key: string]: unknown;
}

/**
 * Every root `node:https` should trust here: Node's bundled store, any roots a
 * deployment adds through NODE_EXTRA_CA_CERTS (a TLS-inspecting proxy wires
 * its own root in that way), and the intermediate the upstream omits. A `ca`
 * list replaces the default trust store rather than adding to it, so the
 * other two groups have to ride along explicitly.
 */
const TRUSTED_CA = [
  ...tls.rootCertificates,
  ...extraCaRoots(),
  GLOBALSIGN_GCCR46_ALPHASSLCA2025_PEM,
];

const httpsAgent = new HttpsAgent({
  keepAlive: true,
  maxSockets: 32,
  maxFreeSockets: 16,
  ca: TRUSTED_CA,
  rejectUnauthorized: true,
});

const httpAgent = new HttpAgent({
  keepAlive: true,
  maxSockets: 32,
  maxFreeSockets: 16,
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
    throw new Error("PBA_UPSTREAM_TOO_LARGE");
  }
  return decoded;
}

/** PEM blocks from a `NODE_EXTRA_CA_CERTS` file, or none when it is absent. */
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

interface RawResponse {
  status: number;
  body: Buffer;
  contentType: string;
}

function sendRequest(
  transport: "https" | "http",
  url: string,
  options: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    timeoutMs: number;
    maxBytes?: number;
  },
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    let target: URL;
    try {
      target = assertAllowedUpstream(url);
    } catch (err) {
      reject(err);
      return;
    }
    const maxBytes = options.maxBytes ?? MAX_TEXT_BYTES;
    let settled = false;
    let timer: NodeJS.Timeout | undefined;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      fn();
    };

    const headers: Record<string, string | number> = {
      ...options.headers,
      "Accept-Encoding": "gzip, deflate, br",
      ...(options.body ? { "Content-Length": Buffer.byteLength(options.body) } : {}),
    };

    const onResponse = (response: import("node:http").IncomingMessage) => {
      const chunks: Buffer[] = [];
      let received = 0;
      response.on("data", (chunk: Buffer) => {
        received += chunk.length;
        if (received > maxBytes) {
          const err = new Error("PBA_UPSTREAM_TOO_LARGE");
          response.destroy(err);
          finish(() => reject(err));
          return;
        }
        chunks.push(chunk);
      });
      response.on("error", (err) => finish(() => reject(err)));
      response.on("close", () => {
        if (!response.complete) {
          finish(() => reject(new Error("PBA_UPSTREAM_INCOMPLETE")));
        }
      });
      response.on("end", () => {
        if (!response.complete) {
          finish(() => reject(new Error("PBA_UPSTREAM_INCOMPLETE")));
          return;
        }
        const raw = Buffer.concat(chunks);
        const encoding = Array.isArray(response.headers["content-encoding"])
          ? response.headers["content-encoding"][0]
          : response.headers["content-encoding"];
        decodeBody(raw, encoding, maxBytes).then(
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

    const request =
      transport === "https"
        ? httpsRequest(
            {
              protocol: target.protocol,
              hostname: target.hostname,
              port: target.port || 443,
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
              port: target.port || 80,
              path: `${target.pathname}${target.search}`,
              method: options.method,
              agent: httpAgent,
              headers,
            },
            onResponse,
          );

    // Start the deadline before the agent assigns a socket so queued requests fail on time.
    timer = setTimeout(() => {
      const err = new Error("PBA_UPSTREAM_TIMEOUT");
      request.destroy(err);
      finish(() => reject(err));
    }, options.timeoutMs);

    request.on("error", (err) => finish(() => reject(err)));
    if (options.body) request.write(options.body);
    request.end();
  });
}

function requestUpstream(
  url: string,
  options: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    timeoutMs: number;
    maxBytes?: number;
  },
): Promise<RawResponse> {
  return sendRequest("https", url, options);
}

/** Same shape as `requestUpstream`, for the team host that never had TLS. */
function requestPlain(
  url: string,
  options: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    timeoutMs: number;
    maxBytes?: number;
  },
): Promise<RawResponse> {
  return sendRequest("http", url, options);
}

let nextGeneration = 0;

interface TextCacheEntry {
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
  if (FORCED_OFFLINE) return;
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

function evictLru<T>(cache: Map<string, T>, limit: number, isExpired: (v: T) => boolean): void {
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

async function cachedEntry(
  url: string,
  options: {
    method: "GET" | "POST";
    headers: Record<string, string>;
    body?: string;
    timeoutMs: number;
    allowEmpty: boolean;
    expectJson?: boolean;
    revalidate: number;
  },
): Promise<TextCacheEntry | null> {
  const hdrSig = headerFingerprint(options.headers);
  const modeSig = `${options.allowEmpty ? "e1" : "e0"}-${options.expectJson ? "j1" : "j0"}`;
  const cacheKey = `${modeSig}\0${options.method}\0${url}\0${options.body ?? ""}\0${hdrSig}`;

  const flightKey = options.revalidate <= 0 ? "fresh\0" + cacheKey : cacheKey;
  const shared = useNeonFeed(options.revalidate);
  const generation = ++nextGeneration;
  const readUpstream = async (
    target: string,
    cacheMethod: "GET" | "POST",
    cacheBody: string | undefined,
  ): Promise<string> => {
    const result = target.startsWith("http://")
      ? await requestPlain(target, { ...options, method: cacheMethod, body: cacheBody })
      : await requestUpstream(target, { ...options, method: cacheMethod, body: cacheBody });
    if (
      result.status < 200 ||
      result.status >= 300 ||
      (result.body.length === 0 && !options.allowEmpty)
    ) {
      throw new Error(`PBA_UPSTREAM_STATUS_${result.status}`);
    }
    return result.body.toString("utf8");
  };

  const fetchUpstreamText = async (target: string, method: "GET" | "POST", body?: string) => {
    const { value: text, parsed, fetchedAt } = await loadTextFeed(
      shared ? "pba" : null, cacheKey, options.revalidate, options.expectJson ? "json" : "text",
      () => readUpstream(target, method, body), defer,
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
        const bg = fetchUpstreamText(url, options.method, options.body)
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
        async (
          target: string,
          cacheMethod: "GET" | "POST",
          cacheBody: string | undefined,
          _mode: string,
          _hdr: string,
        ) => fetchUpstreamText(target, cacheMethod, cacheBody),
        ["pba-upstream-v2", modeSig],
        { revalidate: options.revalidate },
      )
    : null;

  let pending = inFlight.get("fresh\0" + cacheKey) ?? inFlight.get(flightKey);
  if (!pending) {
    pending = (async () => {
      const { text, fetchedAt } = request
        ? await request(url, options.method, options.body, modeSig, hdrSig)
        : await fetchUpstreamText(url, options.method, options.body);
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
      return cachedEntry(url, { ...options, revalidate: 0 });
    }
    return entry;
  } catch {
    recordFailure(url);
    return null;
  }
}

async function cachedText(
  url: string,
  options: {
    method: "GET" | "POST";
    headers: Record<string, string>;
    body?: string;
    timeoutMs: number;
    allowEmpty: boolean;
    expectJson?: boolean;
    revalidate: number;
  },
): Promise<string | null> {
  const entry = await cachedEntry(url, options);
  return entry ? entry.value : null;
}

/** Join a query object into a search string, dropping empty values. */
export function qs(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : "";
}

async function getEntry(
  url: string,
  options: FetchOptions & { accept?: string; referer?: string; expectJson?: boolean },
): Promise<TextCacheEntry | null> {
  const {
    revalidate = 300,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    method = "GET",
    body,
    headers,
    accept,
    referer,
    allowEmpty = false,
    expectJson = false,
  } = options;

  if (FORCED_OFFLINE) {
    recordFailure(url);
    return null;
  }

  const mergedHeaders: Record<string, string> = {
    ...BASE_HEADERS,
    ...(accept ? { Accept: accept } : {}),
    ...(referer ? { Referer: referer } : {}),
    ...(body ? { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } : {}),
    ...headers,
  };

  return cachedEntry(url, {
    method,
    headers: mergedHeaders,
    body,
    timeoutMs,
    allowEmpty,
    expectJson,
    revalidate,
  });
}

async function getText(
  url: string,
  options: FetchOptions & { accept?: string; referer?: string; expectJson?: boolean },
): Promise<string | null> {
  const entry = await getEntry(url, options);
  return entry ? entry.value : null;
}

export interface BinaryAsset {
  body: Buffer;
  contentType: string;
}

export type BinaryFetchResult =
  | { status: "ok"; asset: BinaryAsset }
  | { status: "missing" }
  | { status: "transient" };

interface BinaryEntry {
  expires: number;
  asset: BinaryAsset;
}

const binaryCache = new Map<string, BinaryEntry>();
const binaryInFlight = new Map<string, Promise<BinaryFetchResult>>();
const BINARY_CACHE_LIMIT = 600;

/** Sniff magic bytes to confirm the payload is a real raster image (never HTML/SVG). */
function detectRasterMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return "image/gif";
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

/**
 * Expired entries leave first, then the least recently used ones pay for the
 * newcomer. Evicting one at a time keeps hot photos resident; the old wholesale
 * `clear()` re-fetched every image a page was showing the moment the cache
 * filled. Map iteration is insertion order, and reads re-insert, so the oldest
 * key is the least recently used.
 */
function storeBinary(url: string, asset: BinaryAsset, ttlSeconds: number): void {
  const now = Date.now();
  evictLru(binaryCache, BINARY_CACHE_LIMIT, (v) => v.expires <= now);
  binaryCache.set(url, { expires: now + ttlSeconds * 1000, asset });
}

export function peekBinaryCache(url: string): BinaryAsset | null {
  const cached = binaryCache.get(url);
  if (!cached || cached.expires <= Date.now()) return null;
  binaryCache.delete(url);
  binaryCache.set(url, cached);
  return cached.asset;
}

/**
 * Fetch an image from the asset host.
 *
 * Images cannot go through `fetch` for the same reason JSON cannot — the chain
 * is broken — so this uses the same trusted-hosts request path, with its own
 * cache because photos are large and repeat on every page view.
 */
export async function fetchBinaryResult(
  url: string,
  options: { timeoutMs?: number; ttlSeconds?: number } = {},
): Promise<BinaryFetchResult> {
  if (FORCED_OFFLINE) return { status: "transient" };

  const cached = binaryCache.get(url);
  if (cached && cached.expires > Date.now()) {
    binaryCache.delete(url);
    binaryCache.set(url, cached);
    return { status: "ok", asset: cached.asset };
  }

  let pending = binaryInFlight.get(url);
  if (!pending) {
    pending = (async (): Promise<BinaryFetchResult> => {
      try {
        const result = await requestUpstream(url, {
          method: "GET",
          headers: {
            "User-Agent": BASE_HEADERS["User-Agent"],
            Accept: "image/avif,image/webp,image/jpeg,image/png,*/*",
            Referer: `${SITE_ORIGIN}/`,
          },
          timeoutMs: options.timeoutMs ?? 15_000,
          maxBytes: MAX_BINARY_BYTES,
        });
        if (result.status === 404 || result.status === 410 || result.status === 400 || result.status === 403) {
          return { status: "missing" };
        }
        if (result.status < 200 || result.status >= 300) {
          return { status: "transient" };
        }
        if (result.body.length === 0) return { status: "missing" };

        const detectedMime = detectRasterMime(result.body);
        if (!detectedMime) return { status: "missing" };

        const asset: BinaryAsset = { body: result.body, contentType: detectedMime };
        storeBinary(url, asset, options.ttlSeconds ?? 21_600);
        return { status: "ok", asset };
      } catch {
        return { status: "transient" };
      }
    })().finally(() => {
      binaryInFlight.delete(url);
    });
    binaryInFlight.set(url, pending);
  }

  return pending;
}

export async function fetchBinary(
  url: string,
  options: { timeoutMs?: number; ttlSeconds?: number } = {},
): Promise<BinaryAsset | null> {
  const result = await fetchBinaryResult(url, options);
  return result.status === "ok" ? result.asset : null;
}

/** Call the JSON API. Returns `null` on any transport or parse failure. */
export async function fetchJson<T = PbaEnvelope<unknown>>(
  path: string,
  options: FetchOptions = {},
): Promise<T | null> {
  const url = path.startsWith("http") ? path : `${SITE_ORIGIN}/${LANG}${path}`;
  const entry = await getEntry(url, { ...options, expectJson: true });
  if (!entry) return null;
  if (entry.parsed !== undefined) return entry.parsed as T;
  try {
    const parsed = JSON.parse(entry.value) as T;
    entry.parsed = parsed;
    return parsed;
  } catch {
    recordFailure(url);
    return null;
  }
}

/** Call a legacy ASP page that answers with an HTML fragment. */
export async function fetchHtmlFragment(
  path: string,
  options: { revalidate?: number; timeoutMs?: number; allowEmpty?: boolean } = {},
): Promise<string | null> {
  const url = path.startsWith("http") ? path : `${APP_ORIGIN}${path}`;
  return getText(url, {
    // Every current caller names its own window (live boards 10 s, scorecards
    // 30 s, brackets 600 s); the default is a floor, not a policy.
    revalidate: options.revalidate ?? 60,
    timeoutMs: options.timeoutMs ?? 6_000,
    accept: "text/html, */*",
    referer: `${APP_ORIGIN}/mob/contest_new/admin_en/live_info.asp`,
    allowEmpty: options.allowEmpty,
  });
}

/*
 * Reading a match without reading its date.
 *
 * The terminal localises a bracket row in two independent ways:
 *
 *   LangCode=en   names in Latin script, but the kickoff is cut to "HH:MM" and
 *                 the win/loss mark is dropped from the result cell;
 *   LangCode=ko   names in Korean, but the kickoff is the full "YY-MM-DD HH:MM"
 *                 and the W/L mark is there.
 *
 * A screen that needs to know *when* a match was played therefore has to read
 * the Korean variant and translate the names afterwards. The two are kept apart
 * deliberately: `fetchHtmlFragment` is the English form every existing caller
 * uses, and this one exists only for the calendar reads in `./matches-on-day`.
 */
export async function fetchDatedHtmlFragment(
  path: string,
  options: { revalidate?: number; timeoutMs?: number; allowEmpty?: boolean } = {},
): Promise<string | null> {
  const url = path.startsWith("http") ? path : `${APP_ORIGIN}${path}`;
  return getText(url, {
    revalidate: options.revalidate ?? 10,
    timeoutMs: options.timeoutMs ?? 8_000,
    accept: "text/html, */*",
    referer: `${APP_ORIGIN}/mob/contest_new/admin_en/live_info.asp`,
    allowEmpty: options.allowEmpty,
  });
}

/**
 * Fragment transport for the team-league terminal at `team.pbatour.org`.
 *
 * That host is plain HTTP and answers form posts, so Next's fetch cache never
 * sees a reusable response; `cachedText` stores these reads in the same
 * persistent store as everything else, POSTs included, keyed by method, URL
 * and body because the same endpoint means something different for every form
 * posting. Failure recording, the offline flag and the timeout policy are the
 * ones every other transport shares.
 */
export async function fetchTeamFragment(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: string;
    revalidate?: number;
    timeoutMs?: number;
    allowEmpty?: boolean;
  } = {},
): Promise<string | null> {
  const {
    method = "GET",
    body,
    revalidate = 300,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    allowEmpty = false,
  } = options;

  const url = path.startsWith("http") ? path : `${TEAM_ORIGIN}${path}`;

  if (FORCED_OFFLINE) {
    recordFailure(url);
    return null;
  }

  const teamHeaders: Record<string, string> = {
    "User-Agent": BASE_HEADERS["User-Agent"],
    Accept: "*/*",
    "Accept-Language": "en-US,en;q=0.9,ko;q=0.8",
    // The terminal sits behind its own pages; the plan page is their referrer.
    Referer: `${TEAM_ORIGIN}/mob/ko/planDetail.asp`,
    ...(body ? { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } : {}),
  };

  return cachedText(url, {
    method,
    headers: teamHeaders,
    body,
    timeoutMs,
    allowEmpty,
    revalidate,
  });
}

/** Prefix an upstream relative asset path with the asset CDN origin. */
export function asset(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const trimmed = path.replace(/^\/+/, "");
  if (trimmed.startsWith("resources/upload/")) {
    return `https://pbatour.org/${trimmed}`;
  }
  return `${ASSET_ORIGIN}/${trimmed}`;
}

/** Upstream flags a fair number of assets as literal placeholder strings. */
export function isRealAsset(path: string | null | undefined): boolean {
  if (!path) return false;
  const trimmed = path.trim();
  if (!trimmed) return false;
  return !/^(tbd|tba|n\/a|none|null|undefined|-|미정|없음)$/i.test(trimmed);
}
