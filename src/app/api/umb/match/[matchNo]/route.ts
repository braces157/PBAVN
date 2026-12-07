import { NextResponse } from "next/server";
import { getUmbMatchRecord } from "@/lib/umb/service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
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

  const result = await getUmbMatchRecord(matchNo);

  if (result.reachable && !result.record) {
    return NextResponse.json(
      { reachable: true, record: null, error: "Match record not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "public, max-age=0, s-maxage=60",
        },
      },
    );
  }

  return NextResponse.json(result, {
    headers: {
      "Cache-Control":
        result.reachable && result.record
          ? "public, max-age=0, s-maxage=1800, stale-while-revalidate=86400"
          : "no-store",
    },
  });
}
