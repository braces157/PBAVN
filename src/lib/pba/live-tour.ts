import { analyseSet } from "../match";
import { parseLiveTourCards } from "./day-cards-parse";
import { fetchHtmlFragment } from "./http";
import type { LiveMatch } from "./live";
import { toLiveMatch } from "./live-assembly";
import { fillMissingProfiles, liveDirectory } from "./live-player-directory";
import { getScorecard, parseLiveBoard, visibleLines } from "./scoreboard";

export async function getTourLive(tourCode: string, revalidate: number, limit: number) {
  const html = await fetchHtmlFragment(
    `/mob/contest_new/code_behind/live_info.asp?TourCode=${encodeURIComponent(tourCode)}&LangCode=en`,
    { revalidate, timeoutMs: 7_000, allowEmpty: true },
  );
  const refs = parseLiveBoard(html).slice(0, limit);
  const cards = new Map(parseLiveTourCards(html).map(card => [card.pstCode, card]));
  const directory = refs.length ? liveDirectory() : null;
  const tables = await Promise.all(refs.map(async ref => {
    const scorecard = await getScorecard(ref.pstCode, revalidate);
    return toLiveMatch(
      ref.pstCode,
      ref.watchUrl,
      scorecard.sets.map(set => analyseSet(set, null)),
      cards.get(ref.pstCode),
      await directory,
    );
  }));
  const matches = tables.filter((match): match is LiveMatch => match !== null);
  await fillMissingProfiles(matches);
  return { matches, reachable: html !== null, lines: visibleLines(html).slice(0, 40) };
}
