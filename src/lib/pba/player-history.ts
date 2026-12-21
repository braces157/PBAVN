import { cache } from "react";
import { after } from "next/server";
import { completeHistory, playerStore } from "./player-store";
import { getTourHistory, readPlayerTours } from "./api";
import { getPlayerSeasonMatches, searchNameOf, type TourMatch } from "./match-search";

export interface PlayerMatchHistory {
  matches: TourMatch[];
  /** Tours the search actually queried this render. */
  toursSearched: number;
  toursFailed: number;
  /** True when a page or request cap bound the search with rows possibly missing. */
  partial: boolean;
  /** Null when the player has no searchable (Latin-script) English name. */
  searchTerm: string | null;
}

/**
 * Every recorded individual-tour match of one player in one season.
 *
 * The join runs through `readPlayerTours` — one row per tour entered — and
 * the search itself is one request per tour, paged and capped in
 * `./match-search`. Only complete results can replace a saved history.
 */
interface HistoryParams {
  memCode: string;
  nameEn: string | null | undefined;
  nameEnShort: string | null | undefined;
  seasonCode: string;
  pbaType: string;
}

const readHistory = playerStore<PlayerMatchHistory>("history");

export const getPlayerMatchHistory = cache(async (params: HistoryParams, force = false) => {
  return readHistory(params.memCode, params.seasonCode + ":" + params.pbaType,
    fresh => loadHistory(params, fresh),
    history => completeHistory(history, params.memCode),
    after, force,
  );
});

async function loadHistory(params: HistoryParams, fresh: boolean): Promise<PlayerMatchHistory> {
  const empty: PlayerMatchHistory = {
    matches: [],
    toursSearched: 0,
    toursFailed: 0,
    partial: false,
    searchTerm: null,
  };

  const searchTerm = searchNameOf(params.nameEn, params.nameEnShort);
  if (!searchTerm) return empty;

  const tours = await readPlayerTours({
    memCode: params.memCode,
    seasonCode: params.seasonCode,
    pbaType: params.pbaType,
  }, fresh);
  if (!tours) return { ...empty, searchTerm, partial: true };
  if (tours.length === 0) return { ...empty, searchTerm };

  const [result, tourHistory] = await Promise.all([getPlayerSeasonMatches({
    fresh,
    memCode: params.memCode,
    searchName: searchTerm,
    tours: tours.map((tour) => ({
      code: String(tour.TourCode ?? ""),
      title: tour.TourTitleEn || tour.TourTitle || "",
    })),
  }), getTourHistory()]);
  const dates = new Map(tourHistory.map((tour) => [String(tour.투어코드), tour.투어시작일자]));
  const ordered = [...result.matches]
    .map((m) => ({
      ...m,
      tourStartDate: dates.get(m.tourCode) ?? null,
    }))
    .sort((a, b) => (dates.get(b.tourCode) ?? "").localeCompare(dates.get(a.tourCode) ?? ""));

  return {
    matches: ordered,
    toursSearched: result.searched,
    toursFailed: result.toursFailed,
    partial: result.partial,
    searchTerm,
  };
}
