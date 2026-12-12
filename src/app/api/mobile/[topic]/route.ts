import { NextResponse } from "next/server";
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
const ids: Record<string, RegExp> = {
  athlete:/^M\d{1,12}$/, event:/^tour\d{6,22}$/, article:/^[A-Za-z0-9_-]{1,60}$/,
  score:/^\d{1,12}$/, fixture:/^\d{1,12}$/, "world-score":/^\d{1,10}$/, "world-event":/^\d{1,10}$/, "world-player":/^\d{1,10}$/,
};

export async function GET(request: Request, { params }: { params: Promise<{ topic: string }> }) {
  const { topic } = await params;
  const load = pages.get(topic);
  if (!load) return NextResponse.json({ error:"Unknown section" },{ status:404 });
  const search = new URL(request.url).searchParams;
  const q: Params = Object.fromEntries(search);
  if (search.size > 14 || [...search].some(([k,v]) => k.length > 20 || v.length > 100) ||
    (ids[topic] && !ids[topic].test(q.id || "")) || (q.game && !/^\d{1,10}$/.test(q.game)) ||
    (topic === "world-schedule" && q.id && !ids["world-event"].test(q.id)) ||
    (topic === "compare" && (!ids.athlete.test(q.a || "") || !ids.athlete.test(q.b || "") || q.a === q.b))) {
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
