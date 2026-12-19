import { timingSafeEqual } from "node:crypto";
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
  try {
    const [sports, directory] = await Promise.all([syncSports(), refreshDirectory()]);
    return Response.json({ sports, directory }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Sync unavailable" }, { status: 503 });
  }
}
