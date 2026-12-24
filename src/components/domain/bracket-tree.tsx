"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildBracketTree } from "@/lib/bracket-tree";
import type { BracketMatch } from "@/lib/pba/bracket-parse";
import type { PlayerCard } from "@/lib/pba/player-cards";
import { BracketCanvas } from "./bracket-canvas";
import { BracketControls } from "./bracket-controls";
import { BracketProgress } from "./bracket-progress";
import { RoundListPanel } from "./bracket-round-list";
import { initialBracketView, type BracketView, type ListRound } from "./bracket-view-model";
import { useBracketTrace } from "./use-bracket-trace";

export function BracketTree({
  matches,
  tourCode,
  eventSeq,
  league,
  entrants,
  livePstCodes = [],
  initialShowAll = false,
  playerAliases = {},
  players = {},
}: {
  matches: BracketMatch[];
  tourCode: string;
  eventSeq: string;
  league?: string;
  entrants?: number | null;
  livePstCodes?: string[];
  initialShowAll?: boolean;
  playerAliases?: Record<string, string[]>;
  players?: Record<string, PlayerCard>;
}) {
  const tree = useMemo(
    () => buildBracketTree(matches, { league, entrants }),
    [matches, league, entrants],
  );
  const liveSet = useMemo(() => new Set(livePstCodes), [livePstCodes]);
  const [initial] = useState(() => initialBracketView(tree, initialShowAll));
  const [viewMode, setViewMode] = useState<BracketView>(initial.viewMode);
  const [listRound, setListRound] = useState<ListRound>(initial.listRound);
  const [sectionId, setSectionId] = useState<string>(tree.defaultSectionId);
  const [compact, setCompact] = useState(false);
  const userPickedView = useRef(false);
  const activeSection = tree.sections.find((s) => s.id === sectionId) ?? tree.sections[0];
  const trace = useBracketTrace(tree, playerAliases, sectionId, viewMode);

  // Default mobile (<768px) viewports to By-round list mode on mount (SSR-safe).
  useEffect(() => {
    if (initialShowAll || userPickedView.current) return;
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
      setViewMode("list");
    }
  }, [initialShowAll]);

  function pickView(view: BracketView) {
    userPickedView.current = true;
    setViewMode(view);
  }

  function openRound(size: number) {
    if (viewMode === "tree" && tree.sections.some((s) => s.id === "finals" && s.rounds.includes(size))) {
      setSectionId("finals");
    } else {
      setListRound(size);
      pickView("list");
    }
  }

  const shared = { tree, league, tourCode, eventSeq, tracedNodes: trace.tracedNodes, liveSet, players };
  return (
    <div ref={trace.rootRef} className="space-y-4">
      <BracketProgress
        tree={tree}
        matches={matches}
        players={players}
        activeRound={viewMode === "list" ? listRound : null}
        onRound={openRound}
      />
      <BracketControls
        tree={tree}
        matchCount={matches.length}
        sectionId={activeSection?.id ?? sectionId}
        setSectionId={setSectionId}
        viewMode={viewMode}
        setViewMode={pickView}
        listRound={listRound}
        setListRound={setListRound}
        trace={trace}
      />
      {viewMode === "tree" && activeSection ? (
        <BracketCanvas
          {...shared}
          activeSection={activeSection}
          setSectionId={setSectionId}
          compact={compact}
          setCompact={setCompact}
        />
      ) : (
        <RoundListPanel {...shared} roundSize={listRound} />
      )}
    </div>
  );
}
