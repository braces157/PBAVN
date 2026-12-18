import { replayPath, readReplay } from "@/lib/replay-store";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ pstCode: string }> }) {
  const path = replayPath((await params).pstCode);
  if (!path) return new Response(null, { status: 404 });
  try {
    const bytes = await readReplay(path);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=60",
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
