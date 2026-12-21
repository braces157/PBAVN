import { cn } from "@/components/ui/primitives";
import { flagClass } from "@/lib/flag";

export function SideRow({
  name,
  nation,
  highlighted = false,
  won,
  dim,
  average,
  highRun,
  sideIndex = 0,
}: {
  name: string;
  nation: string | null;
  highlighted?: boolean;
  won: boolean;
  dim: boolean;
  average: number | null;
  highRun: number | null;
  sideIndex?: number;
}) {
  return (
    <span className="flex h-[20px] items-center gap-2">
      <i className={sideIndex === 0 ? "ball w" : "ball y"} aria-hidden="true" />
      {nation && <i className={flagClass(nation)} aria-hidden="true" />}
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[13px] leading-none",
          highlighted
            ? "font-semibold text-[var(--pba)]"
            : won
              ? "font-bold text-foreground"
              : dim
                ? "text-muted-foreground"
                : "font-medium text-foreground",
        )}
      >
        {name}
      </span>
      {average !== null && (
        <span className="tnum hidden shrink-0 text-[11px] text-muted-foreground sm:inline">
          <abbr title="Points per inning (Average)" className="cursor-help no-underline">
            AVG
          </abbr>{" "}
          {average.toFixed(3)}
          {highRun !== null ? (
            <>
              {" · "}
              <abbr title="Highest consecutive scoring run" className="cursor-help no-underline">
                HR
              </abbr>{" "}
              {highRun}
            </>
          ) : null}
        </span>
      )}
    </span>
  );
}
