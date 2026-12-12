import { NextResponse } from "next/server";
import { getDayBoard } from "@/lib/pba/matches-on-day";
import { kstDay, shiftIsoDay } from "@/lib/format";

export const dynamic = "force-dynamic";

export interface UpcomingLite {
  circuit?: string;
  eventId?: string;
  eventTitle?: string;
  day: "today" | "tomorrow";
  iso: string;
  clock: string;
  round: string;
  href: string;
  sides: { name: string; memCode: string | null; nation?: string | null }[];
}

let cached: { dayKey: string; json: string; freshUntil: number; staleUntil: number } | null = null;
let inFlight: { dayKey: string; promise: Promise<string> } | null = null;

async function buildUpcomingJson(today: string): Promise<string> {
  const tomorrow = shiftIsoDay(today, 1);
  const [todayBoard, tomorrowBoard] = await Promise.all([
    getDayBoard(today),
    getDayBoard(tomorrow),
  ]);

  const toLite = (
    day: "today" | "tomorrow",
    iso: string,
    list: typeof todayBoard.matches,
  ): UpcomingLite[] =>
    list
      .filter((m) => m.state === "next" || m.state === "live")
      .map((m) => ({
        day,
        iso,
        ...(m.event ? { circuit: m.event.league, eventId: m.event.id, eventTitle: m.event.title } : {}),
        clock: m.clock ?? "",
        round: m.round,
        href:
          m.href ??
          (m.pstCode
            ? `/matches/${encodeURIComponent(m.pstCode)}${m.state === "live" ? "?live=1" : ""}`
            : `/schedule?day=${iso}`),
        sides: [
          {
            name: m.home,
            memCode: m.homeMemCode ?? null,
            ...(m.homeNation ? { nation: m.homeNation } : {}),
          },
          {
            name: m.away,
            memCode: m.awayMemCode ?? null,
            ...(m.awayNation ? { nation: m.awayNation } : {}),
          },
        ],
      }));

  const matches = [
    ...toLite("today", today, todayBoard.matches),
    ...toLite("tomorrow", tomorrow, tomorrowBoard.matches),
  ];
  const json = JSON.stringify({ today, tomorrow, matches });
  const now = Date.now();
  cached = { dayKey: today, json, freshUntil: now + 120_000, staleUntil: now + 3_600_000 };
  return json;
}

export async function GET() {
  const now = Date.now();
  const today = kstDay();

  if (cached && cached.dayKey === today && cached.staleUntil > now) {
    if (cached.freshUntil <= now && (!inFlight || inFlight.dayKey !== today)) {
      const promise = buildUpcomingJson(today).finally(() => {
        if (inFlight?.promise === promise) inFlight = null;
      });
      inFlight = { dayKey: today, promise };
    }
    return new NextResponse(cached.json, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=600",
      },
    });
  }

  if (!inFlight || inFlight.dayKey !== today) {
    const promise = buildUpcomingJson(today).finally(() => {
      if (inFlight?.promise === promise) inFlight = null;
    });
    inFlight = { dayKey: today, promise };
  }

  const json = await inFlight.promise;
  return new NextResponse(json, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=600",
    },
  });
}
