import type { ProgressionModel } from "./progression-model";

export const STROKE_DASH: (string | undefined)[] = [undefined, "5 3", "2 3", "8 3 2 3"];

export function ProgressionLegend({ model }: { model: ProgressionModel }) {
  return (
    <figcaption className="mt-2 border-t border-border/60 pt-2 text-[12px] text-muted-foreground">
      Across: innings. {model.hasBankShots && "Blue marker: 2-point bank shot. "}Tap or hover for each inning.
    </figcaption>
  );
}
