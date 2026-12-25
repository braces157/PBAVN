import Link from "@/components/ui/link";
import { ShareButton } from "@/components/ui/share-button";
import { type MatchDetail } from "./match-loader.server";

export function MatchNavigation({ detail }: { detail: MatchDetail }) {
  const {
    num, gameNo, p1, p2, isLive, isUpcoming, displayGameTitle, name1, name2, totalInningsLabel,
  } = detail;
  return (
    <nav
      aria-label="Breadcrumb"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Link href="/umb" prefetch={false} className="transition-colors hover:text-foreground">
          UMB Hub
        </Link>
        <span aria-hidden="true" className="text-border">/</span>
        {gameNo !== null ? (
          <Link
            href={`/umb/tournaments/${gameNo}`}
            prefetch={false}
            className="transition-colors hover:text-foreground"
          >
            {displayGameTitle || `Tournament #${gameNo}`}
          </Link>
        ) : (
          <span className="text-foreground">{displayGameTitle || "UMB Match"}</span>
        )}
        <span aria-hidden="true" className="text-border">/</span>
        <span className="font-mono tabular-nums text-muted-foreground">#{num}</span>
      </div>

      <div className="flex items-center gap-3">
        {isLive && (
          <Link
            href="/umb/live"
            prefetch={false}
            className="font-medium text-red-700 hover:underline dark:text-red-400"
          >
            Live Arena
          </Link>
        )}
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {totalInningsLabel > 0
            ? `${totalInningsLabel} innings`
            : isLive
              ? "In play"
              : isUpcoming
                ? "Scheduled"
                : "UMB 3-Cushion"}
        </span>
        <ShareButton
          title={`${name1} vs ${name2}${isUpcoming ? "" : ` (${p1.score}–${p2.score})`} — UMB Match`}
          text={`UMB 3-cushion match: ${name1} vs ${name2}${isUpcoming ? "" : ` (${p1.score}–${p2.score})`}`}
        />
      </div>
    </nav>
  );
}
