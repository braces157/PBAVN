export function overviewRefreshDelay(
  { live, degraded }: { live: boolean; degraded: boolean },
  ageMs: number,
  attempts: number,
): number | null {
  // Allow for both Next.js regeneration and the browser's stale response within one ISR window.
  if (ageMs >= 15_000 && attempts < 3) return 4_000;
  if (degraded && ageMs < 15_000) return Math.max(4_000, 16_000 - Math.max(0, ageMs));
  return live || degraded ? 30_000 : null;
}
