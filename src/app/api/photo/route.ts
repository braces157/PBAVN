/**
 * Image proxy for pbatour.org uploads (player portraits, tournament/sponsor
 * artwork, team logos, and press/gallery photos).
 *
 * Reasons this route exists:
 *  1. `pbatour.org`'s TLS chain omits its intermediate certificate, causing
 *     intermittent client load failures on direct `<img>` requests.
 *  2. Player portraits are handed out as `small` (~160px) paths when a `big`
 *     (~640px) sibling usually exists; this route upgrades and resizes via Sharp.
 *  3. Magic-byte verified raster responses only; HTML/SVG/undecodable payloads
 *     are rejected so upstream errors can never be reflected or cached.
 */

import { NextResponse } from "next/server";
import { getPhoto } from "./photo-cache";
import { parsePhoto } from "./photo-policy";

export const runtime = "nodejs";

const SAFE_IMAGE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
};

const HIT_HEADERS = {
  ...SAFE_IMAGE_HEADERS,
  "Cache-Control": "public, max-age=604800, s-maxage=604800, stale-while-revalidate=2592000",
};

export async function GET(request: Request) {
  const photo = parsePhoto(new URL(request.url).searchParams);
  if (!photo) {
    return new NextResponse(null, {
      status: 400,
      headers: { ...SAFE_IMAGE_HEADERS, "Cache-Control": "public, max-age=3600, s-maxage=3600" },
    });
  }

  const result = await getPhoto(photo);
  if (result.status === "ok") {
    return new NextResponse(new Uint8Array(result.body), {
      headers: { ...HIT_HEADERS, "Content-Type": "image/webp" },
    });
  }
  if (result.status === "missing" || result.status === "cached-miss") {
    return new NextResponse(null, {
      status: 404,
      headers: {
        ...SAFE_IMAGE_HEADERS,
        "Cache-Control": result.status === "cached-miss"
          ? "public, max-age=60, s-maxage=300"
          : "public, max-age=30, s-maxage=60",
      },
    });
  }
  return new NextResponse(null, {
    status: 503,
    headers: {
      ...SAFE_IMAGE_HEADERS,
      "Cache-Control": "no-store",
      ...(result.status === "overloaded" ? { "Retry-After": "2" } : {}),
    },
  });
}
