/** The two cue balls. Red is only ever an object ball. */
export type Ball = "white" | "yellow";

type BallSide = { ball?: Ball | null };

/** Some older scoresheets give both players the same ball, so only a white/yellow pair is trusted. */
export function hasPublishedBalls(sides: BallSide[]): boolean {
  return sides.length === 2 && Boolean(sides[0].ball && sides[1].ball) && sides[0].ball !== sides[1].ball;
}

/**
 * Each side's published ball; without one, the usual white-first billing just tells them apart.
 * Always two or more: a half-published live set has one side, and the views still draw both seats.
 */
export function ballsOf(sides: BallSide[]): Ball[] {
  if (hasPublishedBalls(sides)) return sides.map((side) => side.ball!);
  return Array.from({ length: Math.max(2, sides.length) }, (_, index) => (index % 2 === 0 ? "white" : "yellow"));
}

/** One ball per player for a whole match, `published` only when every set that names them agrees. */
export function matchBalls(sets: { sides: BallSide[] }[]): { balls: Ball[]; published: boolean } {
  const named = sets.filter((set) => hasPublishedBalls(set.sides));
  const balls = ballsOf((named[0] ?? sets[0])?.sides ?? [{}, {}]);
  return { balls, published: named.length > 0 && named.every((set) => set.sides[0].ball === balls[0]) };
}
