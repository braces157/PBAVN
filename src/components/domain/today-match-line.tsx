import Link from "@/components/ui/link";
import { Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { KickoffTime } from "@/components/site/kickoff-time";
import { toIso2, type TodayMatchItem } from "./today-match-model";
import { SideRow } from "./today-match-side";
import { ScoreCell } from "./today-match-score";

export function MatchLine({
  match,
  day,
  highlightCountry,
}: {
  match: TodayMatchItem;
  day: string;
  highlightCountry: string | null;
}) {
  const drawn = match.homeWon && match.awayWon;
  const upcoming = match.state !== "final";
  const homeIso = toIso2(match.homeNation);
  const awayIso = toIso2(match.awayNation);
  const body = (
    <>
      <span className="flex w-[64px] shrink-0 flex-col items-start gap-0.5">
        {match.state === "live" ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
            <Radio className="size-3" />
            Live
          </span>
        ) : match.state === "final" ? (
          <span className="mono text-xs font-semibold leading-none text-foreground">FT</span>
        ) : (
          <span className="text-[12px] font-semibold leading-none text-muted-foreground">
            Scheduled
          </span>
        )}
        <span className="truncate text-[12px] font-medium text-muted-foreground">
          {shortRound(match.round)}
        </span>
      </span>

      <span className="min-w-0 flex-1 space-y-1">
        <SideRow
          name={match.home}
          nation={homeIso}
          highlighted={Boolean(highlightCountry && homeIso === highlightCountry)}
          won={match.homeWon && !drawn}
          dim={!upcoming && !match.homeWon && !drawn}
          average={upcoming ? null : match.homeAverage}
          highRun={upcoming ? null : match.homeHighRun}
          sideIndex={0}
        />
        <span className="sr-only"> vs </span>
        <SideRow
          name={match.away}
          nation={awayIso}
          highlighted={Boolean(highlightCountry && awayIso === highlightCountry)}
          won={match.awayWon && !drawn}
          dim={!upcoming && !match.awayWon && !drawn}
          average={upcoming ? null : match.awayAverage}
          highRun={upcoming ? null : match.awayHighRun}
          sideIndex={1}
        />
      </span>

      {match.state === "next" ? (
        <Badge variant="outline" className="mono shrink-0 text-[12px]">
          {match.clock ? <KickoffTime clock={match.clock} date={day} /> : "TBA"}
        </Badge>
      ) : (
        <span className="flex shrink-0 items-center gap-1.5">
          {!upcoming &&
            !match.isPointsFormat &&
            match.homeSets !== null &&
            match.awaySets !== null &&
            match.homeSets === 2 &&
            match.awaySets === 2 && (
              <span
                title="Decided by sudden-death shootout (2–2 tie)"
                className="rounded bg-amber-500/15 px-1 py-0.5 font-mono text-[12px] font-semibold uppercase text-amber-800 dark:text-amber-300"
              >
                SO
              </span>
            )}
          <span
            title={match.isPointsFormat ? "Points format match" : undefined}
            className="flex min-w-[36px] flex-col items-end justify-center gap-1"
          >
            <ScoreCell value={match.homeSets} won={match.homeWon} points={match.isPointsFormat} />
            <ScoreCell value={match.awaySets} won={match.awayWon} points={match.isPointsFormat} />
          </span>
        </span>
      )}
    </>
  );

  return (
    <li>
      {match.href ? (
        <Link
          prefetch={false}
          href={match.href}
          className="row-hover flex items-center gap-3 px-3.5 py-2.5"
        >
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-3.5 py-2.5">{body}</div>
      )}
    </li>
  );
}

function shortRound(round: string): string {
  const map: Record<string, string> = {
    Final: "Final",
    "Semi-final": "SF",
    "Quarter-final": "QF",
    "Round of 128": "R128",
    "Round of 256": "R256",
    "Round of 512": "R512",
    Qualifying: "Q",
    "Round of 64": "R64",
    "Round of 32": "R32",
    "Round of 16": "R16",
    "Team League": "TLG",
  };
  return map[round] ?? round;
}
