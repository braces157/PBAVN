import { NextResponse } from "next/server";
import { getRequestFailures, trackFailures } from "@/lib/pba/failures";
import { IN_PLAY, getScorecard, getSetInnings } from "@/lib/pba/scoreboard";
import { analyseSet, compareTotals } from "@/lib/match";
import { allowFreshBypass, hasSafeQueryShape, isValidPstCode } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  if (!hasSafeQueryShape(searchParams, { maxEntries: 6, maxKeyLength: 16, maxValueLength: 32 })) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  const pstCode = (searchParams.get("pstCode") ?? "").trim();
  const requestedFresh = searchParams.get("fresh") === "1";
  const requestedSetParam = searchParams.get("set");
  if (requestedSetParam !== null &&
      (!/^[1-9]\d?$/.test(requestedSetParam) || searchParams.getAll("set").length !== 1)) {
    return NextResponse.json({ error: "Invalid set" }, { status: 400 });
  }
  const requestedSet = requestedSetParam === null ? null : Number(requestedSetParam);

  if (!isValidPstCode(pstCode)) {
    return NextResponse.json({ error: "Invalid match code" }, { status: 400 });
  }

  const fresh = requestedFresh && allowFreshBypass(`pba-detail:${pstCode}`, 5_000);
  return trackFailures(async () => {
    const detail = await readDetail(pstCode, requestedSet, fresh ? 0 : IN_PLAY);
    return NextResponse.json(detail, {
      headers: {
        "Cache-Control": requestedFresh || getRequestFailures().length
          ? "no-store"
          : "public, max-age=0, s-maxage=8, must-revalidate",
      },
    });
  });
}

async function readDetail(pstCode: string, requestedSet: number | null, ttl: number) {
  const scorecard = await getScorecard(pstCode, ttl);
  const sets = scorecard.sets;
  const latestSet = sets.at(-1) ?? null;

  let chosenSet =
    requestedSet !== null ? sets.find((s) => s.setNo === requestedSet) ?? latestSet : latestSet;
  let innings = chosenSet?.pcgmCode
    ? await getSetInnings(chosenSet.pcgmCode, ttl)
    : { players: [], breaker: null, rows: [] };

  // When the live set just opened (no completed inning sheet yet), fall back to the
  // most recent prior set that has published turn-by-turn innings so charts stay populated.
  if (requestedSet === null && innings.rows.length === 0 && sets.length > 1) {
    for (let i = sets.length - 2; i >= 0; i -= 1) {
      const candidate = sets[i];
      if (!candidate?.pcgmCode) continue;
      const candidateInnings = await getSetInnings(candidate.pcgmCode, ttl);
      if (candidateInnings.rows.length > 0) {
        chosenSet = candidate;
        innings = candidateInnings;
        break;
      }
    }
  }

  const analysed = chosenSet ? analyseSet(chosenSet, innings.rows.length > 0 ? innings : null) : null;

  return {
    pstCode,
    sets,
    totals: compareTotals(scorecard.totals),
    latestSetNo: latestSet?.setNo ?? 0,
    displaySetNo: chosenSet?.setNo ?? 0,
    latestTarget: analysed?.target ?? null,
    innings,
  };
}
