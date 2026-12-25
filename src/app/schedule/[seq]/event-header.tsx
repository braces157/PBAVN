import Link from "@/components/ui/link";
import type { CalendarEvent } from "@/lib/pba/calendar";
import { leagueByCode, type EventStatus } from "@/lib/normalize";
import { circuitTone } from "@/lib/circuit-tone";
import { dayCount, fmtRange } from "@/lib/format";
import { ArrowRight, ChevronDown, ExternalLink } from "lucide-react";
import { knownVenue } from "@/lib/venue";
import { EventCrest } from "@/components/ui/media";
import { LiveChip, TabStrip, cn } from "@/components/ui/primitives";
import { ShareButton } from "@/components/ui/share-button";
import type { Tab } from "./load-event";

export function EventHeader({
  entry,
  seq,
  tab,
  matchCount,
  bracketCount,
  standingsCount,
  hasMatchCode,
  today,
  keys,
  sisterEvent,
}: {
  entry: CalendarEvent;
  seq: string;
  tab: Tab;
  matchCount: number;
  bracketCount: number;
  standingsCount: number;
  hasMatchCode: boolean;
  today: string;
  keys: string[];
  sisterEvent: CalendarEvent | null;
}) {
  const league = leagueByCode(entry.league);
  const days = dayCount(entry.start, entry.end);
  const dayNumber = keys.includes(today) ? keys.indexOf(today) + 1 : null;
  const leagueDot = circuitTone(entry.league).dot;

  return (
    <header className="border-b border-border bg-card">
      <div className="wrap">
        <nav className="flex flex-wrap items-center gap-x-1.5 gap-y-1 py-3 text-xs text-muted-foreground" aria-label="Breadcrumb">
          <Link href="/tournaments" className="inline-flex min-h-[38px] items-center transition-colors hover:text-foreground sm:min-h-0">
            Tournaments
          </Link>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Separator />
            <Link
              href={`/tournaments?league=${entry.league}`}
              className="inline-flex min-h-[38px] items-center transition-colors hover:text-foreground sm:min-h-0"
            >
              {league.name}
            </Link>
          </span>
          <span className="hidden items-center gap-1.5 whitespace-nowrap sm:inline-flex">
            <Separator />
            <Link
              href={`/tournaments?season=${entry.season}&league=${entry.league}`}
              className="inline-flex min-h-[38px] items-center transition-colors hover:text-foreground sm:min-h-0"
            >
              {entry.season}–{Number(entry.season) + 1}
            </Link>
          </span>
          <span className="hidden min-w-0 items-center gap-1.5 whitespace-nowrap sm:inline-flex">
            <Separator />
            <span className="max-w-[240px] truncate text-foreground sm:max-w-[300px]">{entry.title}</span>
          </span>
        </nav>

        <div className="flex flex-wrap items-start gap-x-4 gap-y-3 pb-4 pt-1">
          <EventCrest
            src={entry.logo}
            name={entry.sponsor !== "—" ? entry.sponsor : entry.title}
            league={entry.league}
            size="lg"
          />
          <div className="min-w-0 flex-1 basis-[200px] sm:basis-[320px]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold uppercase tracking-[0.08em] text-foreground">
                <span className={cn("h-2 w-2 rounded-full", leagueDot)} aria-hidden="true" />
                {league.name}
              </span>
              <span aria-hidden="true" className="text-border">·</span>
              <StatusKicker status={entry.status} dayNumber={dayNumber} />
              {days && (
                <>
                  <span aria-hidden="true" className="text-border">·</span>
                  <span className="text-muted-foreground">{days}-day event</span>
                </>
              )}
            </div>
            <h1 className="mt-1.5 max-w-3xl text-balance text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {entry.title}
            </h1>
            <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
              {fmtRange(entry.start, entry.end)}
              {knownVenue(entry.venue) && (
                <>
                  <span className="mx-1.5 text-border">·</span>
                  <span className="font-sans">{entry.venue}</span>
                </>
              )}
              {entry.sponsor !== "—" && (
                <>
                  <span className="mx-1.5 text-border">·</span>
                  <span className="font-sans">Presented by {entry.sponsor}</span>
                </>
              )}
            </p>
          </div>

          <div className="relative flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
            {sisterEvent && (
              <Link
                href={`/schedule/${sisterEvent.id}`}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-secondary px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px]"
              >
                {sisterEvent.league === "LPBA1" ? "LPBA sister event" : "PBA sister event"}
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </Link>
            )}
            {entry.guideUrl && (
              <a
                href={entry.guideUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="hidden min-h-[38px] items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 hover:no-underline sm:inline-flex sm:min-h-[32px]"
              >
                Event guide
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            <ShareButton title={`${entry.title} — PBA Hub`} text={`${entry.title} (${fmtRange(entry.start, entry.end)})`} />
            <a
              href="https://www.pbatour.org/en/tournament/schedule/index"
              target="_blank"
              rel="noreferrer noopener"
              className="hidden min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:inline-flex sm:min-h-[32px]"
            >
              pbatour.org
              <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </a>
            <details className="group sm:hidden">
              <summary className="inline-flex min-h-[38px] cursor-pointer list-none items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground [&::-webkit-details-marker]:hidden">
                Links
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
                {[
                  ...(entry.guideUrl ? [{ href: entry.guideUrl, label: "Event guide" }] : []),
                  { href: "https://www.pbatour.org/en/tournament/schedule/index", label: "pbatour.org" },
                ].map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex min-h-11 items-center justify-between px-3 text-xs font-medium text-foreground hover:bg-accent hover:no-underline"
                  >
                    {link.label}
                    <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </details>
          </div>
        </div>

        <TabStrip
          items={[
            entry.league === "TLG"
              ? {
                  href: `/schedule/${seq}`,
                  label: "Fixtures",
                  active: tab === "fixtures",
                  count: matchCount || undefined,
                }
              : {
                  href: `/schedule/${seq}`,
                  label: "Bracket",
                  active: tab === "bracket",
                  count: bracketCount || undefined,
                },
            ...(entry.league === "TLG" && standingsCount > 0
              ? [
                  {
                    href: `/schedule/${seq}?tab=standings`,
                    label: "Standings",
                    active: tab === "standings",
                    count: standingsCount,
                  },
                ]
              : entry.league !== "TLG" && hasMatchCode
                ? [
                    {
                      href: `/schedule/${seq}?tab=standings`,
                      label: "Results",
                      active: tab === "standings",
                    },
                  ]
                : []),
            { href: `/schedule/${seq}?tab=overview`, label: "Overview", active: tab === "overview" },
          ]}
        />
      </div>
    </header>
  );
}

function Separator() {
  return (
    <span aria-hidden="true" className="text-border">
      /
    </span>
  );
}

function StatusKicker({ status, dayNumber }: { status: EventStatus; dayNumber: number | null }) {
  if (status === "live") {
    return <LiveChip label={dayNumber ? `Live · day ${dayNumber}` : "In progress"} />;
  }
  if (status === "upcoming") {
    return (
      <span className="font-mono font-semibold uppercase tracking-[0.08em] text-[var(--pba)]">
        Upcoming
      </span>
    );
  }
  return (
    <span className="font-mono font-medium uppercase tracking-[0.08em] text-muted-foreground">
      Completed
    </span>
  );
}
