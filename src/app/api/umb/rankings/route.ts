import { NextResponse } from "next/server";
import { compactRankings } from "@/app/umb/rankings/rankings-data";
import { getUmbRankings } from "@/lib/umb/service";

export const dynamic = "force-dynamic";

export async function GET() {
  const { reachable, rows } = await getUmbRankings();
  return NextResponse.json(
    { rows: compactRankings(rows) },
    {
      status: rows.length ? 200 : 503,
      headers: {
        "Cache-Control": reachable && rows.length
          ? "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
          : "no-store",
      },
    },
  );
}
