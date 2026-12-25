import Link from "@/components/ui/link";
import { EmptyState, TextLink } from "@/components/ui/primitives";
import { UmbDegradedBanner, UmbSubnav } from "@/components/domain/umb/umb-subnav";

export function MatchUnavailable({ num, hintGameNo, reachable }: {
  num: number;
  hintGameNo: number | null;
  reachable: boolean;
}) {
  return (
    <>
      <div className="border-b border-border bg-card">
        <div className="wrap py-3">
          <UmbSubnav active="none" />
        </div>
      </div>
      <div className="wrap space-y-4 py-6 pb-12">
        <h1 className="sr-only">UMB Match #{num} Detail</h1>
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
        >
          <Link href="/umb" prefetch={false} className="hover:text-foreground">
            UMB Hub
          </Link>
          {hintGameNo !== null && (
            <>
              <span aria-hidden="true" className="text-border">/</span>
              <Link href={`/umb/tournaments/${hintGameNo}`} prefetch={false} className="hover:text-foreground">
                Tournament #{hintGameNo}
              </Link>
            </>
          )}
          <span aria-hidden="true" className="text-border">/</span>
          <span className="font-mono text-foreground">Match #{num}</span>
        </nav>

        {!reachable && (
          <UmbDegradedBanner message="SOOP Billiards match record API is currently unreachable or running in offline mode." />
        )}

        <EmptyState
          title="Match details unavailable"
          description={
            reachable
              ? "SOOP Billiards has not published player or scorecard data for this match yet."
              : "Unable to load match data while upstream feeds are offline."
          }
          action={
            <TextLink href={hintGameNo !== null ? `/umb/tournaments/${hintGameNo}` : "/umb/live"}>
              {hintGameNo !== null ? "Back to tournament" : "Back to UMB Live Arena"}
            </TextLink>
          }
        />
      </div>
    </>
  );
}
