import { NextResponse } from "next/server";
import { refreshDirectoryAfterResponse } from "@/lib/pba/api";
import { refreshSportsAfterResponse } from "@/lib/pba/sports-sync";
import { getSearchIndex } from "./search-cache";
import { getLocalFallbackJson } from "./search-projection";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const INDEX_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400",
};

const FALLBACK_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "public, max-age=30, s-maxage=30",
};

export async function GET() {
  refreshDirectoryAfterResponse();
  refreshSportsAfterResponse();
  const json = await getSearchIndex();
  return new NextResponse(json ?? getLocalFallbackJson(), {
    headers: json ? INDEX_HEADERS : FALLBACK_HEADERS,
  });
}
