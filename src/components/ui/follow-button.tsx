"use client";

import { Star } from "lucide-react";
import { useFollowing, type FollowedPlayer } from "@/lib/following";
import { cn } from "@/lib/utils";

export interface FollowButtonProps {
  player: FollowedPlayer;
  compact?: boolean;
  dark?: boolean;
  className?: string;
}

export function FollowButton({
  player,
  compact = false,
  dark = false,
  className,
}: FollowButtonProps) {
  const { isFollowing, toggle } = useFollowing();
  const pinned = isFollowing(player.code);
  const label = pinned ? `Unfollow ${player.name}` : `Follow ${player.name}`;

  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggle(player);
      }}
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-md p-1.5 transition-colors sm:min-h-0 sm:min-w-0",
        dark
          ? "border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800 hover:text-white"
          : "text-muted-foreground hover:bg-accent hover:text-foreground",
        className,
        pinned &&
          (dark
            ? "text-amber-400 hover:text-amber-300"
            : "text-amber-600 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300"),
      )}
    >
      <Star className={`${compact ? "size-3.5" : "size-4"} ${pinned ? "fill-current" : ""}`} />
    </button>
  );
}
