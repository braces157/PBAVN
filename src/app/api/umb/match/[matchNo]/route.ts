import { NextResponse } from "next/server";
import { hasFinalResult } from "@/lib/umb/match-status";
import { getUmbMatchRecord } from "@/lib/umb/service";
import { allowFreshBypass, hasSafeQueryShape } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ matchNo: string }> },
) {
  const { matchNo: rawMatchNo } = await context.params;
  const trimmed = (rawMatchNo ?? "").trim();

  if (!/^\d{1,10}$/.test(trimmed)) {
    return NextResponse.json({ error: "Invalid matchNo parameter" }, { status: 400 });
  }

  const matchNo = Number.parseInt(trimmed, 10);
  if (matchNo <= 0) {
    return NextResponse.json({ error: "Invalid matchNo parameter" }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  if (!hasSafeQueryShape(searchParams, { maxEntries: 4, maxKeyLength: 16, maxValueLength: 32 })) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  const requestedFresh = searchParams.get("fresh") === "1";
  const fresh = requestedFresh && allowFreshBypass(`umb-match:${matchNo}`, 5_000);
  // The upstream read cannot establish finality until after it returns.
  const result = await getUmbMatchRecord(matchNo, { fresh, shortCache: true });

  if (result.reachable && !result.record) {
    return NextResponse.json(
      { reachable: true, record: null, error: "Match record not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": requestedFresh ? "no-store" : "public, max-age=0, s-maxage=60",
        },
      },
    );
  }

  const isCompletedRecord = result.record ? hasFinalResult(result.record.players) : false;

  return NextResponse.json(result, {
    headers: {
      "Cache-Control":
        !requestedFresh && result.reachable && isCompletedRecord
          ? "public, max-age=0, s-maxage=1800, stale-while-revalidate=86400"
          : "no-store",
    },
  });
}
