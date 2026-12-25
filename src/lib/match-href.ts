/**
 * A match link that carries its breadcrumb. Round spaces travel as `_`, which keeps every
 * value URL-safe, so next.config.ts can serve the link from the page cache.
 */
export function matchContextHref(
  pstCode: string,
  { tour, round, seq, live }: { tour: string; round: string; seq?: string; live?: boolean },
): string {
  const query = new URLSearchParams({ tour });
  if (seq) query.set("seq", seq);
  if (round) query.set("round", round.trim().replace(/ /g, "_"));
  if (live) query.set("live", "1");
  return `/matches/${encodeURIComponent(pstCode)}?${query}`;
}
