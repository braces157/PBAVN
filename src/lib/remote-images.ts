/**
 * UMB partner artwork (player portraits and event logos) that `/api/photo` may fetch
 * and resize. The originals are often 400-900px PNGs shown in a 24-80px slot.
 *
 * Shared by the proxy's allowlist and by client components, so it stays dependency-free.
 */
const REMOTE_IMAGE = new RegExp(
  "^https://(?:" +
    "d10vbuomtgnp40\\.cloudfront\\.net/(?:players|website)/[A-Za-z0-9]+/" +
    "|live\\.kozoom\\.com/livescore/images/(?:[A-Za-z0-9_-]+/)*" +
    "|sports\\.img\\.(?:sooplive\\.com|sooplive\\.co\\.kr|afreecatv\\.com)/billiards/game/" +
    // File names may carry spaces or non-ASCII bytes, never an encoded dot or slash.
    ")(?:[A-Za-z0-9_-]|%20|%[89A-Fa-f][0-9A-Fa-f]|\\.(?!\\.))+\\.(?:png|jpe?g|webp|gif)$",
);

export function isResizableRemoteImage(url: string): boolean {
  return url.length <= 200 && REMOTE_IMAGE.test(url);
}

/**
 * Image attributes for a fixed `px` wide slot. Allowed hosts go through the proxy at
 * 1x, 2x and 3x, falling back to the original if the proxy cannot serve it.
 */
export function remoteImageProps(url: string, px: number): { src: string; srcSet?: string; fallbackSrc?: string } {
  if (!isResizableRemoteImage(url)) return { src: url };
  const at = (width: number) => `/api/photo?src=${encodeURIComponent(url)}&w=${width}`;
  return { src: at(px), srcSet: `${at(px * 2)} 2x, ${at(px * 3)} 3x`, fallbackSrc: url };
}
