import { ImageResponse } from "next/og";

export const alt = "PBA Hub — 3-Cushion Scores, Stats & Standings";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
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
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "10px",
                backgroundColor: "#111114",
                border: "2px solid #3b82f6",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "4px",
              }}
            >
              <div style={{ width: "10px", height: "10px", borderRadius: "50%", backgroundColor: "#e11d48" }} />
              <div style={{ display: "flex", gap: "6px" }}>
                <div style={{ width: "10px", height: "10px", borderRadius: "50%", backgroundColor: "#ffffff" }} />
                <div style={{ width: "10px", height: "10px", borderRadius: "50%", backgroundColor: "#f59e0b" }} />
              </div>
            </div>
            <span style={{ fontSize: "34px", fontWeight: 900, letterSpacing: "-0.02em" }}>
              PBA<span style={{ color: "#60a5fa", marginLeft: "6px" }}>HUB</span>
            </span>
          </div>
          <span style={{ fontSize: "18px", color: "#a1a1aa", fontWeight: 700, letterSpacing: "0.08em" }}>
            3-CUSHION STATS &amp; LIVE MATCH CENTRE
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "18px",
            backgroundColor: "#111114",
            border: "1px solid #27272a",
            borderRadius: "16px",
            padding: "36px 40px",
          }}
        >
          <div style={{ fontSize: "64px", fontWeight: 800, lineHeight: 1.04, letterSpacing: "-0.025em" }}>
            Scores, Stats &amp; Standings
          </div>
          <div style={{ fontSize: "25px", color: "#a1a1aa", lineHeight: 1.4 }}>
            Live carom match centres, inning-by-inning scorecards, prize rankings, and PBA Team League standings.
          </div>
        </div>

        <div style={{ display: "flex", gap: "20px", fontSize: "20px", fontWeight: 700 }}>
          <span style={{ color: "#60a5fa" }}>PBA Tour</span>
          <span style={{ color: "#52525b" }}>·</span>
          <span style={{ color: "#f472b6" }}>LPBA Tour</span>
          <span style={{ color: "#52525b" }}>·</span>
          <span style={{ color: "#fbbf24" }}>Dream Tour</span>
          <span style={{ color: "#52525b" }}>·</span>
          <span style={{ color: "#818cf8" }}>Team League</span>
        </div>
      </div>
    ),
    size,
  );
}
