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

import { NextResponse } from "next/server";
import { fetchBinary, peekBinaryCache } from "@/lib/pba/http";

export const runtime = "nodejs";

const PLAYER_SRC = /^\/players\/[\w-]+\/(?:small|big)\/[\w.\-]+\.(?:jpe?g|png|webp|gif)$/i;
const UPLOAD_SRC =
  /^\/(?:resources\/upload\/)?(?:tournament|board|sponsor|team|banner|media)\/[\w./-]+\.(?:png|jpe?g|webp|gif)$/i;

/** Snap requested widths to a small allowlist to prevent cache-key explosion. */
const ALLOWED_WIDTHS = [64, 128, 256, 384, 512, 768, 1200, 1600] as const;

const RESULT_CACHE_LIMIT = 800;
const RESULT_TTL_MS = 6 * 60 * 60 * 1000;
const RESULT_STALE_MS = 24 * 60 * 60 * 1000;
const NEGATIVE_TTL_MS = 60 * 1000;
const MAX_INPUT_PIXELS = 25_000_000;

interface Rendered {
  freshUntil: number;
  staleUntil: number;
  body: Buffer;
  contentType: string;
}

const rendered = new Map<string, Rendered>();
const negativeCache = new Map<string, number>();
const resolvedCandidateCache = new Map<string, string>();
const inFlight = new Map<string, Promise<Rendered | null>>();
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
  evict(rendered, RESULT_CACHE_LIMIT, (v) => v.staleUntil <= now);
  rendered.set(key, entry);
}

function storeNegative(key: string): void {
  const now = Date.now();
  evict(negativeCache, 400, (exp) => exp <= now);
  negativeCache.set(key, now + NEGATIVE_TTL_MS);
}

const SAFE_IMAGE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
};

const HIT_HEADERS = {
  ...SAFE_IMAGE_HEADERS,
  "Cache-Control": "public, max-age=604800, stale-while-revalidate=2592000",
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

async function toWebp(input: Buffer, width: number, keepAlpha = false): Promise<Buffer | null> {
  try {
    const { default: sharp } = await getSharp();
    return await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width, withoutEnlargement: true, fit: "inside", kernel: "lanczos3" })
      .webp(
        keepAlpha
          ? { nearLossless: true, quality: 92, alphaQuality: 100, effort: 3 }
          : { quality: 90, smartSubsample: true, effort: 2 },
      )
      .toBuffer();
  } catch {
    return null;
  }
}

async function resolveAndRender(
  key: string,
  src: string,
  isPlayer: boolean,
  isUpload: boolean,
  width: number,
): Promise<Rendered | null> {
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

  const tryEncode = async (candidate: string, body: Buffer): Promise<Rendered | null> => {
    const webp = await toWebp(body, width, keepAlpha);
    if (!webp) return null;
    const now = Date.now();
    const entry: Rendered = {
      freshUntil: now + RESULT_TTL_MS,
      staleUntil: now + RESULT_TTL_MS + RESULT_STALE_MS,
      body: webp,
      contentType: "image/webp",
    };
    if (resolvedCandidateCache.size >= 1500) {
      const oldest = resolvedCandidateCache.keys().next().value;
      if (oldest !== undefined) resolvedCandidateCache.delete(oldest);
    }
    resolvedCandidateCache.set(resolvedKey, candidate);
    storeRendered(key, entry);
    return entry;
  };

  // Fast path: check in-RAM binary cache synchronously in priority order.
  for (const candidate of candidates) {
    const warm = peekBinaryCache(`https://pbatour.org/resources/upload${candidate}`);
    if (warm) {
      const entry = await tryEncode(candidate, warm.body);
      if (entry) return entry;
    }
  }

  // Remembered winner or single candidate: single direct fetch before fanning out.
  if (remembered || candidates.length === 1) {
    const first = candidates[0];
    const asset = await fetchBinary(`https://pbatour.org/resources/upload${first}`);
    if (asset) {
      const entry = await tryEncode(first, asset.body);
      if (entry) return entry;
    }
    if (candidates.length === 1) {
      storeNegative(key);
      return null;
    }
  }

  // Probe remaining portrait candidates in parallel and pick highest-priority hit.
  const rest = remembered ? candidates.slice(1) : candidates;
  const fetched = await Promise.all(
    rest.map(async (candidate) => ({
      candidate,
      asset: await fetchBinary(`https://pbatour.org/resources/upload${candidate}`),
    })),
  );
  for (const { candidate, asset } of fetched) {
    if (!asset) continue;
    const entry = await tryEncode(candidate, asset.body);
    if (entry) return entry;
  }

  storeNegative(key);
  return null;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const src = params.get("src") ?? "";
  const isPlayer = PLAYER_SRC.test(src);
  const isUpload = !isPlayer && UPLOAD_SRC.test(src);

  if ((!isPlayer && !isUpload) || hasUnsafeSegments(src)) {
    return new NextResponse(null, {
      status: 400,
      headers: { ...SAFE_IMAGE_HEADERS, "Cache-Control": "public, max-age=3600" },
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
    }
    return new NextResponse(new Uint8Array(cached.body), {
      headers: { ...HIT_HEADERS, "Content-Type": cached.contentType },
    });
  }

  const negExp = negativeCache.get(key);
  if (negExp && negExp > now) {
    return new NextResponse(null, {
      status: 404,
      headers: { ...SAFE_IMAGE_HEADERS, "Cache-Control": "public, max-age=60" },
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
  if (!result) {
    return new NextResponse(null, {
      status: 503,
      headers: { ...SAFE_IMAGE_HEADERS, "Cache-Control": "no-store" },
    });
  }

  return new NextResponse(new Uint8Array(result.body), {
    headers: { ...HIT_HEADERS, "Content-Type": result.contentType },
  });
}
