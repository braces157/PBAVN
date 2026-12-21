import { ImageResponse } from "next/og";
import { getRequestFailures, trackFailures } from "@/lib/pba/failures";
import { getPlayerCached } from "@/lib/pba/service";
import { leagueByCode, normalizePlayer, winRate } from "@/lib/normalize";
import { isValidMemCode } from "@/lib/security";

export const revalidate = 3600;
export const alt = "PBA Hub — Player Profile";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Satori bundles a Latin-only fallback font; keep OG labels strictly Latin so no tofu boxes appear. */
function latinOnly(value: string | null | undefined, fallback: string): string {
  const cleaned = (value ?? "").replace(/[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/g, "").replace(/\s+/g, " ").trim();
  return cleaned || fallback;
}

export default async function PlayerOpenGraphImage({
  params,
}: {
  params: Promise<{ memCode: string }>;
}) {
  const { memCode } = await params;
  if (!isValidMemCode(memCode)) {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "public, max-age=300, s-maxage=300" },
    });
  }
  const { raw, failed } = await trackFailures(async () => {
    try {
      const player = await getPlayerCached(memCode);
      return { raw: player, failed: getRequestFailures().length > 0 };
    } catch {
      return { raw: null, failed: true };
    }
  });
  if (!raw) {
    if (failed) {
      return new Response(null, {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
    });
  }
  const player = normalizePlayer(raw);
  const displayName = latinOnly(player?.name, "PBA Player Profile");
  const league = latinOnly(player ? leagueByCode(player.league).name : "PBA Tour", "PBA Tour");
  const division = player?.gender === "F" ? "Women's 3-Cushion" : "Men's 3-Cushion";
  const matchCount = player.wins + player.losses + player.draws;
  const rate = matchCount > 0 ? winRate(player) : null;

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
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "30px", fontWeight: 900, letterSpacing: "-0.02em" }}>
              PBA<span style={{ color: "#60a5fa", marginLeft: "4px" }}>HUB</span>
            </span>
            <span style={{ fontSize: "18px", color: "#a1a1aa", marginLeft: "8px" }}>
              · {league}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {player && player.prizeRank > 0 && (
              <span
                style={{
                  fontSize: "20px",
                  fontWeight: 700,
                  padding: "6px 16px",
                  borderRadius: "8px",
                  backgroundColor: "#27272a",
                  border: "1px solid #3f3f46",
                  color: "#fbbf24",
                }}
              >
                Rank #{player.prizeRank}
              </span>
            )}
            {player?.nation && player.nation !== "—" && (
              <span
                style={{
                  fontSize: "20px",
                  fontWeight: 700,
                  padding: "6px 16px",
                  borderRadius: "8px",
                  backgroundColor: "#18181b",
                  border: "1px solid #27272a",
                  color: "#e4e4e7",
                }}
              >
                {latinOnly(player.nation, "")}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ fontSize: "68px", fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.025em" }}>
            {displayName}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "14px", fontSize: "24px", color: "#a1a1aa", fontWeight: 600 }}>
            <span>{division}</span>
            {player?.code && (
              <>
                <span style={{ color: "#52525b" }}>·</span>
                <span>ID {latinOnly(player.code, memCode)}</span>
              </>
            )}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "20px",
          }}
        >
          {[
            { label: "CAREER AVG", value: player?.average ? player.average.toFixed(3) : "—", accent: true },
            { label: "HIGH RUN", value: player?.highRun ? String(player.highRun) : "—" },
            { label: "WIN RATE", value: rate === null ? "—" : rate === 0 ? "0%" : `${rate.toFixed(1)}%` },
            {
              label: "RECORD",
              value: player ? `${player.wins}W – ${player.losses}L` : "—",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                padding: "20px 24px",
                borderRadius: "12px",
                backgroundColor: "#111114",
                border: "1px solid #27272a",
              }}
            >
              <span style={{ fontSize: "14px", color: "#a1a1aa", letterSpacing: "0.08em", fontWeight: 700 }}>
                {stat.label}
              </span>
              <span
                style={{
                  fontSize: "34px",
                  fontWeight: 800,
                  color: stat.accent ? "#f59e0b" : "#fafafa",
                }}
              >
                {stat.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
