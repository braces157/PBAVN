import type { BracketPlayerHit, BracketSection, BracketTreeData } from "@/lib/bracket-tree";

export type BracketView = "tree" | "list";
export type ListRound = number | "all";

export function sectionColumn(tree: BracketTreeData, section: BracketSection, index: number, compact = false) {
  const factor = 2 ** index;
  const start = Math.floor(section.startSlot / factor);
  const count = Math.max(1, Math.floor(section.slotCount / factor));
  const size = section.rounds[index];
  const nodes = (tree.byRound[size] ?? []).slice(start, start + count);
  return { nodes, slotPx: (compact ? 88 : 114) * factor };
}

export function initialBracketView(tree: BracketTreeData, showAll: boolean) {
  const hasMainDrawPlayed = tree.progress.some(
    (step) => step.bracketSize <= tree.drawSize && step.playedCount > 0,
  );
  const hasPrelimPlayed = tree.progress.some(
    (step) => step.bracketSize > tree.drawSize && step.playedCount > 0,
  );
  const viewMode: BracketView = showAll || (!hasMainDrawPlayed && hasPrelimPlayed) ? "list" : "tree";
  const listRound: ListRound = showAll
    ? "all"
    : tree.progress.find((r) => r.playedCount > 0)?.bracketSize ??
      tree.progress.find((r) => tree.byRound[r.bracketSize]?.some((n) => n.match !== null))?.bracketSize ??
      tree.rounds[0] ?? 128;
  return { viewMode, listRound };
}

export function visibleRounds(tree: BracketTreeData, roundSize: ListRound) {
  if (roundSize !== "all") return [roundSize];
  return [...tree.rounds].reverse().filter((size) =>
    tree.byRound[size]?.some((node) => node.match !== null || node.sides.some((side) => side.projected)),
  );
}

export function traceSection(tree: BracketTreeData, hit: BracketPlayerHit) {
  const finals = tree.sections.find((section) => section.id === "finals");
  return finals && hit.nodeIds.some((id) => finals.rounds.includes(Number(id.split("-")[0])))
    ? finals.id
    : hit.sectionId;
}
