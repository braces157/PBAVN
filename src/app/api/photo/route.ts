/**
 * Image proxy for pbatour.org uploads (player portraits, tournament/sponsor
 * artwork, team logos, and press/gallery photos).
 *
 * Reasons this route exists:
 *  1. `pbatour.org`'s TLS chain omits its intermediate certificate, causing
 *     intermittent client load failures on direct `<img>` requests.
 *  2. Player portraits are handed out as `small` (~160px) paths when a `big`
 *     (~640px) sibling usually exists; this route upgrades and resizes via Sharp.
 *  3. Magic-byte verified raster responses only; HTML/SVG/undecodable payloads
 *     are rejected so upstream errors can never be reflected or cached.
 */

import { createHash } from "node:crypto";
import images from "../../../../data/images.json";
import { keepAlive } from "@/lib/background";
import { NextResponse } from "next/server";
import { fetchBinaryResult, peekBinaryCache } from "@/lib/pba/http";
import { createConcurrencyGate, hasSafeQueryShape } from "@/lib/security";

export const runtime = "nodejs";

const PLAYER_SRC = /^\/players\/[\w-]+\/(?:small|big)\/[\w.\-]+\.(?:jpe?g|png|webp|gif)$/i;
const UPLOAD_SRC =
  /^\/(?:resources\/upload\/)?(?:tournament|board|sponsor|team|banner|media)\/[\w./-]+\.(?:png|jpe?g|webp|gif)$/i;

/** Snap requested widths to a small allowlist to prevent cache-key explosion. */
const ALLOWED_WIDTHS = [64, 128, 256, 384, 512, 768, 1200, 1600] as const;

const MAX_SRC_LENGTH = 240;
const RESULT_CACHE_LIMIT = 800;
const RESULT_CACHE_MAX_BYTES = 48 * 1024 * 1024;
const RESULT_TTL_MS = 6 * 60 * 60 * 1000;
const RESULT_STALE_MS = 24 * 60 * 60 * 1000;
const NEGATIVE_TTL_MS = 5 * 60 * 1000;
const MAX_INPUT_PIXELS = 16_000_000;
// Match the PBA raster transport, including responses without a reliable length.
const MAX_MIRROR_BYTES = 15 * 1024 * 1024;
const encodeGate = createConcurrencyGate(6);

interface Rendered {
  freshUntil: number;
  staleUntil: number;
  body: Buffer;
  contentType: string;
}

type EncodeResult =
  | { status: "ok"; body: Buffer }
  | { status: "overloaded" }
  | { status: "invalid" };

type ResolveResult =
  | { status: "ok"; rendered: Rendered }
  | { status: "overloaded" }
  | { status: "transient" }
  | { status: "missing" };

const rendered = new Map<string, Rendered>();
let renderedBytes = 0;
const negativeCache = new Map<string, number>();
const resolvedCandidateCache = new Map<string, string>();
const inFlight = new Map<string, Promise<ResolveResult>>();
let sharpLoader: Promise<typeof import("sharp")> | null = null;

function getSharp() {
  return (sharpLoader ??= import("sharp"));
}

function evict<T>(map: Map<string, T>, limit: number, expired: (v: T) => boolean): void {
  for (const [k, v] of map) {
    if (expired(v)) map.delete(k);
  }
  while (map.size >= limit) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function storeRendered(key: string, entry: Rendered): void {
  const now = Date.now();
  const prev = rendered.get(key);
  if (prev) {
    renderedBytes = Math.max(0, renderedBytes - prev.body.byteLength);
    rendered.delete(key);
  }
  for (const [k, v] of rendered) {
    if (v.staleUntil <= now) {
      renderedBytes = Math.max(0, renderedBytes - v.body.byteLength);
      rendered.delete(k);
    }
  }
  while (
    rendered.size >= RESULT_CACHE_LIMIT ||
    (renderedBytes + entry.body.byteLength > RESULT_CACHE_MAX_BYTES && rendered.size > 0)
  ) {
    const oldest = rendered.keys().next().value;
    if (oldest === undefined) break;
    const oldEntry = rendered.get(oldest);
    if (oldEntry) renderedBytes = Math.max(0, renderedBytes - oldEntry.body.byteLength);
    rendered.delete(oldest);
  }
  rendered.set(key, entry);
  renderedBytes += entry.body.byteLength;
}

function storeNegative(key: string): void {
  const now = Date.now();
  evict(negativeCache, 1200, (exp) => exp <= now);
  negativeCache.set(key, now + NEGATIVE_TTL_MS);
}

const SAFE_IMAGE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
};

const HIT_HEADERS = {
  ...SAFE_IMAGE_HEADERS,
  "Cache-Control": "public, max-age=604800, s-maxage=604800, stale-while-revalidate=2592000",
};

function snapWidth(raw: string | null): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 384;
  for (const candidate of ALLOWED_WIDTHS) {
    if (value <= candidate) return candidate;
  }
  return ALLOWED_WIDTHS[ALLOWED_WIDTHS.length - 1];
}

function hasUnsafeSegments(src: string): boolean {
  if (src.includes("\\") || src.includes("//")) return true;
  const segments = src.split("/");
  return segments.includes("..") || segments.includes(".");
}

function ancestorsOf(path: string): string[] {
  const isSmall = path.includes("/small/");
  const bigFolder = isSmall ? path.replace("/small/", "/big/") : path;
  const smallFolder = isSmall ? path : path.replace("/big/", "/small/");
  const bigTimestamped = bigFolder.replace(/_S_(?=\d)/, "_B_");
  const smallTimestamped = smallFolder.replace(/_B_(?=\d)/, "_S_");
  const bigLegacy = bigFolder.replace(/_[SB]_\d+(?=\.\w+$)/, "");
  const smallLegacy = smallFolder.replace(/_[SB]_\d+(?=\.\w+$)/, "");

  // Always prefer the newest timestamped high-res `/big/` portrait before any
  // un-timestamped legacy file (older seasons had no timestamp suffix).
  return [
    ...new Set([
      bigTimestamped,
      bigFolder,
      path,
      smallTimestamped,
      bigLegacy,
      smallLegacy,
    ]),
  ];
}

async function toWebp(input: Buffer, width: number, keepAlpha = false): Promise<EncodeResult> {
  const release = encodeGate.tryAcquire();
  if (!release) return { status: "overloaded" };
  try {
    const { default: sharp } = await getSharp();
    // `pages: 1` prevents multi-frame animated GIF decompression bombs.
    const body = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, pages: 1 })
      .rotate()
      .resize({ width, withoutEnlargement: true, fit: "inside", kernel: "lanczos3" })
      .webp(
        keepAlpha
          ? { nearLossless: true, quality: 92, alphaQuality: 100, effort: 3 }
          : { quality: 90, smartSubsample: true, effort: 2 },
      )
      .toBuffer();
    return { status: "ok", body };
  } catch {
    return { status: "invalid" };
  } finally {
    release();
  }
}

async function readMirror(response: Response): Promise<Buffer | null> {
  if (!response.body) return null;
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/webp") ||
      Number(response.headers.get("content-length")) > MAX_MIRROR_BYTES) {
    await response.body.cancel();
    return null;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, total);
      total += value.byteLength;
      if (total > MAX_MIRROR_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

async function resolveAndRender(
  key: string,
  src: string,
  isPlayer: boolean,
  isUpload: boolean,
  width: number,
): Promise<ResolveResult> {
  const keepAlpha = isUpload && /\/(?:tournament|sponsor|team)\//i.test(src);
  const resolvedKey = `${src}@${width <= 128 ? "s" : "b"}`;
  const remembered = resolvedCandidateCache.get(resolvedKey);
  const baseCandidates = isPlayer
    ? width <= 128 && src.includes("/small/")
      ? [src, ...ancestorsOf(src).filter((c) => c !== src)]
      : ancestorsOf(src)
    : [src.replace(/^\/resources\/upload(?=\/)/, "")];
  const candidates = remembered
    ? [remembered, ...baseCandidates.filter((c) => c !== remembered)]
    : baseCandidates;

  const digest = (images as Record<string, string>)[createHash("sha256").update(key).digest("hex")];
  const mirror = digest && "images/v2/" + digest + ".webp";

  if (mirror && process.env.PBA_OFFLINE !== "1") {
    try {
      const res = await fetch("https://xvkasqho3x0ay6es.public.blob.vercel-storage.com/" + mirror, {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(900),
      });
      const body = await readMirror(res);
      if (body) {
        if (createHash("sha256").update(body).digest("hex") === digest &&
            body.toString("ascii", 0, 4) === "RIFF" && body.toString("ascii", 8, 12) === "WEBP") {
          const now = Date.now();
          const entry = { body, contentType: "image/webp", freshUntil: now + RESULT_TTL_MS,
            staleUntil: now + RESULT_TTL_MS + RESULT_STALE_MS };
          storeRendered(key, entry);
          return { status: "ok", rendered: entry };
        }
      }
    } catch {
      // A missing or unavailable mirror falls through to the validated upstream image.
    }
  }

  const tryEncode = async (candidate: string, body: Buffer): Promise<ResolveResult | null> => {
    const encoded = await toWebp(body, width, keepAlpha);
    if (encoded.status === "overloaded") return { status: "overloaded" };
    if (encoded.status !== "ok") return null;
    const now = Date.now();
    const entry: Rendered = {
      freshUntil: now + RESULT_TTL_MS,
      staleUntil: now + RESULT_TTL_MS + RESULT_STALE_MS,
      body: encoded.body,
      contentType: "image/webp",
    };
    if (resolvedCandidateCache.size >= 1500) {
      const oldest = resolvedCandidateCache.keys().next().value;
      if (oldest !== undefined) resolvedCandidateCache.delete(oldest);
    }
    resolvedCandidateCache.set(resolvedKey, candidate);
    storeRendered(key, entry);
    return { status: "ok", rendered: entry };
  };

  // Fast path: check in-RAM binary cache synchronously in priority order.
  for (const candidate of candidates) {
    const warm = peekBinaryCache(`https://pbatour.org/resources/upload${candidate}`);
    if (warm) {
      const encoded = await tryEncode(candidate, warm.body);
      if (encoded) return encoded;
    }
  }

  let sawTransient = false;

  // Most portraits resolve on the first attempt. Only probe alternatives after a miss.
  const fetchCandidate = (candidate: string) =>
    fetchBinaryResult("https://pbatour.org/resources/upload" + candidate);
  const first = await fetchCandidate(candidates[0]);
  if (first.status === "ok") {
    const encoded = await tryEncode(candidates[0], first.asset.body);
    if (encoded) return encoded;
  } else if (first.status === "transient") {
    sawTransient = true;
  }

  const rest = candidates.slice(1);
  const requests = rest.map(candidate => fetchCandidate(candidate).catch(() => ({ status: "transient" as const })));
  for (const [i, candidate] of rest.entries()) {
    const result = await requests[i];
    if (result.status === "transient") {
      sawTransient = true;
      continue;
    }
    if (result.status !== "ok") continue;
    const encoded = await tryEncode(candidate, result.asset.body);
    if (encoded) return encoded;
  }

  if (sawTransient) return { status: "transient" };
  storeNegative(key);
  return { status: "missing" };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (!hasSafeQueryShape(params, { maxEntries: 6, maxKeyLength: 16, maxValueLength: MAX_SRC_LENGTH })) {
    return new NextResponse(null, {
      status: 400,
      headers: { ...SAFE_IMAGE_HEADERS, "Cache-Control": "public, max-age=3600, s-maxage=3600" },
    });
  }
  const src = params.get("src") ?? "";
  const isPlayer = src.length <= MAX_SRC_LENGTH && PLAYER_SRC.test(src);
  const isUpload = !isPlayer && src.length <= MAX_SRC_LENGTH && UPLOAD_SRC.test(src);

  if ((!isPlayer && !isUpload) || hasUnsafeSegments(src)) {
    return new NextResponse(null, {
      status: 400,
      headers: { ...SAFE_IMAGE_HEADERS, "Cache-Control": "public, max-age=3600, s-maxage=3600" },
    });
  }

  const width = snapWidth(params.get("w"));
  const key = `${src}@${width}`;
  const now = Date.now();

  const cached = rendered.get(key);
  if (cached && cached.staleUntil > now) {
    rendered.delete(key);
    rendered.set(key, cached);
    if (cached.freshUntil <= now && !inFlight.has(key)) {
      const bg = resolveAndRender(key, src, isPlayer, isUpload, width).finally(() => {
        inFlight.delete(key);
      });
      inFlight.set(key, bg);
      keepAlive(bg);
    }
    return new NextResponse(new Uint8Array(cached.body), {
      headers: { ...HIT_HEADERS, "Content-Type": cached.contentType },
    });
  }

  const negExp = negativeCache.get(key);
  if (negExp && negExp > now) {
    return new NextResponse(null, {
      status: 404,
      headers: { ...SAFE_IMAGE_HEADERS, "Cache-Control": "public, max-age=60, s-maxage=300" },
    });
  }

  let pending = inFlight.get(key);
  if (!pending) {
    pending = resolveAndRender(key, src, isPlayer, isUpload, width).finally(() => {
      inFlight.delete(key);
    });
    inFlight.set(key, pending);
  }

  const result = await pending;
  if (result.status === "overloaded") {
    return new NextResponse(null, {
      status: 503,
      headers: {
        ...SAFE_IMAGE_HEADERS,
        "Cache-Control": "no-store",
        "Retry-After": "2",
      },
    });
  }
  if (result.status === "transient") {
    return new NextResponse(null, {
      status: 503,
      headers: {
        ...SAFE_IMAGE_HEADERS,
        "Cache-Control": "no-store",
      },
    });
  }
  if (result.status !== "ok") {
    return new NextResponse(null, {
      status: 404,
      headers: {
        ...SAFE_IMAGE_HEADERS,
        "Cache-Control": "public, max-age=30, s-maxage=60",
      },
    });
  }

  return new NextResponse(new Uint8Array(result.rendered.body), {
    headers: { ...HIT_HEADERS, "Content-Type": result.rendered.contentType },
  });
}
