import type { UmbMatch, UmbTournament } from "@/lib/umb/types";

type Draw = {
  selectedTournament: UmbTournament | null;
  matches: UmbMatch[];
};

export function drawForGame<T extends Draw>(gameNo: number | null, draw: T | null) {
  if (!draw || draw.selectedTournament?.gameNo !== gameNo) return null;
  if (draw.matches.some(m => m.gameNo > 0 && m.gameNo !== gameNo)) return null;
  return draw;
}
