import { cachedBinary, type BinaryFetchResult } from "./binary-cache";
import { decodeBody } from "./response-codec";
import { readText, type TextCacheEntry, type TextOptions } from "./text-cache";
import { readFileSync } from "node:fs";
import { Agent as HttpAgent, request as httpRequest } from "node:http";
import tls from "node:tls";
import { Agent as HttpsAgent, request as httpsRequest } from "node:https";
import { recordFailure } from "./failures";
import { GLOBALSIGN_GCCR46_ALPHASSLCA2025_PEM } from "./certs";

export { ASSET_ORIGIN, asset, isRealAsset } from "./assets";
export { peekBinaryCache, type BinaryAsset, type BinaryFetchResult } from "./binary-cache";
export { warmInBackground } from "./text-cache";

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
 *
 * Built once: handing `ca` to the agent re-parses every root on each new connection.
 */
const TRUSTED_CA = [
  ...tls.rootCertificates,
  ...extraCaRoots(),
  GLOBALSIGN_GCCR46_ALPHASSLCA2025_PEM,
];
const secureContext = tls.createSecureContext({ ca: TRUSTED_CA });

const httpsAgent = new HttpsAgent({
  keepAlive: true,
  maxSockets: 32,
  maxFreeSockets: 16,
  secureContext,
  rejectUnauthorized: true,
});

const httpAgent = new HttpAgent({
  keepAlive: true,
  maxSockets: 32,
  maxFreeSockets: 16,
});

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

function cachedEntry(url: string, options: TextOptions) {
  return readText(url, options, async () => {
    const result = await sendRequest(url.startsWith("http://") ? "http" : "https", url, options);
    if (
      result.status < 200 ||
      result.status >= 300 ||
      (result.body.length === 0 && !options.allowEmpty)
    ) {
      throw new Error(`PBA_UPSTREAM_STATUS_${result.status}`);
    }
    return result.body.toString("utf8");
  });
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

  return cachedBinary(url, options.ttlSeconds ?? 21_600, () =>
    sendRequest("https", url, {
      method: "GET",
      headers: {
        "User-Agent": BASE_HEADERS["User-Agent"],
        Accept: "image/avif,image/webp,image/jpeg,image/png,*/*",
        Referer: `${SITE_ORIGIN}/`,
      },
      timeoutMs: options.timeoutMs ?? 15_000,
      maxBytes: MAX_BINARY_BYTES,
    }),
  );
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
 * sees a reusable response; `cachedEntry` stores these reads in the same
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

  const entry = await cachedEntry(url, {
    method,
    headers: teamHeaders,
    body,
    timeoutMs,
    allowEmpty,
    revalidate,
  });
  return entry?.value ?? null;
}
