import { grouped, parseIsoDay } from "../../lib/format.ts";
import type { HomeCircuit } from "@/components/domain/home-types";
import type { LiveMatch } from "@/lib/pba/live";
import type { TeamFixture } from "@/lib/pba/team-matches";

export function mapCircuit(league: string | null | undefined): HomeCircuit {
  const u = (league ?? "").toUpperCase();
  if (u.startsWith("LPBA")) return "LPBA";
  if (u === "TLG" || u.includes("TEAM")) return "TEAM";
  if (u === "PBA2" || u === "PBA3" || u.includes("DREAM")) return "DREAM";
  return "PBA";
}

export function liveCircuit(match: LiveMatch, league?: string | null): HomeCircuit {
  if (match.competition) return "TEAM";
  if (league || match.circuit) return mapCircuit(league || match.circuit);
  const target = match.latestSet.target;
  return target === 11 || target === 9 || target === 25 ? "LPBA" : "PBA";
}

export function teamFixtureClock(fixture: TeamFixture): string {
  return fixture.played ? "FT" : fixture.playedAt?.slice(11, 16) || "TBA";
}

export function shortDayLabel(iso: string | null | undefined): string {
  const d = parseIsoDay(iso);
  if (!d) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function shortTourTitle(title: string): string {
  return title
    .replace(/\b20\d{2}[-–](?:20)?\d{2}\b/g, "")
    .replace(/\b\d{2}[-–]\d{2}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function shortClubName(name: string): string {
  const n = name.trim();
  if (/woori/i.test(n)) return "Woori WON";
  if (/crown\s*haitai/i.test(n)) return "Crown Haitai";
  if (/sk\s*rent/i.test(n)) return "SK Rent-a-Car";
  if (/nh\s*nonghyup/i.test(n)) return "NH Nonghyup";
  if (/hana\s*card/i.test(n)) return "Hana Card";
  if (/welcome/i.test(n)) return "Welcome";
  if (/huons/i.test(n)) return "Huons";
  if (/high1/i.test(n)) return "High1";
  if (/sy\b/i.test(n)) return "SY Builders";
  if (/harim/i.test(n)) return "Harim";
  return n
    .replace(/\s+Direct\s+Car\s+Insurance$/i, "")
    .replace(/\s+Direct$/i, "")
    .replace(/\s+Savings\s+Bank$/i, "")
    .replace(/\s+Financial\s+Capital$/i, "")
    .replace(/\s+Card$/i, "")
    .replace(/\s+Resort$/i, "")
    .replace(/\s+Bazaars?$/i, "")
    .replace(/\s+Winners$/i, "")
    .replace(/\s+Angels$/i, "")
    .replace(/\s+Alphas$/i, "")
    .replace(/\s+Pigeons$/i, "")
    .replace(/\s+Laon$/i, "")
    .replace(/\s+Legends?$/i, "")
    .replace(/\s+Phoenix$/i, "")
    .replace(/\s+Wonder\s+Woman$/i, "")
    .trim();
}

export function leagueAccent(league: string): string {
  const c = mapCircuit(league);
  if (c === "LPBA") return "var(--lpba)";
  if (c === "TEAM") return "var(--ink-2)";
  if (c === "DREAM") return "var(--gold)";
  return "var(--pba)";
}

export const formatLeaderValue = (value: number, unit: "avg" | "int" | "pct") => {
  if (unit === "avg") return value.toFixed(3);
  if (unit === "pct") return `${value.toFixed(1)}%`;
  return grouped(value);
};

export const leaderScaleFor = (
  key: string,
  unit: "avg" | "int" | "pct",
  best: number,
): { scaleMax: number; scaleLabels: [string, string, string] } => {
  if (unit === "pct") {
    return { scaleMax: 100, scaleLabels: ["0%", "50%", "100%"] };
  }
  if (unit === "avg") {
    const max = Math.max(2, Math.ceil((best || 1.5) * 2) / 2);
    return {
      scaleMax: max,
      scaleLabels: ["0", (max / 2).toFixed(1), `${max.toFixed(1)} avg`],
    };
  }
  if (key === "하이런") {
    const max = Math.max(15, Math.ceil((best || 15) / 5) * 5);
    return {
      scaleMax: max,
      scaleLabels:
        max === 15
          ? ["0", "8", "15 set"]
          : ["0", String(Math.round(max / 2)), `${max} pts`],
    };
  }
  const max = Math.max(10, Math.ceil((best || 10) / 10) * 10);
  return { scaleMax: max, scaleLabels: ["0", String(max / 2), `${max} W`] };
};
