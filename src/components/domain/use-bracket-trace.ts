import { useEffect, useMemo, useRef, useState } from "react";
import { indexBracketPlayers, type BracketTreeData, type BracketPlayerHit } from "@/lib/bracket-tree";
import { matchesPlayerQuery, squeezeSearchText } from "@/lib/player-search";
import { traceSection, type BracketView } from "./bracket-view-model";

export function useBracketTrace(
  tree: BracketTreeData,
  playerAliases: Record<string, string[]>,
  sectionId: string,
  viewMode: BracketView,
) {
  const allPlayers = useMemo(() => indexBracketPlayers(tree), [tree]);
  const [search, setSearch] = useState("");
  const [selectedPlayerKey, setSelectedPlayerKey] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const searchHits = useMemo(() => {
    const trimmed = search.trim();
    if (squeezeSearchText(trimmed).length < 2) return [];
    return allPlayers
      .filter((p) => {
        const aliases =
          (p.memCode ? playerAliases[p.memCode] : undefined) ??
          playerAliases[p.name.trim().toLowerCase()] ??
          [];
        return matchesPlayerQuery(trimmed, [p.name, ...aliases]);
      })
      .slice(0, 8);
  }, [allPlayers, search, playerAliases]);

  const tracedPlayer: BracketPlayerHit | null = useMemo(() => {
    if (selectedPlayerKey) {
      return allPlayers.find((p) => p.key === selectedPlayerKey) ?? null;
    }
    if (searchHits.length === 1) return searchHits[0];
    return null;
  }, [allPlayers, selectedPlayerKey, searchHits]);

  const tracedNodes = useMemo(
    () => new Set(tracedPlayer?.nodeIds ?? []),
    [tracedPlayer],
  );

  const noSearchHit = squeezeSearchText(search).length >= 2 && !searchHits.length && !tracedPlayer;
  const tracedTargetSection = tracedPlayer ? traceSection(tree, tracedPlayer) : null;
  const tracedTargetLabel =
    tracedTargetSection === "finals" ? "Finals" : (tracedPlayer?.sectionLabel ?? "");

  // Smoothly scroll straight to the traced player's highlighted match card in large draws.
  useEffect(() => {
    if (!tracedPlayer || !rootRef.current) return;
    const timer = setTimeout(() => {
      const el = rootRef.current?.querySelector<HTMLElement>('[data-traced="true"]');
      el?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }, 60);
    return () => clearTimeout(timer);
  }, [tracedPlayer, sectionId, viewMode]);

  function changeSearch(value: string) {
    setSearch(value);
    setSelectedPlayerKey(null);
  }

  function selectPlayer(hit: BracketPlayerHit) {
    setSelectedPlayerKey(hit.key);
    setSearch(hit.name);
    return traceSection(tree, hit);
  }

  return {
    rootRef, search, changeSearch, selectPlayer, searchHits, noSearchHit, tracedPlayer,
    tracedNodes, tracedTargetSection, tracedTargetLabel,
  };
}

export type BracketTrace = ReturnType<typeof useBracketTrace>;
