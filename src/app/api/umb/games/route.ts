import { NextResponse } from "next/server";
import { getUmbTournamentMatches, getUmbTournaments } from "@/lib/umb/service";
import { allowFreshBypass, hasSafeQueryShape } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (!hasSafeQueryShape(searchParams, { maxEntries: 4, maxKeyLength: 16, maxValueLength: 32 })) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  const gameNoParam = searchParams.get("gameNo");
  const requestedFresh = searchParams.get("fresh") === "1";

  if (gameNoParam !== null) {
    if (!/^\d{1,8}$/.test(gameNoParam) || Number(gameNoParam) <= 0) {
      return NextResponse.json({ error: "Invalid gameNo parameter" }, { status: 400 });
    }
    const gameNo = Number(gameNoParam);
    const fresh = requestedFresh && allowFreshBypass(`umb-game:${gameNo}`, 5_000);
    const data = await getUmbTournamentMatches(gameNo, { fresh });
    const finished = data.tournament?.status.toUpperCase() === "FINISHED";
    return NextResponse.json(data, {
      headers: {
        "Cache-Control":
          !requestedFresh && data.reachable && finished
            ? "public, max-age=0, s-maxage=300, stale-while-revalidate=3600"
            : "no-store",
      },
    });
  }

  const statusFilter = searchParams.get("status")?.trim().toUpperCase() ?? "";
  const fresh = requestedFresh && allowFreshBypass("umb-catalog", 5_000);
  const data = await getUmbTournaments({ fresh });
  const tournaments =
    statusFilter === "PLAYING" || statusFilter === "FINISHED"
      ? data.tournaments.filter((t) => t.status.toUpperCase() === statusFilter)
      : data.tournaments;

  return NextResponse.json(
    { reachable: data.reachable, tournaments },
    {
      headers: {
        "Cache-Control": !requestedFresh && data.reachable
          ? "public, max-age=0, s-maxage=120, stale-while-revalidate=300"
          : "no-store",
      },
    },
  );
}
