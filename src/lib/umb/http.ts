import { fetchCachedEntry } from "./response-cache";
import type { UmbFetchOptions } from "./transport";

export {
  assertAllowedUmbUrl,
  isUmbOffline,
  CUESCO_SCORE_ORIGIN,
  CUESCO_TABLES_ORIGIN,
  CUESCO_WEB_ORIGIN,
  SOOP_ORIGIN,
  UMB_ORIGIN,
  type UmbFetchOptions,
} from "./transport";
export { buildUmbCacheKey, computeUmbStaleGraceMs, runWithPersistentCache } from "./response-cache";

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
