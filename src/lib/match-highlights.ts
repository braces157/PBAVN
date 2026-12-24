import { isShootout, type AnalysedSet } from "./match.ts";

export interface MatchHighlight {
  label: string;
  value: string;
  detail: string;
  setNo: number;
}

/** "12-09" or "2026-12-09" → "9 Dec". Anything else is returned untouched. */
export function shortMatchDate(value: string | null): string | null {
  const match = /^(?:\d{2,4}-)?(\d{2})-(\d{2})$/.exec(value?.trim() ?? "");
  if (!match) return value;
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(match[1]) - 1];
  return month ? `${Number(match[2])} ${month}` : value;
}

/** The few facts that tell a reader how a finished match went. */
export function matchHighlights(sets: AnalysedSet[]): MatchHighlight[] {
  const highlights: MatchHighlight[] = [];

  let best: { run: number; name: string; setNo: number; inning: number | null } | null = null;
  for (const set of sets) {
    if (isShootout(set)) continue;
    for (const side of set.sides) {
      for (const turn of side.turns) {
        if (turn.scored > (best?.run ?? 0)) best = { run: turn.scored, name: side.name, setNo: set.setNo, inning: turn.inning };
      }
      if ((side.highRun ?? 0) > (best?.run ?? 0)) best = { run: side.highRun!, name: side.name, setNo: set.setNo, inning: null };
    }
  }
  if (best) {
    highlights.push({
      label: "Best run",
      value: `${best.run} points`,
      detail: `${best.name} · Set ${best.setNo}${best.inning ? `, inning ${best.inning}` : ""}`,
      setNo: best.setNo,
    });
  }

  const finished = sets.filter((set) => !isShootout(set) && set.winner !== null && set.sides.length === 2);
  if (finished.length > 1) {
    const margin = (set: AnalysedSet) => Math.abs(set.sides[0].points - set.sides[1].points);
    const closest = finished.reduce((a, b) => (margin(b) < margin(a) ? b : a));
    highlights.push({
      label: "Closest set",
      value: `${closest.sides[0].points}–${closest.sides[1].points}`,
      detail: `Set ${closest.setNo} · won by ${closest.sides[closest.winner!].name}`,
      setNo: closest.setNo,
    });
    const timed = finished.filter((set) => set.innings > 0);
    if (timed.length > 1) {
      const quickest = timed.reduce((a, b) => (b.innings < a.innings ? b : a));
      highlights.push({
        label: "Quickest set",
        value: `${quickest.innings} ${quickest.innings === 1 ? "inning" : "innings"}`,
        detail: `Set ${quickest.setNo} · won by ${quickest.sides[quickest.winner!].name}`,
        setNo: quickest.setNo,
      });
    }
  }
  return highlights;
}
