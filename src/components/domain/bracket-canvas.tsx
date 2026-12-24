import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import { roundFormatHint, shortRoundLabel, type BracketTreeData, type BracketSection } from "@/lib/bracket-tree";
import { cn } from "@/components/ui/primitives";
import { BracketCard } from "./bracket-card";
import type { PlayerCard } from "@/lib/pba/player-cards";
import { sectionColumn } from "./bracket-view-model";
import { useBracketPan } from "./use-bracket-pan";

export function BracketCanvas({
  tree, activeSection, league, tourCode, eventSeq, tracedNodes, liveSet, players, compact, setCompact, setSectionId,
}: {
  tree: BracketTreeData;
  activeSection: BracketSection;
  league?: string;
  tourCode: string;
  eventSeq: string;
  tracedNodes: Set<string>;
  liveSet: Set<string>;
  players: Record<string, PlayerCard>;
  compact: boolean;
  setCompact: (compact: boolean) => void;
  setSectionId: (sectionId: string) => void;
}) {
  const { panState, isDragging, panBy, panProps } = useBracketPan(activeSection.id, compact);
  const hasFinalsSection = tree.sections.some((s) => s.id === "finals");

  return (
    <div className="overflow-clip rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-foreground">{activeSection.label}</span>
          <span className="text-muted-foreground">
            · {activeSection.rounds.map((size) => shortRoundLabel(size)).join(" → ")}
          </span>
          <span className="hidden text-[12px] text-muted-foreground lg:inline">
            · Drag or pan horizontally · Click any match for scorecard
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCompact(!compact)}
            aria-pressed={compact}
            title={compact ? "Switch back to standard 100% bracket density" : "Switch to compact 75% overview density"}
            className={cn(
              "inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-[12px] font-medium transition-colors sm:min-h-[30px]",
              compact
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {compact ? (
              <ZoomIn className="size-3.5" aria-hidden="true" />
            ) : (
              <ZoomOut className="size-3.5" aria-hidden="true" />
            )}
            <span>{compact ? "100%" : "75%"}</span>
          </button>

          <div className="inline-flex items-center gap-1" role="group" aria-label="Pan bracket horizontally">
            <button
              type="button"
              onClick={() => panBy(-320)}
              disabled={!panState.left}
              aria-label="Pan bracket left"
              title="Pan left"
              className="grid min-h-[38px] min-w-[38px] cursor-pointer place-items-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px] sm:min-w-[30px]"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => panBy(320)}
              disabled={!panState.right}
              aria-label="Pan bracket right"
              title="Pan right"
              className="grid min-h-[38px] min-w-[38px] cursor-pointer place-items-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[30px] sm:min-w-[30px]"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="relative">
        {panState.left && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-30 w-8 bg-gradient-to-r from-card to-transparent"
          />
        )}
        {panState.right && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-30 w-10 bg-gradient-to-l from-card to-transparent"
          />
        )}

        <div
          {...panProps}
          className={cn(
            "max-h-[78vh] overflow-auto px-4 pb-5 pt-2 sm:px-5",
            (panState.left || panState.right) && (isDragging ? "cursor-grabbing select-none" : "cursor-grab"),
          )}
        >
          <div className="inline-flex min-w-full items-stretch">
            {activeSection.rounds.map((size, colIdx) => {
              const { nodes, slotPx } = sectionColumn(tree, activeSection, colIdx, compact);
              const isFirstCol = colIdx === 0;
              const isLastCol = colIdx === activeSection.rounds.length - 1;
              const hasPrevTick = !isFirstCol;
              const hasNextBridge = !isLastCol;
              const nextSize = activeSection.rounds[colIdx + 1];
              const format = roundFormatHint(league, size);

              return (
                <div key={size} className="flex shrink-0 flex-col">
                  <div
                    className={cn(
                      "sticky top-0 z-20 bg-card/95 pb-3 pt-2 backdrop-blur-xs",
                      hasPrevTick && "pl-3.5",
                      hasNextBridge && "pr-5",
                    )}
                  >
                    <div className="flex items-baseline justify-between gap-2 rounded-lg border border-border/80 bg-secondary/70 px-3 py-1.5">
                      <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-foreground">
                        {shortRoundLabel(size)}
                      </span>
                      <span className="truncate text-[12px] text-muted-foreground">
                        {format ?? `${nodes.filter((n) => n.decided).length}/${nodes.length}`}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col">
                    {nodes.map((node, localIdx) => {
                      const isTopFeeder = localIdx % 2 === 0;
                      const isHighlighted = tracedNodes.has(node.id);
                      const isAdvancingHighlight =
                        isHighlighted &&
                        Boolean(nextSize && tracedNodes.has(`${nextSize}-${Math.floor(node.slot / 2)}`));
                      const isDimmed = tracedNodes.size > 0 && !isHighlighted;
                      const isLive = Boolean(
                        node.match?.live || (node.match?.pstCode && liveSet.has(node.match.pstCode)),
                      );

                      return (
                        <div
                          key={node.id}
                          style={{ minHeight: `${slotPx}px`, height: `${slotPx}px` }}
                          className="relative flex items-center"
                        >
                          {hasPrevTick && (
                            <div
                              aria-hidden="true"
                              className={cn(
                                "h-0 w-3.5 shrink-0 border-t",
                                isHighlighted ? "border-emerald-500" : "border-border",
                              )}
                            />
                          )}

                          <BracketCard
                            node={node}
                            tourCode={tourCode}
                            eventSeq={eventSeq}
                            players={players}
                            highlighted={isHighlighted}
                            dimmed={isDimmed}
                            isLive={isLive}
                            compact={compact}
                          />

                          {hasNextBridge && (
                            <div className="relative h-full w-5 shrink-0" aria-hidden="true">
                              {isTopFeeder ? (
                                <div
                                  className={cn(
                                    "absolute bottom-0 left-0 right-0 top-1/2 rounded-tr-[4px] border-r border-t",
                                    isAdvancingHighlight ? "border-emerald-500" : "border-border",
                                  )}
                                />
                              ) : (
                                <div
                                  className={cn(
                                    "absolute bottom-1/2 left-0 right-0 top-0 rounded-br-[4px] border-b border-r",
                                    isAdvancingHighlight ? "border-emerald-500" : "border-border",
                                  )}
                                />
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {activeSection.id !== "finals" && hasFinalsSection && (
              <div className="flex shrink-0 flex-col justify-center pl-4">
                <button
                  type="button"
                  onClick={() => setSectionId("finals")}
                  className="cursor-pointer rounded-xl border border-dashed border-border bg-secondary/40 px-4 py-3 text-left transition-colors hover:border-foreground/40 hover:bg-secondary"
                >
                  <p className="font-mono text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Next stage
                  </p>
                  <p className="mt-1 text-xs font-semibold text-foreground">
                    Open Finals (R16 → Final) →
                  </p>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
