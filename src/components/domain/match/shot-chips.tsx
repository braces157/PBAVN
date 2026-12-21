import { cn } from "@/components/ui/primitives";
import type { InningShotDetail } from "./progression-model";

const MAX_SHOT_CHIPS = 10;

export function ShotChips({
  detail,
  compact = false,
}: {
  detail: InningShotDetail;
  compact?: boolean;
}) {
  if (detail.run <= 0) {
    return (
      <span className="mono text-[10px] text-muted-foreground/80">
        No score
      </span>
    );
  }

  const totalShots = detail.shots.length;
  if (totalShots === 0) {
    return (
      <span className="mono text-[10px] font-medium text-muted-foreground">
        +{detail.run} pts
      </span>
    );
  }

  const visible = detail.shots.slice(0, MAX_SHOT_CHIPS);
  const overflow = totalShots - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1">
      {visible.map((pts, i) =>
        pts === 2 ? (
          <span
            key={i}
            className={cn(
              "mono inline-flex items-center justify-center rounded border border-amber-500/45 bg-amber-500/15 font-bold leading-none text-amber-800 dark:text-amber-300",
              compact ? "px-1 py-0.5 text-[9.5px]" : "px-1.5 py-0.5 text-[10px]",
            )}
          >
            2P
          </span>
        ) : (
          <span
            key={i}
            className={cn(
              "mono inline-flex items-center justify-center rounded border border-border bg-secondary/80 font-semibold leading-none text-foreground/90",
              compact ? "px-1 py-0.5 text-[9.5px]" : "px-1.5 py-0.5 text-[10px]",
            )}
          >
            1P
          </span>
        ),
      )}
      {overflow > 0 && (
        <span className="mono text-[10px] font-medium text-muted-foreground">
          +{overflow}
        </span>
      )}
      <span className="mono ml-0.5 text-[10px] text-muted-foreground">
        {totalShots === 1 ? "1 shot" : `${totalShots} shots`}
      </span>
    </div>
  );
}
