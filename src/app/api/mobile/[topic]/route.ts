import { NextResponse } from "next/server";
import { hasSafeQueryShape, isValidMemCode, isValidPstCode, isValidSeqId } from "@/lib/security";
import { trackFailures, getRequestFailures } from "@/lib/pba/failures";
import { rankings, records } from "@/lib/mobile/standings";
import { athlete, comparison, worldPlayer } from "@/lib/mobile/athletes";
import { calendar, event, schedule, worldEvent } from "@/lib/mobile/tournaments";
import { fixture, teams } from "@/lib/mobile/teams";
import { broadcasts, score, worldScore } from "@/lib/mobile/score";
import { about, article, news } from "@/lib/mobile/media";
import type { Page, Params } from "@/lib/mobile/presentation";

export const dynamic = "force-dynamic";

const pages = new Map<string, (q: Params) => Promise<Page>>([
  ["calendar",calendar], ["schedule",schedule], ["event",event], ["world-event",worldEvent], ["world-schedule",worldEvent],
  ["rankings",rankings], ["records",records], ["teams",teams], ["fixture",fixture],
  ["score",score], ["world-score",worldScore], ["watch",broadcasts],
  ["athlete",athlete], ["world-player",worldPlayer], ["compare",comparison],
  ["news",news], ["article",article], ["about",about],
]);
const isUmbId = (id: string) => /^\d{1,10}$/.test(id) && Number(id) > 0;
const ids: Record<string, (id: string) => boolean> = {
  athlete: isValidMemCode,
  event: (id) => /^tour\d{6,22}$/.test(id),
  article: isValidSeqId,
  score: isValidPstCode,
  fixture: isValidPstCode,
  "world-score": isUmbId,
  "world-event": isUmbId,
  "world-player": isUmbId,
};

export async function GET(request: Request, { params }: { params: Promise<{ topic: string }> }) {
  const { topic } = await params;
  const load = pages.get(topic);
  if (!load) return NextResponse.json({ error:"Unknown section" },{ status:404 });
  const search = new URL(request.url).searchParams;
  if (!hasSafeQueryShape(search, { maxEntries: 14, maxKeyLength: 20, maxValueLength: 100 })) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }
  const q: Params = Object.fromEntries(search);
  if ((ids[topic] && !ids[topic](q.id ?? "")) ||
    (q.game !== undefined && !isUmbId(q.game)) ||
    (topic === "world-schedule" && q.id !== undefined && !isUmbId(q.id)) ||
    (topic === "compare" && (!isValidMemCode(q.a) || !isValidMemCode(q.b) || q.a === q.b))) {
    return NextResponse.json({ error:"Invalid selection" },{ status:400 });
  }
  return trackFailures(async () => {
    try {
      const page = await load(q);
      page.sections = page.sections.filter(s => s.rows.length);
      page.filters = page.filters?.filter(f => f.options.length || f.key === "day");
      if (getRequestFailures().length) page.partial = true;
      const ttl = page.refresh ? Math.min(30,page.refresh) : 300;
      return NextResponse.json(page, { headers: {
        "Cache-Control": page.partial ? "no-store" : "public, max-age=0, s-maxage=" + ttl + ", stale-while-revalidate=" + ttl,
      } });
    } catch (error) {
      console.error("Mobile section failed",topic,error instanceof Error ? error.message : "Unexpected response");
      return NextResponse.json({ error:"Source unavailable" },{ status:502,headers:{"Cache-Control":"no-store"} });
    }
  });
}
