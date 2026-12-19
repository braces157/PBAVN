import { timingSafeEqual } from "node:crypto";
import { pruneFeeds } from "@/lib/feed-cache";
import { syncSports } from "@/lib/pba/sports-sync";
import { refreshDirectory } from "@/lib/pba/api";

export const maxDuration = 60;

export async function POST(request: Request) {
  const secret = process.env.PBAVN_SYNC_SECRET?.trim();
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return new Response(null, { status: 401 });
  }
  const [sports, directory, cleanup] = await Promise.allSettled([
    syncSports(), refreshDirectory(), pruneFeeds(),
  ]);
  const retry = { status: "retry" };
  const jobs = {
    sports: sports.status === "fulfilled" ? sports.value : retry,
    directory: directory.status === "fulfilled" ? { status: directory.value ? "published" : "skipped" } : retry,
    cleanup: cleanup.status === "fulfilled" ? cleanup.value : retry,
  };
  return Response.json(jobs, {
    status: Object.values(jobs).some(job => job.status === "retry") ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
