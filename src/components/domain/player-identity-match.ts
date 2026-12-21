import type { FollowedPlayer } from "@/lib/following";

function normName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/\s+/g, " ");
}

function initialsAlias(fullName: string): string | null {
  const parts = normName(fullName).split(" ").filter(Boolean);
  if (parts.length < 2) return null;
  const surname = parts[parts.length - 1];
  const given = parts
    .slice(0, -1)
    .flatMap((part) => part.split("-"))
    .filter(Boolean);
  if (given.length < 2) return null;
  return `${given.map((p) => p[0]).join("")} ${surname}`;
}

export function matchesPlayer(
  player: FollowedPlayer,
  side: { name: string; memCode?: string | null },
): boolean {
  const code = side.memCode?.trim();
  const followed = player.code.trim();
  if (code && followed) return code === followed;
  const name = normName(side.name);
  return !!name && (name === normName(player.name) || name === initialsAlias(player.name));
}
