/** The venue when one is published; null for the feed's "—" and "to be announced" stand-ins. */
export function knownVenue(venue: string | null | undefined): string | null {
  const text = venue?.trim() ?? "";
  return !text || text === "—" || /to be announced/i.test(text) ? null : text;
}
