import { keepAlive } from "@/lib/background";
import type { PhotoRequest } from "./photo-policy";
import { renderPhoto, type RenderResult } from "./photo-render";

const RESULT_CACHE_LIMIT = 800;
const RESULT_CACHE_MAX_BYTES = 48 * 1024 * 1024;
const RESULT_TTL_MS = 6 * 60 * 60 * 1000;
const RESULT_STALE_MS = 24 * 60 * 60 * 1000;
const NEGATIVE_TTL_MS = 5 * 60 * 1000;

interface Rendered {
  freshUntil: number;
  staleUntil: number;
  body: Buffer;
}

type PhotoResult = RenderResult | { status: "cached-miss" };

const rendered = new Map<string, Rendered>();
let renderedBytes = 0;
const negativeCache = new Map<string, number>();
const resolvedCandidateCache = new Map<string, string>();
const inFlight = new Map<string, Promise<RenderResult>>();

function reserveSlot<T>(map: Map<string, T>, limit: number): void {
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
  for (const [k, expires] of negativeCache) {
    if (expires <= now) negativeCache.delete(k);
  }
  reserveSlot(negativeCache, 1200);
  negativeCache.set(key, now + NEGATIVE_TTL_MS);
}

function refresh(photo: PhotoRequest): Promise<RenderResult> {
  const { key, candidateKey } = photo;
  const existing = inFlight.get(key);
  if (existing) return existing;

  const pending = renderPhoto(photo, resolvedCandidateCache.get(candidateKey))
    .then((result) => {
      if (result.status === "missing") storeNegative(key);
      if (result.status !== "ok") return result;

      const now = Date.now();
      storeRendered(key, {
        body: result.body,
        freshUntil: now + RESULT_TTL_MS,
        staleUntil: now + RESULT_TTL_MS + RESULT_STALE_MS,
      });
      negativeCache.delete(key);
      if (result.candidate) {
        reserveSlot(resolvedCandidateCache, 1500);
        resolvedCandidateCache.set(candidateKey, result.candidate);
      }
      return result;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, pending);
  return pending;
}

export async function getPhoto(photo: PhotoRequest): Promise<PhotoResult> {
  const { key } = photo;
  const now = Date.now();
  const cached = rendered.get(key);
  if (cached && cached.staleUntil > now) {
    rendered.delete(key);
    rendered.set(key, cached);
    if (cached.freshUntil <= now && !inFlight.has(key)) keepAlive(refresh(photo));
    return { status: "ok", body: cached.body };
  }
  if ((negativeCache.get(key) ?? 0) > now) return { status: "cached-miss" };
  return refresh(photo);
}
