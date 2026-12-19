import { findReplay, readReplay } from "@/lib/replay-store";

export const revalidate = 3600;

export async function GET(_request: Request, { params }: { params: Promise<{ pstCode: string }> }) {
  try {
    const path = await findReplay((await params).pstCode, true);
    if (!path) return new Response(null, { status: 404 });
    const bytes = await readReplay(path);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=60, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
