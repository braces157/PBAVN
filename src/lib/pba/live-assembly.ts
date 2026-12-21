import { cleanPlayerName } from "../format";
import { inferActiveLiveSide, inferLatestSetBreaker, type AnalysedSet } from "../match";
import type { LiveTourCard, LiveTourSide } from "./day-cards-parse";
import type { LiveMatch, LiveSide } from "./live";
import { normLookupKey, pickLivePlayerMeta, type LivePlayerDirectory } from "./live-player-directory";
import { resolvePlayerCode } from "./player-identity";

function matchLiveTourSide(
  card: LiveTourCard | undefined,
  memCode: string | null,
  displayName: string,
  rawName: string,
): LiveTourSide | null {
  if (!card || card.sides.length === 0) return null;
  const keys = [normLookupKey(displayName), normLookupKey(rawName)].filter(Boolean);
  for (const key of keys) {
    const byName = card.sides.find((s) => normLookupKey(s.name) === key);
    if (byName) return byName;
  }
  return memCode ? card.sides.find(side => side.memCode === memCode) ?? null : null;
}

export function toLiveMatch(
  pstCode: string,
  watchUrl: string | null,
  analysed: AnalysedSet[],
  liveCard?: LiveTourCard,
  playerDir?: LivePlayerDirectory | null,
): LiveMatch | null {
  if (analysed.length === 0) return null;

  const latest = analysed[analysed.length - 1];
  const won = analysed.reduce<number[]>((acc, set) => {
    set.sides.forEach((side) => {
      if (side.won) acc[side.index] = (acc[side.index] ?? 0) + 1;
    });
    return acc;
  }, []);

  const hasPbaTarget = analysed.some((set) => set.target === 15 || set.gameType?.toUpperCase() === "GP15");
  const hasLpbaTarget =
    !hasPbaTarget &&
    analysed.some(
      (set) =>
        set.target === 11 ||
        set.target === 9 ||
        set.target === 25 ||
        /^(?:GP11|GP9|GP25)$/i.test(set.gameType ?? ""),
    );
  const circuit: "PBA1" | "LPBA1" | undefined = hasPbaTarget
    ? "PBA1"
    : hasLpbaTarget
      ? "LPBA1"
      : undefined;

  let terminalTurnSide: 0 | 1 | null = null;
  const mappedSides: LiveSide[] = latest.sides.map((side, index) => {
    const displayName = cleanPlayerName(side.name) || side.name;
    const directCode = resolvePlayerCode(displayName) ?? resolvePlayerCode(side.name);
    const inferred = pickLivePlayerMeta(playerDir ?? null, directCode, displayName, side.name, circuit);
    const inferredCode = directCode ?? inferred?.memCode ?? null;
    const cardSide = matchLiveTourSide(liveCard, inferredCode, displayName, side.name);
    // A name collision must not attach another player's photo or flag to the card.
    const meta = cardSide?.memCode ? playerDir?.byCode.get(cardSide.memCode) : inferred;
    if (cardSide?.isTurn && (index === 0 || index === 1)) {
      terminalTurnSide = index;
    }
    const nation = meta?.nation ?? cardSide?.nation ?? null;
    return {
      name: displayName,
      memCode: cardSide?.memCode ?? inferredCode,
      ...(nation ? { nation } : {}),
      ...(meta?.photo ? { photo: meta.photo } : {}),
      setsWon: won[index] ?? 0,
      points: side.points,
      innings: side.innings,
      ...(side.average != null ? { average: side.average } : {}),
      ...(side.highRun != null ? { highRun: side.highRun } : {}),
      ...(cardSide?.currentRun != null && cardSide.currentRun > 0
        ? { currentRun: cardSide.currentRun }
        : {}),
      ...(side.broke ? { broke: true } : {}),
      ...(side.won ? { won: true } : {}),
    };
  });

  const activeSide =
    terminalTurnSide ?? inferActiveLiveSide(latest.sides, inferLatestSetBreaker(analysed));

  return {
    key: `match-${pstCode}`,
    pstCode,
    watchUrl,
    circuit,
    activeSide,
    sides: mappedSides,
    latestSet: { setNo: latest.setNo, gameType: latest.gameType, target: latest.target },
    completedSets: analysed.slice(0, -1).map((set) => set.sides.map((side) => side.points)),
  };
}
