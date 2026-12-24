"use client";

import { useMemo, useState } from "react";
import type { LiveFeed, LiveMatch } from "@/lib/pba/live";
import { matchesPlayer } from "./player-identity-match";
import { useFollowing } from "@/lib/following";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { type LiveArenaUpcomingItem } from "./arena-model";
import { useArenaFeed } from "./use-arena-feed";
import { ArenaQueue } from "./arena-queue";
import { ArenaTablePicker } from "./arena-table-picker";
import { ArenaGrid } from "./arena-grid";
import { ArenaFocus } from "./arena-focus";
import { ArenaHeader } from "./arena-header";

export type { LiveArenaUpcomingItem } from "./arena-model";

export function LiveArena({
  initial,
  upcoming: initialUpcoming = [],
  completedTodayCount = 0,
  eventTitle,
  nextEventLabel = null,
  broadcastLabel,
}: {
  initial: LiveFeed;
  upcoming?: LiveArenaUpcomingItem[];
  completedTodayCount?: number;
  eventTitle: string;
  nextEventLabel?: string | null;
  broadcastLabel: string;
}) {
  const { feed, upcoming, refreshing, manualRefreshTick, refresh } = useArenaFeed(initial, initialUpcoming);
  const [selectedKey, setSelectedKey] = useState<string>(initial.matches[0]?.key ?? "");
  const [viewMode, setViewMode] = useState<"focus" | "grid">("focus");
  const [followingOnly, setFollowingOnly] = useState(false);
  const { players: followedPlayers } = useFollowing();

  const allMatches = feed.matches;
  const matches = useMemo(() => {
    if (!followingOnly || followedPlayers.length === 0) return allMatches;
    return allMatches.filter((match) =>
      match.sides.some((side) => followedPlayers.some((player) => matchesPlayer(player, side))),
    );
  }, [allMatches, followingOnly, followedPlayers]);

  const active: LiveMatch | null =
    matches.find((m) => m.key === selectedKey) ?? matches[0] ?? null;
  const activeIdx = active ? matches.findIndex((m) => m.key === active.key) : -1;

  const nextClock = upcoming[0]?.clock ?? "";
  const nextBatch = nextClock
    ? upcoming.filter((item) => item.clock === nextClock).slice(0, 8)
    : upcoming.slice(0, 8);

  const filteredOutByFollowing = followingOnly && allMatches.length > 0 && matches.length === 0;

  return (
    <div>
      <ArenaHeader
        feed={feed}
        matches={matches}
        active={active}
        eventTitle={eventTitle}
        nextEventLabel={nextEventLabel}
        broadcastLabel={broadcastLabel}
        completedTodayCount={completedTodayCount}
        nextBatch={nextBatch}
        viewMode={viewMode}
        onToggleView={() => setViewMode(v => v === "focus" ? "grid" : "focus")}
        hasFollowing={followedPlayers.length > 0}
        followingOnly={followingOnly}
        onToggleFollowing={() => setFollowingOnly(v => !v)}
        refresh={refresh}
        refreshing={refreshing}
      >
        {matches.length > 1 && viewMode !== "grid" ? (
          <ArenaTablePicker matches={matches} selectedKey={active?.key} onSelect={setSelectedKey} />
        ) : allMatches.length === 0 && nextBatch.length > 0 ? (
          <ArenaQueue nextBatch={nextBatch} />
        ) : null}
      </ArenaHeader>

      {filteredOutByFollowing ? (
        <div className="wrap pt-6">
          <Card className="px-6 py-10 text-center" aria-label="Filtered live tables empty state">
            <p className="text-sm font-semibold text-foreground">
              None of your followed players are on table right now
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {allMatches.length} live {allMatches.length === 1 ? "table is" : "tables are"} currently in play.
            </p>
            <div className="mt-4">
              <Button
                type="button"
                size="sm"
                onClick={() => setFollowingOnly(false)}
              >
                Show all {allMatches.length} live {allMatches.length === 1 ? "table" : "tables"}
              </Button>
            </div>
          </Card>
        </div>
      ) : viewMode === "grid" && matches.length > 0 ? (
        <ArenaGrid
          matches={matches}
          onFocus={key => {
            setSelectedKey(key);
            setViewMode("focus");
          }}
        />
      ) : active ? (
        <ArenaFocus
          active={active}
          activeIdx={activeIdx}
          eventTitle={eventTitle}
          refreshKey={feed.fetchedAt}
          manualRefreshTick={manualRefreshTick}
        />
      ) : null}
    </div>
  );
}
