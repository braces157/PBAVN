import { NextResponse } from "next/server";
import { getUmbLiveFeed, toUmbLivePollResponse } from "@/lib/umb/service";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const fresh = searchParams.get("fresh") === "1";
  const pollMode = searchParams.get("mode") === "poll";

  const feed = await getUmbLiveFeed({
    fresh,
    includeSchedule: !pollMode,
  });

  const payload = pollMode ? toUmbLivePollResponse(feed) : feed;

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control":
        !fresh && feed.reachable
          ? "public, max-age=0, s-maxage=5, must-revalidate"
          : "no-store",
    },
  });
}
