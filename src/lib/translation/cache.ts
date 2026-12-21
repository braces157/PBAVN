import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { hasKorean, validEnglish } from "./html.ts";

const TRANSLATE_TTL_SECONDS = 604_800;
const MEMORY_CACHE_LIMIT = 2000;

const memoryCache = new Map<string, { value: string; expires: number }>();
const inFlight = new Map<string, Promise<string>>();

export function cacheKey(prefix: string, input: string): string {
  return `${prefix}:${createHash("sha256").update(input).digest("hex").slice(0, 24)}`;
}

export function readMemory(key: string): string | undefined {
  const hit = memoryCache.get(key);
  if (!hit) return undefined;
  if (hit.expires <= Date.now()) {
    memoryCache.delete(key);
    return undefined;
  }
  memoryCache.delete(key);
  memoryCache.set(key, hit);
  return hit.value;
}

export function writeMemory(key: string, value: string): void {
  while (memoryCache.size >= MEMORY_CACHE_LIMIT) {
    const oldest = memoryCache.keys().next().value;
    if (oldest === undefined) break;
    memoryCache.delete(oldest);
  }
  memoryCache.set(key, {
    value,
    expires: Date.now() + TRANSLATE_TTL_SECONDS * 1000,
  });
}

export async function sharedTranslation<T>(key: string, load: () => Promise<T>) {
  if (!process.env.NEON_LINK || process.env.NEXT_PHASE === "phase-production-build") return load();
  const { loadFeed } = await import("../feed-cache.ts");
  const { defer } = await import("../background.ts");
  const result = await loadFeed("translation", "v4:" + key, TRANSLATE_TTL_SECONDS, load, defer);
  return result.value;
}

/** Coalesce identical calls and fall back to the original input on failure. */
export function cachedTranslator(kind: "txt" | "html", load: (input: string) => Promise<string>) {
  const id = kind === "txt" ? "pba-translate-ko-en-v4" : "pba-translate-html-v4";
  const cached = unstable_cache(load, [id], { revalidate: TRANSLATE_TTL_SECONDS });

  return async (input: string): Promise<string> => {
    if (!hasKorean(input) || process.env.PBA_OFFLINE === "1") return input;

    const key = cacheKey(kind, input);
    const hot = readMemory(key);
    if (hot !== undefined) return hot;
    const pending = inFlight.get(key);
    if (pending) return pending;

    const request = sharedTranslation(key, () => cached(input))
      .then(out => {
        if (kind === "txt" && !validEnglish(out)) return input;
        writeMemory(key, out);
        return out;
      })
      .catch(() => input)
      .finally(() => inFlight.delete(key));
    inFlight.set(key, request);
    return request;
  };
}
