import { knownVenue } from "@/lib/venue";
import Link from "@/components/ui/link";
import { ArrowRight, Trophy } from "lucide-react";
import { cn } from "@/components/ui/primitives";
import { SafeImage } from "@/components/ui/safe-image";
import { eventArtSrcSet, eventArtUrl } from "@/lib/event-art";
import { KickoffTime } from "@/components/site/kickoff-time";
import { clockLabel, fmtRange, stampDay } from "@/lib/format";
import type { CalendarEvent } from "@/lib/pba/calendar";

export interface NextFixture {
  home: string;
  away: string;
  homeLogo?: string | null;
  awayLogo?: string | null;
  at: string | null;
  label: string;
  href: string | null;
  compareHref?: string | null;
}

export interface CompletedChampion {
  name: string;
  href: string | null;
  meta?: string | null;
  logo?: string | null;
  eyebrow?: string;
}

export function NowNextStrip({
  event,
  live,
  next,
}: {
  event: CalendarEvent;
  live: React.ReactNode;
  next: NextFixture | null;
}) {
  return (
    <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-[1.1fr_1fr_0.9fr]">
      {live}

      <div className="bg-card px-4 py-3.5">
        <p className="flex items-center gap-1.5 font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          Up next
        </p>
        {next ? (
          <>
            <p className="mt-2 flex min-w-0 items-center gap-1.5 text-sm font-medium leading-tight text-foreground">
              <SideLogo logo={next.homeLogo} name={next.home} />
              <span className="min-w-0 truncate">{next.home}</span>
              <span className="shrink-0 font-mono text-[12px] font-medium uppercase text-muted-foreground">
                vs
              </span>
              <SideLogo logo={next.awayLogo} name={next.away} />
              <span className="min-w-0 truncate">{next.away}</span>
            </p>
            <p className="mt-1.5 flex flex-wrap items-baseline gap-1.5 font-mono text-xs leading-snug tabular-nums">
              {(() => {
                const clock =
                  clockLabel(next.at) ?? (/\b(\d{1,2}:\d{2})\b/.exec(next.label)?.[1] ?? null);
                const isoDay = stampDay(next.at);
                const dayPrefix = clock
                  ? next.label.replace(/\s*\b\d{1,2}:\d{2}\b/, "").trim()
                  : next.label;
                return (
                  <>
                    {dayPrefix ? (
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {dayPrefix}
                      </span>
                    ) : null}
                    {clock ? (
                      <KickoffTime
                        clock={clock}
                        date={isoDay}
                        className={
                          dayPrefix
                            ? "text-muted-foreground"
                            : "font-semibold text-emerald-700 dark:text-emerald-400"
                        }
                      />
                    ) : null}
                  </>
                );
              })()}
            </p>
            {(next.href || next.compareHref) ? (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {next.href && (
                  <Link
                    href={next.href}
                    className="inline-flex min-h-[38px] items-center gap-1 text-xs font-medium text-foreground transition-colors hover:text-muted-foreground hover:no-underline sm:min-h-[28px]"
                  >
                    Open fixture
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
                {next.compareHref && (
                  <Link
                    href={next.compareHref}
                    className="inline-flex min-h-[38px] items-center gap-1 text-xs font-medium text-[var(--pba)] transition-colors hover:underline sm:min-h-[28px]"
                  >
                    Compare H2H
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            ) : null}
          </>
        ) : (
          <p className="mt-2 text-xs leading-snug text-muted-foreground">
            {event.status === "completed"
              ? "Every fixture published for this event has concluded."
              : "No fixture published yet. The draw appears as soon as the association posts it."}
          </p>
        )}
      </div>

      <div className="bg-card px-4 py-3.5">
        <p className="font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
          Event window
        </p>
        <p className="mt-2 font-mono text-sm font-semibold leading-tight tabular-nums text-foreground">
          {fmtRange(event.start, event.end)}
        </p>
        {knownVenue(event.venue) && (
          <p className="mt-1 line-clamp-2 text-xs leading-snug text-muted-foreground">{event.venue}</p>
        )}
        {event.entrants.players || event.entrants.teams ? (
          <p className="mt-1.5 font-mono text-xs tabular-nums text-muted-foreground">
            {event.entrants.teams
              ? `${event.entrants.teams} teams${event.entrants.players ? ` · ${event.entrants.players} players` : ""}`
              : `${event.entrants.players} players`}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function CompletedEventSummary({
  event,
  champion,
  matchCount,
  drawLabel,
  standingsHref,
}: {
  event: CalendarEvent;
  champion: CompletedChampion | null;
  matchCount: number;
  drawLabel: string;
  standingsHref?: string | null;
}) {
  const isTeam = event.league === "TLG";
  const countText =
    matchCount > 0
      ? `${matchCount.toLocaleString("en-US")} ${isTeam ? (matchCount === 1 ? "fixture" : "fixtures") : matchCount === 1 ? "match" : "matches"}`
      : "Finalized stop";
  const hasPrize = Boolean(event.prizePool && event.prizePool !== "—");

  return (
    <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-[1.15fr_1fr_0.95fr]">
      <div className="bg-card px-4 py-3.5">
        <p className="flex items-center gap-1.5 font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
          <Trophy className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
          {champion?.eyebrow ?? (champion ? "Champion" : "Tournament status")}
        </p>
        {champion ? (
          <>
            <p className="mt-2 flex min-w-0 items-center gap-2 text-sm font-semibold leading-tight text-foreground">
              {champion.logo ? <SideLogo logo={champion.logo} name={champion.name} /> : null}
              {champion.href ? (
                <Link href={champion.href} className="min-w-0 truncate hover:underline">
                  {champion.name}
                </Link>
              ) : (
                <span className="min-w-0 truncate">{champion.name}</span>
              )}
            </p>
            {champion.meta ? (
              <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
                {champion.meta}
              </p>
            ) : null}
            {standingsHref ? (
              <Link
                href={standingsHref}
                className="mt-2 inline-flex min-h-[38px] items-center gap-1 text-xs font-medium text-foreground transition-colors hover:text-muted-foreground hover:no-underline sm:min-h-0"
              >
                {isTeam ? "Round standings" : "Full results"}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </>
        ) : (
          <>
            <p className="mt-2 text-sm font-medium leading-snug text-foreground">
              Tournament concluded
            </p>
            <p className="mt-1 text-xs leading-snug text-muted-foreground">
              All published rounds and scorecards for this event are final.
            </p>
            {standingsHref ? (
              <Link
                href={standingsHref}
                className="mt-2 inline-flex min-h-[38px] items-center gap-1 text-xs font-medium text-foreground transition-colors hover:text-muted-foreground hover:no-underline sm:min-h-0"
              >
                {isTeam ? "Round standings" : "View results"}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </>
        )}
      </div>

      <div className="bg-card px-4 py-3.5">
        <p className="font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
          {isTeam ? "Round summary" : "Completed draw"}
        </p>
        <p className="mt-2 font-mono text-sm font-semibold leading-tight tabular-nums text-foreground">
          {countText}
        </p>
        <p className="mt-1 text-xs leading-snug text-muted-foreground">{drawLabel}</p>
        {knownVenue(event.venue) ? (
          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{event.venue}</p>
        ) : null}
      </div>

      <div className="bg-card px-4 py-3.5">
        <p className="font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
          {hasPrize ? "Dates & purse" : "Event window"}
        </p>
        <p className="mt-2 font-mono text-sm font-semibold leading-tight tabular-nums text-foreground">
          {fmtRange(event.start, event.end)}
        </p>
        {hasPrize ? (
          <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-foreground/90">
            {event.prizePool}
          </p>
        ) : event.sponsor !== "—" ? (
          <p className="mt-1 line-clamp-2 text-xs leading-snug text-muted-foreground">
            Presented by {event.sponsor}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function LiveIdle({
  href = "/live",
  unavailable = false,
  status = "live",
}: {
  href?: string;
  unavailable?: boolean;
  status?: "live" | "upcoming" | "completed";
}) {
  if (status === "completed") {
    return (
      <div className="bg-card px-4 py-3.5">
        <p className="flex items-center gap-1.5 font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          Tournament status
        </p>
        <p className="mt-2 text-sm font-medium leading-snug text-foreground">
          Tournament concluded
        </p>
        <p className="mt-1 text-xs leading-snug text-muted-foreground">
          All published rounds and scorecards for this event are final.
        </p>
        <Link
          href={href}
          className="mt-2 inline-flex min-h-[38px] items-center gap-1 text-xs font-medium text-foreground transition-colors hover:text-muted-foreground hover:no-underline sm:min-h-0"
        >
          Live match centre
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-card px-4 py-3.5">
      <p className="flex items-center gap-1.5 font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
        <span
          className={cn("inline-block h-1.5 w-1.5 rounded-full", unavailable ? "bg-red-500" : "bg-muted-foreground")}
          aria-hidden="true"
        />
        {unavailable ? "Feed unreachable" : status === "upcoming" ? "Upcoming event" : "On table"}
      </p>
      <p className="mt-2 text-sm font-medium leading-snug text-foreground">
        {unavailable
          ? "Scoring board did not answer"
          : status === "upcoming"
            ? "Play has not started yet"
            : "Between sessions — no table in play"}
      </p>
      <p className="mt-1 text-xs leading-snug text-muted-foreground">
        {unavailable
          ? "The live feed could not be reached for this render. Check the match centre directly."
          : status === "upcoming"
            ? "Live tables will appear here once the first session begins."
            : "The association's scoring terminal reports no active table right now."}
      </p>
      <Link
        href={href}
        className="mt-2 inline-flex min-h-[38px] items-center gap-1 text-xs font-medium text-foreground transition-colors hover:text-muted-foreground hover:no-underline sm:min-h-0"
      >
        Match centre
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

function SideLogo({ logo, name }: { logo?: string | null; name: string }) {
  const fallback = (
    <span
      aria-hidden="true"
      className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-secondary text-[8px] font-semibold text-muted-foreground"
    >
      {name.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2).toUpperCase() || "–"}
    </span>
  );
  if (!logo) return fallback;
  return (
    <SafeImage
      src={eventArtUrl(logo, 16) ?? logo}
      srcSet={eventArtSrcSet(logo, [32, 48])}
      alt=""
      loading="lazy"
      className="h-4 w-4 shrink-0 rounded object-contain"
      fallback={fallback}
    />
  );
}
