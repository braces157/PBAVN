import Link from "@/components/ui/link";
import { matchContextHref } from "@/lib/match-href";
import { ArrowRight } from "lucide-react";
import { getPlayerMatchHistory } from "@/lib/pba/service";
import type { TourMatch } from "@/lib/pba/match-search";
import { average, shortName } from "@/lib/format";
import { cn } from "@/components/ui/primitives";

function normName(v: string): string {
  return v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/[^a-z0-9가-힣]/g, "");
}

function isMeeting(
  match: TourMatch,
  codeA: string,
  codeB: string,
  nameB: string,
): boolean {
  const hasA = match.sides.some((s) => s.memCode === codeA);
  if (!hasA) return false;
  const targetB = normName(nameB);
  return match.sides.some(
    (s) =>
      s.memCode === codeB ||
      (targetB.length >= 3 && normName(s.name).includes(targetB)),
  );
}

export function H2HMeetingsSkeleton() {
  return (
    <div className="mt-4 rounded-xl border border-border bg-card p-4" aria-hidden="true">
      <div className="h-3 w-40 animate-pulse rounded bg-secondary" />
      <div className="mt-3 space-y-2.5">
        {[0, 1].map((i) => (
          <div key={i} className="h-11 animate-pulse rounded-lg bg-secondary/60" />
        ))}
      </div>
    </div>
  );
}

/**
 * Streams clickable direct-meeting scorecards beneath the H2H aggregate card
 * by cross-filtering Player A's recorded tour matches against Player B.
 */
export async function H2HMeetings({
  codeA,
  nameAEn,
  nameAEnShort,
  nameA,
  codeB,
  nameB,
  pbaType,
  seasonCodes,
  expectedMatches = 0,
}: {
  codeA: string;
  nameAEn: string | null | undefined;
  nameAEnShort: string | null | undefined;
  nameA: string;
  codeB: string;
  nameB: string;
  pbaType: string;
  seasonCodes: string[];
  expectedMatches?: number;
}) {
  const scannedSeasons = seasonCodes.slice(0, 4);
  const isWindowLimited = seasonCodes.length > scannedSeasons.length;

  const histories = await Promise.all(
    scannedSeasons.map((seasonCode) =>
      getPlayerMatchHistory({
        memCode: codeA,
        nameEn: nameAEn,
        nameEnShort: nameAEnShort,
        seasonCode,
        pbaType,
      }).catch(() => null),
    ),
  );

  const seen = new Set<string>();
  const meetings: TourMatch[] = [];
  for (const hist of histories) {
    if (!hist) continue;
    for (const m of hist.matches) {
      if (seen.has(m.pstCode)) continue;
      if (isMeeting(m, codeA, codeB, nameB)) {
        seen.add(m.pstCode);
        meetings.push(m);
      }
    }
  }

  if (meetings.length === 0) {
    if (expectedMatches <= 0) return null;
    return (
      <div className="mt-4 rounded-xl border border-border bg-card px-5 py-3.5 text-xs text-muted-foreground">
        <p className="font-semibold text-foreground">Individual meeting scorecards unavailable</p>
        <p className="mt-1">
          {isWindowLimited
            ? `Recorded scorecards are scanned across the latest ${scannedSeasons.length} seasons; earlier direct meetings are reflected in the aggregate totals above.`
            : "The scoring terminal did not return individual turn-by-turn cards for these meetings, though aggregate totals above remain official."}
        </p>
      </div>
    );
  }

  const rawShortA = shortName(nameA);
  const rawShortB = shortName(nameB);
  const [labelA, labelB] =
    rawShortA.toLowerCase() !== rawShortB.toLowerCase()
      ? [rawShortA, rawShortB]
      : [nameA, nameB];

  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/40 px-5 py-2.5">
        <span className="text-xs font-semibold text-foreground">
          Recorded Meeting Scorecards
          <span className="mono ml-2 font-normal text-muted-foreground">({meetings.length})</span>
        </span>
        <span className="text-[12px] text-muted-foreground">
          {isWindowLimited
            ? `Scorecards from latest ${scannedSeasons.length} seasons · Click for turn-by-turn card`
            : "Click any match for turn-by-turn card"}
        </span>
      </div>
      <ul className="divide-y divide-border/70">
        {meetings.map((m) => {
          const sideA = m.sides.find((s) => s.memCode === codeA) ?? m.sides[0];
          const sideB = m.sides.find((s) => s !== sideA) ?? m.sides[1];
          const href = matchContextHref(m.pstCode, { tour: m.tourCode, round: m.round });
          return (
            <li key={`${m.tourCode}-${m.pstCode}`}>
              <Link
                href={href}
                className="group flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-accent/50 hover:no-underline"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-foreground">
                    {m.tourTitle || `Tour #${m.tourCode}`}
                  </div>
                  <div className="mono mt-0.5 text-[12px] text-muted-foreground">
                    {m.round}
                    {m.tourStartDate ? ` · ${m.tourStartDate.slice(0, 7)}` : ""}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={cn(
                        "font-medium",
                        sideA?.won ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-muted-foreground",
                      )}
                    >
                      {labelA}
                    </span>
                    <span className="mono inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 font-semibold text-foreground">
                      <span>{sideA?.sets ?? "–"}</span>
                      <span className="opacity-40">–</span>
                      <span>{sideB?.sets ?? "–"}</span>
                    </span>
                    <span
                      className={cn(
                        "font-medium",
                        sideB?.won ? "font-semibold text-amber-700 dark:text-amber-400" : "text-muted-foreground",
                      )}
                    >
                      {labelB}
                    </span>
                  </div>

                  {(sideA?.average != null || sideB?.average != null) && (
                    <span className="mono hidden text-[12px] text-muted-foreground sm:inline">
                      AVG {average(sideA?.average ?? 0)} / {average(sideB?.average ?? 0)}
                    </span>
                  )}

                  <ArrowRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
