import type { RawTeamRound, RawTeamSeason } from "@/lib/pba/types";

type RoundMode = "standings" | "fixtures";

export function resolveTeamSeason(seasons: RawTeamSeason[], code?: string) {
  return seasons.find((season) => season.시즌코드 === code) ?? seasons[0] ?? null;
}

export function resolveTeamSelection(rounds: RawTeamRound[], code: string | undefined, mode: RoundMode) {
  // Only standings and player stats can aggregate all rounds.
  const isOverall = mode === "standings" && code === "0";
  const round = isOverall
    ? null
    : rounds.find((r) => String(r.라운드코드) === code) ??
      rounds.find((r) => r.진행상황 === "진행중") ??
      rounds[0] ??
      null;
  return { round, isOverall, roundCode: round ? String(round.라운드코드) : "0" };
}

export function seasonOptions(seasons: RawTeamSeason[]) {
  return seasons.map((s) => ({ value: s.시즌코드, label: s.시즌명 }));
}

export function roundOptions(rounds: RawTeamRound[], mode: RoundMode) {
  const options = [...rounds]
    .sort((a, b) => a.라운드 - b.라운드)
    .map((r) => ({
      value: String(r.라운드코드),
      label: `${r.포스트여부 === "Y" ? "PO " : ""}R${r.라운드}`,
    }));
  if (mode === "standings") options.unshift({ value: "0", label: "Overall" });
  return options;
}
