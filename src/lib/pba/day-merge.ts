import type { EventMatches } from "./day-cache";
import type { DayMatch } from "./matches-on-day";

function matchPairKey(match: DayMatch): string {
  const pair =
    match.homeMemCode && match.awayMemCode
      ? [match.homeMemCode, match.awayMemCode]
      : [match.home.trim().toLowerCase(), match.away.trim().toLowerCase()];
  return pair.sort().join("::");
}

export function mergeDayMatches(
  perDepth: EventMatches[],
  liveResult: EventMatches,
  upcomingResult: EventMatches,
): EventMatches {
  const bracketMatches = perDepth.flatMap((depth) => depth.matches);
  // Only finalized bracket rows are authoritative over live table cards.
  // An undecided dated row (e.g., partial scores without a winner) must yield
  // to the live card so live scores and `?live=1` links are preserved.
  const finalPst = new Set(
    bracketMatches
      .filter((match) => match.state === "final")
      .map((match) => match.pstCode)
      .filter(Boolean),
  );

  const scheduledClockByPair = new Map<string, { at: string | null; clock: string }>();
  for (const candidate of [...upcomingResult.matches, ...bracketMatches]) {
    if (!candidate.clock) continue;
    const key = matchPairKey(candidate);
    if (!scheduledClockByPair.has(key)) {
      scheduledClockByPair.set(key, { at: candidate.at, clock: candidate.clock });
    }
  }

  const livePst = new Set<string>();
  const livePairs = new Set<string>();
  const live = liveResult.matches
    .filter((match) => {
      if (match.pstCode && finalPst.has(match.pstCode)) return false;
      if (match.pstCode && livePst.has(match.pstCode)) return false;
      if (match.pstCode) livePst.add(match.pstCode);
      livePairs.add(matchPairKey(match));
      return true;
    })
    .map((match) => {
      if (match.clock) return match;
      const scheduled = scheduledClockByPair.get(matchPairKey(match));
      if (!scheduled) return match;
      return {
        ...match,
        clock: scheduled.clock,
        at: scheduled.at ?? match.at,
      };
    });

  const ended = bracketMatches.filter((match) => {
    if (match.state === "final") return true;
    if (match.pstCode && livePst.has(match.pstCode)) return false;
    if (livePairs.has(matchPairKey(match))) return false;
    return true;
  });

  const seenPairs = new Set<string>([...livePairs, ...ended.map(matchPairKey)]);
  const upcoming = upcomingResult.matches.filter((match) => {
    const key = matchPairKey(match);
    if (seenPairs.has(key)) return false;
    seenPairs.add(key);
    return true;
  });

  return {
    matches: [...live, ...upcoming, ...ended],
    failed: perDepth.some((depth) => depth.failed) || liveResult.failed || upcomingResult.failed,
  };
}
