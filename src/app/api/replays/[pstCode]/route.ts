import { vodIndex } from "@/lib/replay";
import { findReplay, readReplay } from "@/lib/replay-store";
import { isValidPstCode } from "@/lib/security";

export const revalidate = 3600;

const MAX_CACHE_ENTRIES = 64;
const vodCache = new Map<string, string>();
const pending = new Map<string, Promise<string>>();

async function getVodPayload(key: string, entry: NonNullable<Awaited<ReturnType<typeof findReplay>>>, compact: boolean) {
  const cached = vodCache.get(key);
  if (cached) {
    // Refresh insertion order for simple LRU-like eviction.
    vodCache.delete(key);
    vodCache.set(key, cached);
    return cached;
  }
  const existing = pending.get(key);
  if (existing) return existing;

  const task = readReplay(entry)
    .then((bytes) => {
      const full = JSON.parse(bytes.toString("utf8"));
      const payload = JSON.stringify(compact ? vodIndex(full) : full);
      if (vodCache.size >= MAX_CACHE_ENTRIES) {
        const oldest = vodCache.keys().next().value;
        if (oldest !== undefined) vodCache.delete(oldest);
      }
      vodCache.set(key, payload);
      return payload;
    })
    .finally(() => {
      pending.delete(key);
    });
  pending.set(key, task);
  return task;
}

export async function GET(request: Request, { params }: { params: Promise<{ pstCode: string }> }) {
  try {
    const { pstCode } = await params;
    if (!isValidPstCode(pstCode)) return new Response(null, { status: 400 });
    const entry = await findReplay(pstCode, true);
    if (!entry) return new Response(null, { status: 404 });
    const compact = new URL(request.url).searchParams.get("compact") === "1";

    const etag = `"${entry.digest}-${compact ? "compact" : "full"}"`;
    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800",
      ETag: etag,
    };

    const ifNoneMatch = request.headers.get("if-none-match");
    if (ifNoneMatch?.trim() === "*" ||
        ifNoneMatch?.split(",").some((tag) => tag.trim().replace(/^W\//, "") === etag)) {
      return new Response(null, { status: 304, headers });
    }

    const payload = await getVodPayload(`${entry.code}:${entry.digest}:${compact ? "compact" : "full"}`, entry, compact);
    return new Response(payload, { headers });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
