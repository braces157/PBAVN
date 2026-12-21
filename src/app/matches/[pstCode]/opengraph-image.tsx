import { ImageResponse } from "next/og";
import { getScorecard } from "@/lib/pba/scoreboard";
import { analyseSet, isSingleGamePointsMatch, matchWinnerSide, summariseMatch } from "@/lib/match";
import { isValidPstCode } from "@/lib/security";

export const revalidate = 300;
export const alt = "PBA Hub — Match Scorecard";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function MatchOpenGraphImage({
  params,
}: {
  params: Promise<{ pstCode: string }>;
}) {
  const { pstCode } = await params;
  if (!isValidPstCode(pstCode)) {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "public, max-age=300, s-maxage=300" },
    });
  }
  const scorecard = await getScorecard(pstCode).catch(() => null);
  const analysed = scorecard ? scorecard.sets.map((s) => analyseSet(s, null)) : [];
  const summary = analysed.length > 0 ? summariseMatch(analysed) : null;
  const nameA = analysed[0]?.sides[0]?.name ?? "Player 1";
  const nameB = analysed[0]?.sides[1]?.name ?? "Player 2";
  const pointsFormat = isSingleGamePointsMatch(analysed);
  const setsA = summary?.setsWon[0] ?? 0;
  const setsB = summary?.setsWon[1] ?? 0;
  const winnerSide = summary ? matchWinnerSide(summary) : null;
  const scoreA = pointsFormat ? (summary?.totalPoints[0] ?? 0) : setsA;
  const scoreB = pointsFormat ? (summary?.totalPoints[1] ?? 0) : setsB;
  const setLine = pointsFormat
    ? `${analysed[0]?.target ?? 25} pts format · ${summary?.totalInnings[0] ?? 0} innings`
    : [
        ...analysed.map((s) => `${s.sides[0]?.points ?? 0}–${s.sides[1]?.points ?? 0}`),
        ...(summary?.shootoutWinner !== null && summary?.shootoutWinner !== undefined ? ["SO"] : []),
      ].join("   ·   ");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#09090b",
          color: "#fafafa",
          padding: "56px 64px",
          borderTop: "10px solid #2563eb",
          borderBottom: "8px solid #f59e0b",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: "30px", fontWeight: 900, letterSpacing: "-0.02em" }}>
            PBA<span style={{ color: "#60a5fa", marginLeft: "4px" }}>HUB</span>
          </span>
          <span style={{ fontSize: "18px", color: "#a1a1aa", fontWeight: 700, letterSpacing: "0.08em" }}>
            MATCH SCORECARD · #{pstCode}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "32px",
            backgroundColor: "#111114",
            border: "1px solid #27272a",
            borderRadius: "18px",
            padding: "42px 48px",
          }}
        >
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "8px" }}>
            <span style={{ fontSize: "42px", fontWeight: 800, lineHeight: 1.1 }}>{nameA}</span>
            {summary?.average[0] != null && (
              <span style={{ fontSize: "20px", color: "#a1a1aa" }}>
                AVG {summary.average[0].toFixed(3)}
              </span>
            )}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "18px",
              fontSize: "76px",
              fontWeight: 900,
            }}
          >
            <span style={{ color: winnerSide === 0 || (winnerSide === null && scoreA > scoreB) ? "#f59e0b" : "#fafafa" }}>{scoreA}</span>
            <span style={{ color: "#52525b" }}>–</span>
            <span style={{ color: winnerSide === 1 || (winnerSide === null && scoreB > scoreA) ? "#f59e0b" : "#fafafa" }}>{scoreB}</span>
          </div>

          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "8px", textAlign: "right" }}>
            <span style={{ fontSize: "42px", fontWeight: 800, lineHeight: 1.1 }}>{nameB}</span>
            {summary?.average[1] != null && (
              <span style={{ fontSize: "20px", color: "#a1a1aa" }}>
                AVG {summary.average[1].toFixed(3)}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "20px", color: "#a1a1aa", fontWeight: 600 }}>
          <span>{setLine || "Turn-by-turn inning scorecard"}</span>
          <span style={{ color: "#60a5fa" }}>pba-hub</span>
        </div>
      </div>
    ),
    size,
  );
}
