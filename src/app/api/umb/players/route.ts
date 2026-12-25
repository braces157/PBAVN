import { NextResponse } from "next/server";
import { compactPlayers } from "@/app/umb/players/players-data";
import { getUmbPlayers } from "@/lib/umb/service";

export const dynamic = "force-dynamic";

export async function GET() {
  const { reachable, players } = await getUmbPlayers();
  return NextResponse.json(
    { rows: compactPlayers(players) },
    {
      status: players.length ? 200 : 503,
      headers: {
        "Cache-Control": reachable && players.length
          ? "public, max-age=300, s-maxage=900, stale-while-revalidate=86400"
          : "no-store",
      },
    },
  );
}
