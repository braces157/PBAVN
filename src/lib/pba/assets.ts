/** Player photos, team logos, sponsor artwork and tournament logos live here. */
export const ASSET_ORIGIN = "https://pbatour.org/resources/upload";

/** Prefix an upstream relative asset path with the asset CDN origin. */
export function asset(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const trimmed = path.replace(/^\/+/, "");
  if (trimmed.startsWith("resources/upload/")) {
    return `https://pbatour.org/${trimmed}`;
  }
  return `${ASSET_ORIGIN}/${trimmed}`;
}

/** Upstream flags a fair number of assets as literal placeholder strings. */
export function isRealAsset(path: string | null | undefined): boolean {
  if (!path) return false;
  const trimmed = path.trim();
  if (!trimmed) return false;
  return !/^(tbd|tba|n\/a|none|null|undefined|-|미정|없음)$/i.test(trimmed);
}
