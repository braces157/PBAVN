import { createHash } from "node:crypto";
import images from "../../../../data/images.json";
import { fetchBinaryResult, peekBinaryCache } from "@/lib/pba/http";
import { detectRasterMime } from "@/lib/pba/response-codec";
import { createConcurrencyGate } from "@/lib/security";
import { photoCandidates, type PhotoRequest } from "./photo-policy";

const MAX_INPUT_PIXELS = 16_000_000;
// Match the PBA raster transport, including responses without a reliable length.
const MAX_MIRROR_BYTES = 15 * 1024 * 1024;
const encodeGate = createConcurrencyGate(6);

type EncodeResult =
  | { status: "ok"; body: Buffer }
  | { status: "overloaded" }
  | { status: "invalid" };

export type RenderResult =
  | { status: "ok"; body: Buffer; candidate?: string }
  | { status: "overloaded" | "transient" | "missing" };

let sharpLoader: Promise<typeof import("sharp")> | null = null;

function getSharp() {
  return (sharpLoader ??= import("sharp"));
}

const WEBP = {
  // Flat crests and sponsor marks: near-lossless keeps their edges.
  art: { nearLossless: true, quality: 92, alphaQuality: 100, effort: 3 },
  // Photographs: q82 is visually the same as q90 at about two thirds of the bytes.
  photo: { quality: 82, smartSubsample: true, effort: 4 },
  // UMB portraits and logos, many with transparent backgrounds.
  remote: { quality: 85, alphaQuality: 100, smartSubsample: true, effort: 4 },
} as const;

async function toWebp(input: Buffer, width: number, kind: keyof typeof WEBP): Promise<EncodeResult> {
  const release = encodeGate.tryAcquire();
  if (!release) return { status: "overloaded" };
  try {
    const { default: sharp } = await getSharp();
    // `pages: 1` prevents multi-frame animated GIF decompression bombs.
    const body = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, pages: 1 })
      .rotate()
      .resize({ width, withoutEnlargement: true, fit: "inside", kernel: "lanczos3" })
      .webp(WEBP[kind])
      .toBuffer();
    return { status: "ok", body };
  } catch {
    return { status: "invalid" };
  } finally {
    release();
  }
}

/** The whole body, or null once it grows past the size limit. */
async function readCapped(body: ReadableStream<Uint8Array>): Promise<Buffer | null> {
  const reader = body.getReader();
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

async function readMirror(response: Response): Promise<Buffer | null> {
  if (!response.body) return null;
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/webp") ||
      Number(response.headers.get("content-length")) > MAX_MIRROR_BYTES) {
    await response.body.cancel();
    return null;
  }
  return readCapped(response.body);
}

/** UMB partner artwork. The route has already matched the URL against the host allowlist. */
async function fetchRemote(url: string): Promise<{ status: "ok"; body: Buffer } | { status: "missing" | "transient" }> {
  if (process.env.PBA_OFFLINE === "1") return { status: "transient" };
  try {
    const response = await fetch(url, {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8_000),
    });
    const oversized = Number(response.headers.get("content-length")) > MAX_MIRROR_BYTES;
    if (!response.ok || !response.body || oversized) {
      await response.body?.cancel();
      return { status: oversized || [400, 403, 404, 410].includes(response.status) ? "missing" : "transient" };
    }
    const body = await readCapped(response.body);
    // Magic bytes only: SVG or HTML never reaches the decoder.
    return body && detectRasterMime(body) ? { status: "ok", body } : { status: "missing" };
  } catch {
    return { status: "transient" };
  }
}

async function fetchMirror(key: string): Promise<Buffer | null> {
  const digest = (images as Record<string, string>)[createHash("sha256").update(key).digest("hex")];
  const mirror = digest && "images/v2/" + digest + ".webp";

  if (!mirror || process.env.PBA_OFFLINE === "1") return null;

  try {
    const res = await fetch("https://xvkasqho3x0ay6es.public.blob.vercel-storage.com/" + mirror, {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(900),
    });
    const body = await readMirror(res);
    if (body && body.toString("ascii", 0, 4) === "RIFF" && body.toString("ascii", 8, 12) === "WEBP" &&
        createHash("sha256").update(body).digest("hex") === digest) {
      return body;
    }
  } catch {
    // A missing or unavailable mirror falls through to the validated upstream image.
  }
  return null;
}

export async function renderPhoto(photo: PhotoRequest, remembered?: string): Promise<RenderResult> {
  const mirror = await fetchMirror(photo.key);
  if (mirror) return { status: "ok", body: mirror };

  const { src, width, isPlayer } = photo;
  if (photo.isRemote) {
    const source = await fetchRemote(src);
    if (source.status !== "ok") return source;
    const encoded = await toWebp(source.body, width, "remote");
    if (encoded.status === "ok") return { status: "ok", body: encoded.body };
    return { status: encoded.status === "overloaded" ? "overloaded" : "missing" };
  }

  const kind = !isPlayer && /\/(?:tournament|sponsor|team)\//i.test(src) ? "art" : "photo";
  const candidates = photoCandidates(photo, remembered);
  const tryEncode = async (candidate: string, body: Buffer): Promise<RenderResult | null> => {
    const encoded = await toWebp(body, width, kind);
    if (encoded.status === "overloaded") return { status: "overloaded" };
    if (encoded.status !== "ok") return null;
    return { status: "ok", body: encoded.body, candidate };
  };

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

  return { status: sawTransient ? "transient" : "missing" };
}
