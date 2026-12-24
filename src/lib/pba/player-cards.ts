import { getPlayerDirectory } from "./api";
import { getPlayerAliasesByCode, getPlayerNameIndex } from "./player-identity";
import { withBudget } from "./live-player-directory";
import { cleanPlayerName, hasHangul } from "@/lib/format";

export interface PlayerCard {
  name: string;
  /** Upstream photo path, sized by the avatar that renders it. */
  photo: string | null;
}

/** Full English name for a member code, so "GY Kim" can read "Ga-Young KIM". */
export function fullPlayerName(code: string | null | undefined): string | null {
  if (!code) return null;
  const names = getPlayerNameIndex();
  for (const alias of getPlayerAliasesByCode().get(code) ?? []) {
    const name = hasHangul(alias) ? cleanPlayerName(names.get(alias)) : "";
    if (name && !hasHangul(name)) return name;
  }
  return null;
}

/** Names and photos by member code. Photos are optional extras: a slow or failed directory read keeps the names. */
export async function getPlayerCards(codes: (string | null | undefined)[]): Promise<Record<string, PlayerCard>> {
  const wanted = new Set(codes.filter((code): code is string => Boolean(code)));
  if (wanted.size === 0) return {};
  const directory = (await withBudget(getPlayerDirectory()).catch(() => null)) ?? [];
  const rows = new Map(directory.filter((row) => wanted.has(row.MemCode)).map((row) => [row.MemCode, row]));
  const cards: Record<string, PlayerCard> = {};
  for (const code of wanted) {
    const row = rows.get(code);
    const directoryName = cleanPlayerName(row?.PlayerNameEN);
    const name = (directoryName && !hasHangul(directoryName) ? directoryName : null) ?? fullPlayerName(code);
    if (name) cards[code] = { name, photo: row?.ImgURL || row?.ImgURLBig || null };
  }
  return cards;
}
