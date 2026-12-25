import { isResizableRemoteImage } from "@/lib/remote-images";
import { hasSafeQueryShape } from "@/lib/security";

const PLAYER_SRC = /^\/players\/[\w-]+\/(?:small|big)\/[\w.\-]+\.(?:jpe?g|png|webp|gif)$/i;
const UPLOAD_SRC =
  /^\/(?:resources\/upload\/)?(?:tournament|board|sponsor|team|banner|media)\/[\w./-]+\.(?:png|jpe?g|webp|gif)$/i;

/** Snap requested widths to a small allowlist to prevent cache-key explosion. */
const ALLOWED_WIDTHS = [64, 96, 128, 192, 256, 384, 512, 768, 1200, 1600] as const;

const MAX_SRC_LENGTH = 240;

function snapWidth(raw: string | null): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 384;
  for (const candidate of ALLOWED_WIDTHS) {
    if (value <= candidate) return candidate;
  }
  return ALLOWED_WIDTHS[ALLOWED_WIDTHS.length - 1];
}

function hasUnsafeSegments(src: string): boolean {
  if (src.includes("\\") || src.includes("//")) return true;
  const segments = src.split("/");
  return segments.includes("..") || segments.includes(".");
}

function ancestorsOf(path: string): string[] {
  const isSmall = path.includes("/small/");
  const bigFolder = isSmall ? path.replace("/small/", "/big/") : path;
  const smallFolder = isSmall ? path : path.replace("/big/", "/small/");
  const bigTimestamped = bigFolder.replace(/_S_(?=\d)/, "_B_");
  const smallTimestamped = smallFolder.replace(/_B_(?=\d)/, "_S_");
  const bigLegacy = bigFolder.replace(/_[SB]_\d+(?=\.\w+$)/, "");
  const smallLegacy = smallFolder.replace(/_[SB]_\d+(?=\.\w+$)/, "");

  // Always prefer the newest timestamped high-res `/big/` portrait before any
  // un-timestamped legacy file (older seasons had no timestamp suffix).
  return [
    ...new Set([
      bigTimestamped,
      bigFolder,
      path,
      smallTimestamped,
      bigLegacy,
      smallLegacy,
    ]),
  ];
}

export interface PhotoRequest {
  src: string;
  width: number;
  isPlayer: boolean;
  /** An absolute URL on an allowed UMB partner host rather than a pbatour upload path. */
  isRemote: boolean;
  key: string;
  candidateKey: string;
}

export function parsePhoto(params: URLSearchParams): PhotoRequest | null {
  if (!hasSafeQueryShape(params, { maxEntries: 6, maxKeyLength: 16, maxValueLength: MAX_SRC_LENGTH })) {
    return null;
  }
  const src = params.get("src") ?? "";
  const isRemote = isResizableRemoteImage(src);
  const isPlayer = PLAYER_SRC.test(src);
  if (!isRemote && ((!isPlayer && !UPLOAD_SRC.test(src)) || hasUnsafeSegments(src))) return null;

  const width = snapWidth(params.get("w"));
  return {
    src, width, isPlayer, isRemote,
    key: `${src}@${width}`,
    candidateKey: `${src}@${width <= 128 ? "s" : "b"}`,
  };
}

export function photoCandidates({ src, width, isPlayer }: PhotoRequest, remembered?: string) {
  const baseCandidates = isPlayer
    ? width <= 128 && src.includes("/small/")
      ? [src, ...ancestorsOf(src).filter((c) => c !== src)]
      : ancestorsOf(src)
    : [src.replace(/^\/resources\/upload(?=\/)/, "")];
  return remembered
    ? [remembered, ...baseCandidates.filter((c) => c !== remembered)]
    : baseCandidates;
}
