import { roundFormatHint, shortRoundLabel, type BracketTreeData } from "@/lib/bracket-tree";
import type { PlayerCard } from "@/lib/pba/player-cards";
import { BracketCard } from "./bracket-card";
import { visibleRounds, type ListRound } from "./bracket-view-model";

export function RoundListPanel({
  tree,
  roundSize,
  league,
  tourCode,
  eventSeq,
  tracedNodes,
  liveSet,
  players,
}: {
  tree: BracketTreeData;
  roundSize: ListRound;
  league?: string;
  tourCode: string;
  eventSeq: string;
  tracedNodes: Set<string>;
  liveSet: Set<string>;
  players: Record<string, PlayerCard>;
}) {
  const sizes = visibleRounds(tree, roundSize);

  if (sizes.length === 0) {
    return (
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          No matches published for this bracket yet.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {sizes.map((size) => {
        const nodes = tree.byRound[size] ?? [];
        const published = nodes.filter((n) => n.match !== null);
        const decidedCount = nodes.filter((n) => n.decided).length;
        const projected = nodes.filter((n) => n.match === null && n.sides.some((s) => s.projected));
        const visible = published.length > 0 || projected.length > 0 ? [...published, ...projected] : nodes;
        const format = roundFormatHint(league, size);

        return (
          <div key={size} className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-foreground">
                  {nodes[0]?.round ?? shortRoundLabel(size)}
                </h2>
                {format && <span className="text-xs text-muted-foreground">· {format}</span>}
              </div>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {decidedCount === 0 && published.length > 0
                  ? `${published.length} scheduled`
                  : size > tree.drawSize
                    ? `${decidedCount} played`
                    : `${decidedCount}/${nodes.length} played`}
              </span>
            </div>

            {visible.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                No matches published for this round yet.
              </p>
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visible.map((node) => (
                  <BracketCard
                    key={node.id}
                    node={node}
                    tourCode={tourCode}
                    eventSeq={eventSeq}
                    players={players}
                    highlighted={tracedNodes.has(node.id)}
                    dimmed={tracedNodes.size > 0 && !tracedNodes.has(node.id)}
                    isLive={Boolean(
                      node.match?.live || (node.match?.pstCode && liveSet.has(node.match.pstCode)),
                    )}
                    fullWidth
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
