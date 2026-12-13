import { NextResponse } from "next/server";
import { getLiveFeed } from "@/lib/pba/live";
import { allowFreshBypass, hasSafeQueryShape } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (!hasSafeQueryShape(searchParams, { maxEntries: 4, maxKeyLength: 16, maxValueLength: 32 })) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  const tourCode = searchParams.get("tour")?.trim() ?? "";
  const requestedFresh = searchParams.get("fresh") === "1";

  if (tourCode && !/^\d{1,6}$/.test(tourCode)) {
    return NextResponse.json({ error: "Invalid tour parameter" }, { status: 400 });
  }

  const fresh = requestedFresh && allowFreshBypass(`pba-live:${tourCode || "all"}`, 3_000);
  const feed = await getLiveFeed(tourCode, { fresh });

  return NextResponse.json(feed, {
    headers:
      !requestedFresh && feed.reachable
        ? {
            "Cache-Control": "no-cache, no-store, max-age=0, must-revalidate",
            "CDN-Cache-Control": "public, s-maxage=5",
            "Vercel-CDN-Cache-Control": "public, s-maxage=5",
          }
        : {
            "Cache-Control": "no-store",
          },
  });
}
