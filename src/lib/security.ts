/**
 * Shared input-validation and anti-abuse primitives for routes and APIs.
 *
 * Pure and dependency-free so both route handlers and standalone security tests
 * can import it without Next.js runtime coupling.
 */

export const MEM_CODE_RE = /^M\d{1,12}$/;
export const PST_CODE_RE = /^\d{1,12}$/;
export const SEQ_ID_RE = /^[A-Za-z0-9_-]{1,60}$/;

export function isValidMemCode(value: string | null | undefined): value is string {
  return typeof value === "string" && MEM_CODE_RE.test(value);
}

export function isValidPstCode(value: string | null | undefined): value is string {
  return typeof value === "string" && PST_CODE_RE.test(value);
}

export function isValidSeqId(value: string | null | undefined): value is string {
  return typeof value === "string" && SEQ_ID_RE.test(value);
}

/**
 * Reject pathological query strings (excessive parameter count or oversized
 * keys/values) before touching caches, regexes, or upstream APIs.
 */
export function hasSafeQueryShape(
  params: URLSearchParams,
  options: { maxEntries?: number; maxKeyLength?: number; maxValueLength?: number } = {},
): boolean {
  const maxEntries = options.maxEntries ?? 12;
  const maxKeyLength = options.maxKeyLength ?? 32;
  const maxValueLength = options.maxValueLength ?? 256;

  let count = 0;
  for (const [key, value] of params) {
    count += 1;
    if (count > maxEntries || key.length > maxKeyLength || value.length > maxValueLength) {
      return false;
    }
  }
  return true;
}

export const FRESH_COOLDOWN_LIMIT = 500;
const freshCooldowns = new Map<string, number>();

/**
 * Throttle `?fresh=1` cache-bypass requests per logical resource key so an
 * external flood cannot force uncached upstream fetches on every hit while
 * legitimate manual/tab-focus refreshes still work immediately.
 *
 * Unexpired cooldown entries are never evicted under capacity pressure: once
 * the table is full of active entries, new bypass admissions are denied until
 * an existing entry expires.
 */
export function allowFreshBypass(
  key: string,
  cooldownMs = 3_000,
  now = Date.now(),
): boolean {
  const blockedUntil = freshCooldowns.get(key);
  if (blockedUntil !== undefined && blockedUntil > now) {
    return false;
  }

  for (const [k, exp] of freshCooldowns) {
    if (exp <= now) freshCooldowns.delete(k);
  }
  if (freshCooldowns.size >= FRESH_COOLDOWN_LIMIT) {
    return false;
  }

  freshCooldowns.set(key, now + Math.max(cooldownMs, 0));
  return true;
}

/** Test-only helper to reset the in-memory fresh-bypass cooldown table. */
export function resetFreshBypassCooldowns(): void {
  freshCooldowns.clear();
}

export interface ConcurrencyGate {
  tryAcquire(): (() => void) | null;
  activeCount(): number;
}

/**
 * Non-blocking concurrency limiter for CPU/memory-heavy work (e.g. Sharp image
 * transcoding) so bursts fail fast instead of exhausting instance memory.
 */
export function createConcurrencyGate(maxConcurrent: number): ConcurrencyGate {
  let active = 0;
  return {
    tryAcquire() {
      if (active >= maxConcurrent) return null;
      active += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        active = Math.max(0, active - 1);
      };
    },
    activeCount() {
      return active;
    },
  };
}
