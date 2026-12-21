import { GitBranch, List, Search, X } from "lucide-react";
import type { BracketTreeData, BracketPlayerHit } from "@/lib/bracket-tree";
import { cn } from "@/components/ui/primitives";
import { sectionColumn, type BracketView, type ListRound } from "./bracket-view-model";
import type { BracketTrace } from "./use-bracket-trace";

export function BracketControls({
  tree, matchCount, sectionId, setSectionId, listRound, setListRound, viewMode, setViewMode, trace,
}: {
  tree: BracketTreeData;
  matchCount: number;
  sectionId: string;
  setSectionId: (section: string) => void;
  listRound: ListRound;
  setListRound: (round: ListRound) => void;
  viewMode: BracketView;
  setViewMode: (mode: BracketView) => void;
  trace: BracketTrace;
}) {
  const { search, changeSearch, searchHits, noSearchHit, tracedPlayer, tracedTargetSection, tracedTargetLabel } = trace;
  const clearTrace = () => changeSearch("");

  function focusPlayer(hit: BracketPlayerHit) {
    const target = trace.selectPlayer(hit);
    if (target.startsWith("round:")) {
      setListRound(Number(target.slice(6)));
      setViewMode("list");
    } else {
      setSectionId(target);
      setViewMode("tree");
    }
  }

  return (
    <>
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
        <div
          className="no-scrollbar flex items-center gap-1 overflow-x-auto"
          role="group"
          aria-label={viewMode === "tree" ? "Bracket sections" : "Bracket rounds"}
        >
          {viewMode === "tree" ? (
            tree.sections.map((section) => {
              const active = section.id === sectionId;
              const sectionPublished = section.rounds.reduce((count, _, idx) => {
                const { nodes } = sectionColumn(tree, section, idx);
                return count + nodes.filter((n) => n.match !== null).length;
              }, 0);
              return (
                <button
                  key={section.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSectionId(section.id)}
                  className={cn(
                    "inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px]",
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <span>{section.id === "finals" ? "Finals (R16–F)" : section.label}</span>
                  <span
                    className={cn(
                      "mono rounded px-1 py-0.5 text-[10px] tabular-nums",
                      active ? "bg-background/20 text-background" : "bg-secondary text-muted-foreground",
                    )}
                  >
                    {section.playedCount > 0 ? section.playedCount : sectionPublished}
                  </span>
                </button>
              );
            })
          ) : (
            <>
              <button
                type="button"
                aria-pressed={listRound === "all"}
                onClick={() => setListRound("all")}
                className={cn(
                  "inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px]",
                  listRound === "all"
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <span>All</span>
                <span
                  className={cn(
                    "mono rounded px-1 py-0.5 text-[10px] tabular-nums",
                    listRound === "all" ? "bg-background/20 text-background" : "bg-secondary text-muted-foreground",
                  )}
                >
                  {matchCount}
                </span>
              </button>
              {tree.progress.map((step) => {
                const active = listRound === step.bracketSize;
                return (
                  <button
                    key={step.bracketSize}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setListRound(step.bracketSize)}
                    className={cn(
                      "inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px]",
                      active
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <span>{step.shortLabel}</span>
                    <span
                      className={cn(
                        "mono rounded px-1 py-0.5 text-[10px] tabular-nums",
                        active ? "bg-background/20 text-background" : "bg-secondary text-muted-foreground",
                      )}
                    >
                      {step.bracketSize > tree.drawSize ? step.playedCount : `${step.playedCount}/${step.totalSlots}`}
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:w-[240px] sm:flex-none">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => changeSearch(event.target.value)}
              placeholder="Trace player path in draw…"
              aria-label="Trace player in bracket"
              className="h-10 w-full rounded-md border border-border bg-background pl-8 pr-9 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring sm:h-8 sm:pr-7"
            />
            {search && (
              <button
                type="button"
                onClick={clearTrace}
                aria-label="Clear player highlight"
                className="absolute right-0.5 top-1/2 grid h-9 w-9 -translate-y-1/2 cursor-pointer place-items-center text-muted-foreground hover:text-foreground sm:right-2 sm:h-auto sm:w-auto"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex shrink-0 rounded-lg border border-border bg-secondary p-0.5" role="group" aria-label="Bracket view mode">
            <button
              type="button"
              aria-pressed={viewMode === "tree"}
              onClick={() => setViewMode("tree")}
              className={cn(
                "inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-[32px]",
                viewMode === "tree"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <GitBranch className="size-3.5" aria-hidden="true" />
              Tree
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className={cn(
                "inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-[32px]",
                viewMode === "list"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <List className="size-3.5" aria-hidden="true" />
              By round
            </button>
          </div>
        </div>
      </div>

      {/* Matching player chips or no-hit feedback when searching */}
      {(searchHits.length > 0 || tracedPlayer || noSearchHit) && (
        <div
          className={cn(
            "flex flex-wrap items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs",
            noSearchHit
              ? "border-border bg-secondary/50 text-muted-foreground"
              : "border-emerald-500/30 bg-emerald-500/8",
          )}
          role="status"
          aria-live="polite"
        >
          {noSearchHit ? (
            <>
              <span>No matching player found for “{search.trim()}” in this draw.</span>
              <button
                type="button"
                onClick={clearTrace}
                className="ml-auto inline-flex min-h-[38px] cursor-pointer items-center font-medium text-foreground underline-offset-2 hover:underline sm:min-h-0"
              >
                Clear
              </button>
            </>
          ) : tracedPlayer ? (
            <>
              <span className="font-medium text-emerald-700 dark:text-emerald-300">
                Tracing {tracedPlayer.name}
              </span>
              <span className="text-muted-foreground">
                · {tracedPlayer.sectionLabel} · Reached {tracedPlayer.latestRound}
                {tracedPlayer.stillAlive ? " (active)" : " (eliminated)"}
              </span>
              {tracedTargetSection &&
                !tracedTargetSection.startsWith("round:") &&
                tracedTargetSection !== sectionId &&
                viewMode === "tree" && (
                  <button
                    type="button"
                    onClick={() => setSectionId(tracedTargetSection)}
                    className="ml-1 inline-flex min-h-[38px] cursor-pointer items-center font-semibold text-emerald-700 underline dark:text-emerald-300 sm:min-h-0"
                  >
                    Jump to {tracedTargetLabel}
                  </button>
                )}
              <button
                type="button"
                onClick={clearTrace}
                className="ml-auto inline-flex min-h-[38px] cursor-pointer items-center text-muted-foreground hover:text-foreground sm:min-h-0"
              >
                Clear
              </button>
            </>
          ) : (
            <>
              <span className="text-muted-foreground">Jump to player:</span>
              {searchHits.map((hit) => (
                <button
                  key={hit.key}
                  type="button"
                  onClick={() => focusPlayer(hit)}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-emerald-500/50 hover:bg-accent sm:min-h-[32px] sm:px-2"
                >
                  <span>{hit.name}</span>
                  <span className="mono text-[10px] text-muted-foreground">
                    {hit.sectionLabel} · {hit.latestRound}
                  </span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </>
  );
}
