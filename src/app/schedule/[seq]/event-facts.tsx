import type { CalendarEvent } from "@/lib/pba/calendar";
import { leagueByCode } from "@/lib/normalize";
import { fmtRange } from "@/lib/format";
import { knownVenue } from "@/lib/venue";
import { Panel } from "@/components/ui/primitives";

export function EventQuickFacts({ event, days }: { event: CalendarEvent; days: number | null }) {
  const rows = [
    { label: "Prize pool", value: event.prizePool },
    { label: "Defending champ", value: event.defendingChampion },
    { label: "Duration", value: days ? `${days} days` : "—" },
    { label: "Season", value: `${event.season}–${Number(event.season) + 1}` },
  ].filter((row) => row.value && row.value !== "—");

  if (rows.length === 0) return null;

  return (
    <Panel title="Event info">
      <dl className="divide-y divide-border/60">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
            <dt className="shrink-0 text-xs text-muted-foreground">{row.label}</dt>
            <dd className="text-right font-mono text-xs font-medium tabular-nums text-foreground">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function OverviewPanel({
  event,
  facts,
  days,
}: {
  event: CalendarEvent;
  facts: { label: string; value: string }[];
  days: number | null;
}) {
  const rows = [
    { label: "Circuit", value: leagueByCode(event.league).name },
    { label: "Season", value: `${event.season}–${Number(event.season) + 1}` },
    { label: "Venue", value: knownVenue(event.venue) },
    { label: "Dates", value: fmtRange(event.start, event.end) },
    { label: "Duration", value: days ? `${days} days` : "—" },
    { label: "Presenter", value: event.sponsor },
    { label: "Prize pool", value: event.prizePool },
    ...facts,
  ].filter((row) => row.value && row.value !== "—");

  return (
    <Panel title="Event specifications">
      <dl className="divide-y divide-border/60">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-6 px-4 py-3">
            <dt className="shrink-0 text-xs text-muted-foreground">{row.label}</dt>
            <dd className="text-right text-sm font-medium leading-snug text-foreground">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
