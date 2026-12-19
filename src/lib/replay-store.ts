import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import index from "../../data/replays/index.json" with { type: "json" };
import { database } from "./neon.ts";

type Summary = (typeof index)[keyof typeof index];
const bundled: Record<string, Summary> = index;
const unpack = promisify(gunzip);
const origin = new URL(Object.values(index)[0].url).origin;

export function replayPath(code: string) {
  return /^\d{1,12}$/.test(code) ? bundled[code]?.url ?? null : null;
}

let catalog: { until: number; degraded: boolean; rows: Summary[] } | undefined;
let pending: Promise<Summary[]> | undefined;

async function loadLibrary() {
  const rows = new Map(Object.entries(bundled));
  if (process.env.NEON_LINK && process.env.PBA_OFFLINE !== "1" && process.env.NEXT_PHASE !== "phase-production-build") {
    try {
      const records = await database(1500)`SELECT summary FROM public.pbavn_replays`;
      for (const { summary } of records) {
        const { code, tourCode, digest, url } = summary;
        if (/^\d{1,12}$/.test(code) && /^\d{1,6}$/.test(tourCode) && /^[a-f0-9]{64}$/.test(digest)
          && url === origin + "/replays/" + code + "-" + digest + ".json.gz") rows.set(code, summary);
      }
    } catch {
      catalog = { rows: catalog?.rows ?? [...rows.values()].reverse(), degraded: true, until: Date.now() + 30_000 };
      return catalog.rows;
    }
  }
  const sorted = [...rows.values()].sort((a, b) => Number(b.code) - Number(a.code));
  catalog = { rows: sorted, degraded: false, until: Date.now() + 300_000 };
  return sorted;
}

export async function replayLibrary() {
  if (catalog && catalog.until > Date.now()) return catalog.rows;
  pending ??= loadLibrary().finally(() => { pending = undefined; });
  return pending;
}

export async function findReplay(code: string, strict = false) {
  if (!/^\d{1,12}$/.test(code)) return null;
  const item = (await replayLibrary()).find(item => item.code === code);
  if (!item && strict && catalog?.degraded) throw new Error("Replay catalog unavailable");
  return item ?? null;
}

export async function readReplay(item: Summary) {
  const response = await fetch(item.url, {
    redirect: "error", signal: AbortSignal.timeout(10000), next: { revalidate: 86400 },
  });
  if (!response.ok) throw Error("Replay unavailable");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== item.digest) throw Error("Corrupt replay");
  return unpack(bytes, { maxOutputLength: 8 * 1024 * 1024 });
}
