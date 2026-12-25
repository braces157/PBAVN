import { isValidMemCode } from "@/lib/security";
import { readQuery, type SearchParams } from "@/app/_lib/query";
import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { ArrowLeft, ArrowRight, Calendar, Clock, GitCompareArrows, Trophy } from "lucide-react";
import { calendarEvent } from "@/lib/pba/calendar";
import { getPlayerCached } from "@/lib/pba/service";
import { leagueByCode, normalizePlayer } from "@/lib/normalize";
import { circuitTone } from "@/lib/circuit-tone";
import { clockLabel, fmtRange, kstDay, stampDay } from "@/lib/format";
import { knownVenue } from "@/lib/venue";
import { KickoffTime } from "@/components/site/kickoff-time";
import { Chip, Panel, cn } from "@/components/ui/primitives";
import { PlayerAvatar } from "@/components/ui/avatar";
import { NationPlate } from "@/components/ui/media";

interface PageProps {
  searchParams: SearchParams<"seq" | "event" | "round" | "match" | "at" | "day" | "clock" | "home" | "away" | "a" | "b" | "table">;
}

const SAFE_CODE = /^[A-Za-z0-9_-]{1,36}$/;

function cleanText(value: string | undefined, maxLen = 120): string {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const sp = await readQuery(searchParams);
  const home = cleanText(sp.home, 60) || "TBD";
  const away = cleanText(sp.away, 60) || "TBD";
  const round = cleanText(sp.round, 40);
  const title = `${home} vs ${away}${round ? ` (${round})` : ""} — Scheduled Fixture`;
  return {
    title,
    description: `Scheduled 3-cushion fixture details, kickoff time, and tournament bracket context for ${home} vs ${away}.`,
  };
}

function parseFixtureKickoff(
  rawAt: string | null,
  rawDay: string,
  rawClock: string,
): { isoDay: string | null; clock: string | null } {
  if (rawAt && /T\d{2}:\d{2}/.test(rawAt)) {
    const parsed = new Date(rawAt);
    if (!Number.isNaN(parsed.getTime())) {
      const kstClock = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Seoul",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(parsed);
      return {
        isoDay: rawDay || kstDay(parsed),
        clock: rawClock || kstClock,
      };
    }
  }
  return {
    isoDay: rawDay || stampDay(rawAt) || null,
    clock: rawClock || clockLabel(rawAt) || null,
  };
}

export default async function FixturePage({ searchParams }: PageProps) {
  const sp = await readQuery(searchParams);
  const seq = sp.seq && SAFE_CODE.test(sp.seq) ? sp.seq : null;
  const entry = seq ? calendarEvent(seq) : null;
  const eventTitle = entry?.title || cleanText(sp.event, 120) || "Scheduled Tour Match";
  const league = entry ? leagueByCode(entry.league) : null;
  const round = cleanText(sp.round, 40) || "Scheduled";
  const matchNo = cleanText(sp.match, 20);
  const table = cleanText(sp.table, 24);
  const at = cleanText(sp.at, 32) || null;
  const { isoDay, clock } = parseFixtureKickoff(at, cleanText(sp.day, 12), cleanText(sp.clock, 12));

  const codeA = isValidMemCode(sp.a) ? sp.a : null;
  const codeB = isValidMemCode(sp.b) ? sp.b : null;

  const [rawA, rawB] = await Promise.all([
    codeA ? getPlayerCached(codeA).catch(() => null) : Promise.resolve(null),
    codeB ? getPlayerCached(codeB).catch(() => null) : Promise.resolve(null),
  ]);
  const playerA = rawA ? normalizePlayer(rawA) : null;
  const playerB = rawB ? normalizePlayer(rawB) : null;

  const homeName = playerA?.name || cleanText(sp.home, 60) || "TBD";
  const awayName = playerB?.name || cleanText(sp.away, 60) || "TBD";
  const compareHref =
    codeA && codeB
      ? `/compare?a=${encodeURIComponent(codeA)}&b=${encodeURIComponent(codeB)}`
      : null;
  const returnHref = seq ? `/schedule/${encodeURIComponent(seq)}` : isoDay ? `/schedule?day=${encodeURIComponent(isoDay)}` : "/schedule";
  const returnLabel = seq ? "Back to tournament bracket" : "Back to schedule";

  return (
    <div className="wrap pb-12 pt-5">
      <nav
        className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"
        aria-label="Breadcrumb"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={returnHref}
            className="inline-flex min-h-[32px] items-center gap-1.5 font-medium text-foreground transition-colors hover:text-[var(--pba)] hover:underline"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {returnLabel}
          </Link>
          <span aria-hidden="true" className="text-border">/</span>
          <span className="text-foreground">Fixture{matchNo ? ` #${matchNo}` : ""}</span>
        </div>
      </nav>

      <section
        aria-label="Scheduled fixture details"
        className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            {league && (
              <span
                className={cn(
                  "rounded-[4px] border px-1.5 py-0.5 text-[12px] font-bold uppercase tracking-wider",
                  circuitTone(league.code).badge,
                )}
              >
                {league.tag}
              </span>
            )}
            <h1 className="text-sm font-semibold text-foreground sm:text-base">{eventTitle}</h1>
            <Chip tone="amber">Scheduled</Chip>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
            <span>{round}</span>
            {matchNo && (
              <>
                <span aria-hidden="true" className="text-border">·</span>
                <span>Match #{matchNo}</span>
              </>
            )}
            {table && (
              <>
                <span aria-hidden="true" className="text-border">·</span>
                <span>{table}</span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 items-center gap-5 px-4 py-6 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:px-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <PlayerAvatar
              path={playerA?.photoPath}
              src={playerA?.photo}
              name={homeName}
              size="lg"
            />
            <div className="min-w-0">
              <p className="font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
                Player 1
              </p>
              {codeA ? (
                <Link
                  prefetch={false}
                  href={`/players/${encodeURIComponent(codeA)}`}
                  className="mt-0.5 block text-lg font-semibold leading-snug text-foreground hover:text-[var(--pba)] hover:underline"
                >
                  {homeName}
                </Link>
              ) : (
                <p className="mt-0.5 text-lg font-semibold leading-snug text-foreground">{homeName}</p>
              )}
              {playerA && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <NationPlate code={playerA.nation} />
                  {playerA.average > 0 && (
                    <span className="mono">AVG {playerA.average.toFixed(3)}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-secondary/40 px-4 py-3 text-center">
            <span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
              <Clock className="size-3.5" aria-hidden="true" />
              Kickoff
            </span>
            <div className="mt-1 font-mono text-base font-bold text-foreground">
              {clock ? (
                <KickoffTime clock={clock} date={isoDay} showDate="short" />
              ) : isoDay ? (
                <span>{isoDay}</span>
              ) : (
                <span>TBA</span>
              )}
            </div>
            <span className="mt-1 text-[12px] text-muted-foreground">
              Scorecard opens once play starts
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-3.5 sm:flex-row-reverse sm:text-right">
            <PlayerAvatar
              path={playerB?.photoPath}
              src={playerB?.photo}
              name={awayName}
              size="lg"
            />
            <div className="min-w-0">
              <p className="font-mono text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
                Player 2
              </p>
              {codeB ? (
                <Link
                  prefetch={false}
                  href={`/players/${encodeURIComponent(codeB)}`}
                  className="mt-0.5 block text-lg font-semibold leading-snug text-foreground hover:text-[var(--pba)] hover:underline"
                >
                  {awayName}
                </Link>
              ) : (
                <p className="mt-0.5 text-lg font-semibold leading-snug text-foreground">{awayName}</p>
              )}
              {playerB && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:justify-end">
                  <NationPlate code={playerB.nation} />
                  {playerB.average > 0 && (
                    <span className="mono">AVG {playerB.average.toFixed(3)}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-secondary/25 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            {seq && (
              <Link
                href={`/schedule/${encodeURIComponent(seq)}`}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px]"
              >
                <Trophy className="size-3.5 text-muted-foreground" aria-hidden="true" />
                Open tournament bracket
              </Link>
            )}
            {isoDay && (
              <Link
                href={`/schedule?day=${encodeURIComponent(isoDay)}`}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:no-underline sm:min-h-[32px]"
              >
                <Calendar className="size-3.5 text-muted-foreground" aria-hidden="true" />
                Day schedule ({isoDay})
              </Link>
            )}
          </div>

          {compareHref && (
            <Link
              href={compareHref}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 hover:no-underline sm:min-h-[32px]"
            >
              <GitCompareArrows className="size-3.5" aria-hidden="true" />
              Compare H2H
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </section>

      {entry && (
        <div className="mt-5">
          <Panel title="Tournament context" meta={fmtRange(entry.start, entry.end)}>
            <dl className="grid grid-cols-1 gap-px bg-border/70 sm:grid-cols-3">
              <div className="bg-card px-4 py-3">
                <dt className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">Event</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{entry.title}</dd>
              </div>
              <div className="bg-card px-4 py-3">
                <dt className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">Venue</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{knownVenue(entry.venue) ?? "Not announced yet"}</dd>
              </div>
              <div className="bg-card px-4 py-3">
                <dt className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">Prize pool</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{entry.prizePool}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      )}
    </div>
  );
}
