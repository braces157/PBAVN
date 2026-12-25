import Link from "@/components/ui/link";
import type { UmbMatchPlayer } from "@/lib/umb/types";
import { cn } from "@/components/ui/primitives";
import { formatAvg, formatUmbPlayerName, isPlayerTbd, umbFlagCode } from "./umb-format";
import { UmbCountryFlag, UmbPlayerAvatar } from "./umb-media";

export function UmbMatchPlayerRow({
  player,
  otherWon,
  showStats,
  highlightCountry,
  pbaCode,
}: {
  player: UmbMatchPlayer;
  otherWon: boolean;
  showStats: boolean;
  highlightCountry: string;
  pbaCode: string | null;
}) {
  const tbd = isPlayerTbd(player);
  if (tbd) {
    return (
      <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-grid size-6 shrink-0 place-items-center rounded-full border border-dashed border-border bg-secondary/50 font-mono text-[9px] font-semibold text-muted-foreground"
          >
            ?
          </span>
          <span className="italic">TBD (Qualifier)</span>
        </div>
        <span className="font-mono text-sm text-muted-foreground">—</span>
      </div>
    );
  }

  const won = player.result === "WIN";
  const name = formatUmbPlayerName(player);
  const iso2 = umbFlagCode(player.nationality);
  const isHighlighted = highlightCountry !== "ALL" && iso2 === highlightCountry;
  const hrLabel =
    player.highRun2 > 0
      ? `${player.highRun1}/${player.highRun2}`
      : player.highRun1 > 0
        ? String(player.highRun1)
        : "—";

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2.5 px-3.5 py-2.5",
        isHighlighted && "bg-[var(--pba)]/[0.05]",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {player.playerNo > 0 ? (
          <Link
            href={`/umb/players/${player.playerNo}`}
            prefetch={false}
            className="shrink-0"
            aria-label={`View ${name} UMB profile`}
          >
            <UmbPlayerAvatar photoUrl={player.photoUrl} name={name} size="xs" />
          </Link>
        ) : (
          <UmbPlayerAvatar photoUrl={player.photoUrl} name={name} size="xs" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <UmbCountryFlag code={player.nationality} />
            {player.playerNo > 0 ? (
              <Link
                href={`/umb/players/${player.playerNo}`}
                prefetch={false}
                className={cn(
                  "truncate text-[14px] hover:text-[var(--pba)] hover:underline",
                  won || isHighlighted
                    ? "font-semibold text-foreground"
                    : otherWon
                      ? "font-normal text-muted-foreground"
                      : "font-medium text-foreground",
                )}
                title={name}
              >
                {name}
              </Link>
            ) : (
              <span
                className={cn(
                  "truncate text-[14px]",
                  won || isHighlighted
                    ? "font-semibold text-foreground"
                    : otherWon
                      ? "font-normal text-muted-foreground"
                      : "font-medium text-foreground",
                )}
                title={name}
              >
                {name}
              </span>
            )}
            {player.brokeFirst && (
              <span
                className="rounded bg-secondary px-1 py-px font-mono text-[12px] font-medium uppercase tracking-wide text-muted-foreground"
                title="Broke first"
              >
                Break
              </span>
            )}
            {pbaCode && (
              <Link
                href={`/players/${encodeURIComponent(pbaCode)}`}
                prefetch={false}
                className="inline-flex shrink-0 items-center rounded border border-[var(--pba)]/35 bg-[var(--pba)]/10 px-1.5 py-px font-mono text-[12px] font-semibold text-[var(--pba)] transition-colors hover:bg-[var(--pba)]/20 hover:no-underline"
                title="View PBA Tour profile"
              >
                PBA ↗
              </Link>
            )}
          </div>
          {showStats && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 font-mono text-[12px] tabular-nums text-muted-foreground">
              <span>{player.innings} inn</span>
              <span>AVG {formatAvg(player.average)}</span>
              <span>HR {hrLabel}</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-baseline gap-1 font-mono tabular-nums">
        <span
          className={cn(
            "text-lg leading-none",
            won
              ? "font-bold text-foreground"
              : otherWon
                ? "font-medium text-muted-foreground"
                : "font-semibold text-foreground",
          )}
        >
          {showStats ? player.score : "—"}
        </span>
        {player.extScore > 0 && (
          <span
            className="text-xs font-semibold text-amber-700 dark:text-amber-400"
            title="Penalty shootout points"
          >
            ({player.extScore})
          </span>
        )}
      </div>
    </div>
  );
}
