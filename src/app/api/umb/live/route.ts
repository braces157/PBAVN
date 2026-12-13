import { NextResponse } from "next/server";
import { getUmbLiveFeed, toUmbLivePollResponse } from "@/lib/umb/service";
import { allowFreshBypass, hasSafeQueryShape } from "@/lib/security";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (!hasSafeQueryShape(searchParams, { maxEntries: 4, maxKeyLength: 16, maxValueLength: 32 })) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  const requestedFresh = searchParams.get("fresh") === "1";
  const pollMode = searchParams.get("mode") === "poll";
  const fresh = requestedFresh && allowFreshBypass(`umb-live:${pollMode ? "poll" : "full"}`, 3_000);

  const feed = await getUmbLiveFeed({
    fresh,
    includeSchedule: !pollMode,
  });

  const payload = pollMode ? toUmbLivePollResponse(feed) : feed;

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control":
        !requestedFresh && feed.reachable
          ? "public, max-age=0, s-maxage=5, must-revalidate"
          : "no-store",
    },
  });
}
