import { NextResponse } from "next/server";
import { getUmbTournamentMatches, getUmbTournaments } from "@/lib/umb/service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const gameNoParam = searchParams.get("gameNo")?.trim() ?? "";

  const fresh = searchParams.get("fresh") === "1";

  if (gameNoParam) {
    if (!/^\d{1,8}$/.test(gameNoParam)) {
      return NextResponse.json({ error: "Invalid gameNo parameter" }, { status: 400 });
    }
    const gameNo = Number.parseInt(gameNoParam, 10);
    const data = await getUmbTournamentMatches(gameNo, { fresh });
    const isPlaying = data.tournament?.status.toUpperCase() === "PLAYING";
    return NextResponse.json(data, {
      headers: {
        "Cache-Control":
          !fresh && data.reachable && !isPlaying
            ? "public, max-age=0, s-maxage=300, stale-while-revalidate=3600"
            : "no-store",
      },
    });
  }

  const statusFilter = searchParams.get("status")?.trim().toUpperCase() ?? "";
  const data = await getUmbTournaments();
  const tournaments =
    statusFilter === "PLAYING" || statusFilter === "FINISHED"
      ? data.tournaments.filter((t) => t.status.toUpperCase() === statusFilter)
      : data.tournaments;

  return NextResponse.json(
    { reachable: data.reachable, tournaments },
    {
      headers: {
        "Cache-Control": data.reachable
          ? "public, max-age=0, s-maxage=120, stale-while-revalidate=300"
          : "no-store",
      },
    },
  );
}
