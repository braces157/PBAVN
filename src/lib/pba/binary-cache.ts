import { detectRasterMime } from "./response-codec";
import { evictLru } from "./text-cache";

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

export async function cachedBinary(
  url: string,
  ttlSeconds: number,
  load: () => Promise<{ status: number; body: Buffer }>,
): Promise<BinaryFetchResult> {
  const cached = peekBinaryCache(url);
  if (cached) return { status: "ok", asset: cached };

  let pending = binaryInFlight.get(url);
  if (!pending) {
    pending = (async (): Promise<BinaryFetchResult> => {
      try {
        const result = await load();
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
        storeBinary(url, asset, ttlSeconds);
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
