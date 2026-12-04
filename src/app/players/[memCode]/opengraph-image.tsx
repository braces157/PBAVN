import { ImageResponse } from "next/og";
import { getPlayerCached } from "@/lib/pba/service";
import { leagueByCode, normalizePlayer, winRate } from "@/lib/normalize";

export const alt = "PBA Hub — Player Profile";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function PlayerOpenGraphImage({
  params,
}: {
  params: Promise<{ memCode: string }>;
}) {
  const { memCode } = await params;
  const raw = await getPlayerCached(memCode).catch(() => null);
  const player = raw ? normalizePlayer(raw) : null;
  const league = player ? leagueByCode(player.league).name : "PBA Tour";
  const rate = player ? winRate(player) : 0;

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
          {player?.nation && (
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
              {player.nation}
            </span>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ fontSize: "68px", fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.025em" }}>
            {player?.name ?? "PBA Player Profile"}
          </div>
          {player?.nameKo && (
            <div style={{ fontSize: "28px", color: "#a1a1aa", fontWeight: 600 }}>
              {player.nameKo}
            </div>
          )}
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
            { label: "WIN RATE", value: rate ? `${rate.toFixed(1)}%` : "—" },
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
