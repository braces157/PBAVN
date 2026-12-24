import { cn } from "@/components/ui/primitives";

export function ScoreCell({
  value,
  won,
  points = false,
}: {
  value: number | null;
  won: boolean;
  points?: boolean;
}) {
  return (
    <span
      className={cn(
        "score-cell flex h-[18px] items-center text-[14px]",
        value === null
          ? "text-muted-foreground"
          : won
            ? "font-bold text-emerald-700 dark:text-emerald-400"
            : "text-muted-foreground",
      )}
    >
      {value !== null ? (
        <>
          {value}
          {points && <span className="ml-0.5 text-[12px] font-normal text-muted-foreground">p</span>}
        </>
      ) : (
        "–"
      )}
    </span>
  );
}
