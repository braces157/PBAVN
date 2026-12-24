import type { Ball } from "@/lib/ball";

export interface BallTone {
  label: string;
  text: string;
  /** The ball itself. */
  dot: string;
  /** A filled chip, for a best run. */
  chip: string;
  bar: string;
  stroke: string;
  marker: string;
  ring: string;
  caret: string;
  /** Score box of the side in front. */
  lead: string;
}

export const BALL_TONES: Record<Ball, BallTone> = {
  white: {
    label: "White ball",
    text: "text-zinc-900 dark:text-zinc-100",
    dot: "bg-white border border-zinc-600/80 shadow-xs dark:border-white/40",
    chip: "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950",
    bar: "bg-zinc-800 dark:bg-zinc-100",
    stroke: "stroke-zinc-900 dark:stroke-zinc-100",
    marker: "fill-white stroke-zinc-900 dark:fill-zinc-100 dark:stroke-zinc-950",
    ring: "ring-2 ring-zinc-900 dark:ring-zinc-100",
    caret: "fill-zinc-900 dark:fill-zinc-100",
    lead: "border-zinc-400 bg-zinc-900 text-white dark:border-white/40 dark:bg-zinc-100 dark:text-zinc-950",
  },
  yellow: {
    label: "Yellow ball",
    text: "text-yellow-700 dark:text-yellow-400",
    dot: "bg-yellow-400 border border-yellow-600/70 shadow-xs dark:border-yellow-200/40",
    chip: "bg-yellow-400 text-zinc-950",
    bar: "bg-yellow-500 dark:bg-yellow-400",
    stroke: "stroke-yellow-600 dark:stroke-yellow-400",
    marker: "fill-yellow-400 stroke-yellow-800 dark:stroke-zinc-950",
    ring: "ring-2 ring-yellow-500 dark:ring-yellow-400",
    caret: "fill-yellow-600 dark:fill-yellow-400",
    lead: "border-yellow-500 bg-yellow-400 text-zinc-950",
  },
};
