import Link from "@/components/ui/link";
import type { BracketMatch } from "@/lib/pba/bracket";
import type { TeamFixture } from "@/lib/pba/team-matches";
import { calendarEvents, type CalendarEvent } from "@/lib/pba/calendar";
import { leagueByCode } from "@/lib/normalize";
import { dayOfEvent, fmtRange, stampDay } from "@/lib/format";
import { Radio } from "lucide-react";
import { LiveChip, Panel, TextLink, cn } from "@/components/ui/primitives";
import { groupFixturesByMatchday } from "@/lib/team-fixtures";

export function DaysPanel({
  entry,
  keys,
  today,
  fixtures = [],
  matches = [],
}: {
  entry: CalendarEvent;
  keys: string[];
  today: string;
  fixtures?: TeamFixture[];
  matches?: BracketMatch[];
}) {
  if (keys.length === 0) return null;
  const countByDay = new Map<string, number>();
  if (fixtures.length > 0) {
    for (const g of groupFixturesByMatchday(fixtures, { order: "asc" })) {
      if (g.key !== "tbd") countByDay.set(g.key, g.rows.length);
    }
  } else if (matches.length > 0) {
    for (const match of matches) {
      const day = stampDay(match.scheduledAt);
      if (day) countByDay.set(day, (countByDay.get(day) ?? 0) + 1);
    }
  }
  return (
    <Panel title="Competition days" meta={String(keys.length)}>
      <ul className="divide-y divide-border/60">
        {keys.map((key) => {
          const index = dayOfEvent(key, entry.start, entry.end) ?? 0;
          const isToday = key === today;
          const matchCount = countByDay.get(key);
          return (
            <li key={key}>
              <Link
                href={`/schedule?season=${encodeURIComponent(entry.season)}&league=${encodeURIComponent(entry.league)}&day=${encodeURIComponent(key)}`}
                className={cn(
                  "flex min-h-[38px] items-center justify-between gap-2 px-4 py-2 text-xs transition-colors hover:bg-accent/50 hover:no-underline sm:min-h-0",
                  isToday && "bg-secondary/70",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span className="w-4 text-right font-mono text-[12px] font-semibold tabular-nums text-muted-foreground">
                    {index}
                  </span>
                  <span className={cn("font-mono tabular-nums", isToday ? "font-semibold text-foreground" : "text-muted-foreground")}>
                    {keyLabel(key)}
                  </span>
                </span>
                {isToday ? (
                  <LiveChip label="Today" />
                ) : matchCount ? (
                  <span className="font-mono text-[12px] tabular-nums text-muted-foreground">
                    {matchCount}m
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function SiblingsPanel({ entry }: { entry: CalendarEvent }) {
  const league = leagueByCode(entry.league);
  const target = entry.start?.getTime() ?? 0;
  const nearby = calendarEvents()
    .filter((event) => event.season === entry.season && event.league === entry.league && event.id !== entry.id)
    .sort((a, b) => {
      const at = a.start?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bt = b.start?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return Math.abs(at - target) - Math.abs(bt - target);
    })
    .slice(0, 5);

  return (
    <Panel title="Around this event">
      {nearby.length === 0 ? (
        <p className="px-4 py-3 text-xs text-muted-foreground">No other published events on this circuit.</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {nearby.map((sibling) => (
            <li key={sibling.id}>
              <Link
                href={`/schedule/${sibling.id}`}
                className="block px-4 py-2.5 transition-colors hover:bg-accent/50 hover:no-underline"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0 text-[14px] font-medium leading-snug text-foreground">
                    {sibling.title}
                  </span>
                  {sibling.status === "live" ? (
                    <Radio className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700 dark:text-red-400" aria-label="Live" />
                  ) : null}
                </span>
                <span className="mt-0.5 block font-mono text-[12px] tabular-nums text-muted-foreground">
                  {fmtRange(sibling.start, sibling.end)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="border-t border-border px-4 py-2.5">
        <TextLink href={`/schedule?season=${entry.season}&league=${entry.league}`}>
          All {league.name} events
        </TextLink>
      </div>
    </Panel>
  );
}

function keyLabel(key: string): string {
  return new Date(`${key}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}
