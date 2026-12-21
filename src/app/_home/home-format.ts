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
