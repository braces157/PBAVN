import { ImageResponse } from "next/og";

export const alt = "PBA Hub — Head-to-Head Comparison";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function CompareOpenGraphImage() {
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
          borderTop: "10px solid #10b981",
          borderBottom: "8px solid #f59e0b",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: "30px", fontWeight: 900, letterSpacing: "-0.02em" }}>
            PBA<span style={{ color: "#60a5fa", marginLeft: "4px" }}>HUB</span>
          </span>
          <span style={{ fontSize: "18px", color: "#a1a1aa", fontWeight: 700, letterSpacing: "0.08em" }}>
            HEAD-TO-HEAD COMPARISON
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ fontSize: "64px", fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.025em" }}>
            Compare Any Two PBA &amp; LPBA Pros
          </div>
          <div style={{ fontSize: "26px", color: "#a1a1aa", lineHeight: 1.4 }}>
            All-Time &amp; season averages, bank-shot rates, direct meeting scorecards, and win splits side by side.
          </div>
        </div>

        <div style={{ display: "flex", gap: "20px", fontSize: "20px", fontWeight: 700 }}>
          <span style={{ color: "#10b981" }}>Direct Meetings</span>
          <span style={{ color: "#52525b" }}>·</span>
          <span style={{ color: "#f59e0b" }}>All-Time H2H</span>
          <span style={{ color: "#52525b" }}>·</span>
          <span style={{ color: "#60a5fa" }}>Season Breakdown</span>
        </div>
      </div>
    ),
    size,
  );
}
