import type { UmbMatchPlayer } from "./types";

export function hasFinalResult(players: Pick<UmbMatchPlayer, "result">[]): boolean {
  const [a, b] = players;
  return Boolean(
    a &&
      b &&
      (a.result === "WIN" ||
        b.result === "WIN" ||
        (a.result === "DRAW" && b.result === "DRAW")),
  );
}
