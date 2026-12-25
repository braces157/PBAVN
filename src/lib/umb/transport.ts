import { readFileSync } from "node:fs";
import { Agent as HttpAgent, request as httpRequest } from "node:http";
import { Agent as HttpsAgent, request as httpsRequest } from "node:https";
import tls from "node:tls";
import { promisify } from "node:util";
import { brotliDecompress, gunzip, inflate } from "node:zlib";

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

// Built once: handing `ca` to the agent re-parses every root on each new connection.
const secureContext = tls.createSecureContext({ ca: [...tls.rootCertificates, ...extraCaRoots()] });

const httpsAgent = new HttpsAgent({
  keepAlive: true,
  maxSockets: 24,
  maxFreeSockets: 12,
  secureContext,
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

export async function readUmbResponse(url: string, options: UmbFetchOptions): Promise<string> {
  const res = await sendUmbRequest(url, {
    method: options.method ?? "GET",
    headers: options.headers ?? {},
    body: options.body,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    maxBytes: options.maxBytes ?? MAX_TEXT_BYTES,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`UMB_UPSTREAM_STATUS_${res.status}`);
  }
  if (res.body.length === 0 && !options.allowEmpty) throw new Error("UMB_UPSTREAM_EMPTY");
  return res.body.toString("utf8");
}
