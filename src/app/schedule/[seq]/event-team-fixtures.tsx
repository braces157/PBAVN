import Link from "@/components/ui/link";
import type { EventData } from "./load-event";
import { EmptyState, Panel } from "@/components/ui/primitives";
import { FixtureBoard, type FixtureClub } from "@/components/domain/fixture-board";

export function TeamFixturesPanel({
  teamEvent,
  matchCode,
  today,
}: {
  teamEvent: EventData["teamEvent"];
  matchCode: string;
  today: string;
}) {
  if (!teamEvent || teamEvent.fixtures.length === 0) {
    return (
      <Panel title="Fixtures" meta="0">
        <EmptyState
          className="border-0"
          title="Fixtures not published yet"
          description={
            matchCode
              ? "The team-league terminal has no fixture list for this round."
              : "This round's fixtures appear here once published."
          }
        />
      </Panel>
    );
  }

  const { fixtures, clubs, seasonCode, round } = teamEvent;
  const played = fixtures.filter((fixture) => fixture.played).length;
  const clubRecord: Record<string, FixtureClub> = Object.fromEntries(clubs);

  return (
    <Panel
      className="overflow-clip"
      title={`Round ${round.라운드} Fixtures`}
      meta={`${fixtures.length} matches · ${played} final${fixtures.length - played > 0 ? ` · ${fixtures.length - played} upcoming` : ""}`}
      action={
        <Link
          href={`/teams/matches?season=${encodeURIComponent(seasonCode)}&round=${round.라운드코드}`}
          className="inline-flex min-h-[38px] items-center text-xs font-semibold text-[var(--pba)] transition-colors hover:underline sm:min-h-[32px]"
        >
          Team League view →
        </Link>
      }
    >
      <FixtureBoard
        fixtures={fixtures}
        clubs={clubRecord}
        season={seasonCode}
        round={String(round.라운드코드)}
        today={today}
      />
    </Panel>
  );
}
