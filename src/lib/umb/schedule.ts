import { getUmbTournaments } from "./catalog";
import { fetchCuescoRawEnrichedTables, type CuescoRawEnrichedResult } from "./cuesco";
import { buildFallbackLiveTablesFromSoop, reconcileCuescoTableWithSoop } from "./cuesco-parse";
import { attachTournamentTitles, fetchTournamentMatchesParsed } from "./matches";
import { isUmbOffline } from "./http";
import type { UmbScheduleData } from "./types";

export interface UmbScheduleOptions {
  includeLiveTables?: boolean;
}

const scheduleInFlight = new Map<string, Promise<UmbScheduleData>>();

async function buildUmbScheduleData(
  gameNo: number | undefined,
  includeLiveTables: boolean,
): Promise<UmbScheduleData> {
  const catalog = await getUmbTournaments();
  if (!catalog.reachable || catalog.tournaments.length === 0) {
    return {
      reachable: catalog.reachable,
      activeTournament: null,
      selectedTournament: null,
      tournaments: catalog.tournaments,
      matches: [],
      liveTables: [],
    };
  }

  const activeTournament =
    catalog.tournaments.find((t) => t.status.toUpperCase() === "PLAYING") ?? null;
  const requestedTournament =
    typeof gameNo === "number" && Number.isInteger(gameNo) && gameNo > 0
      ? catalog.tournaments.find((t) => t.gameNo === gameNo) ?? null
      : null;
  const selectedTournament =
    requestedTournament ?? activeTournament ?? catalog.tournaments[0] ?? null;

  if (!selectedTournament) {
    return {
      reachable: true,
      activeTournament,
      selectedTournament: null,
      tournaments: catalog.tournaments,
      matches: [],
      liveTables: [],
    };
  }

  const isSelectedPlaying = selectedTournament.status.toUpperCase() === "PLAYING";
  const shouldFetchCuesco =
    includeLiveTables && isSelectedPlaying && selectedTournament.cscNo > 0;

  // Run SOOP matches and Cuesco live tables IN PARALLEL when liveTables are requested.
  const [parsedMatches, rawCuesco] = await Promise.all([
    fetchTournamentMatchesParsed(selectedTournament.gameNo, {
      isFinished: !isSelectedPlaying,
    }),
    shouldFetchCuesco
      ? fetchCuescoRawEnrichedTables(selectedTournament.cscNo, 15, false)
      : Promise.resolve<CuescoRawEnrichedResult>({ tables: [], redisByTable: new Map() }),
  ]);

  const matches =
    parsedMatches !== null ? attachTournamentTitles(parsedMatches, selectedTournament) : [];

  const nowMs = Date.now();
  const reconciledTables = rawCuesco.tables.map((table) =>
    reconcileCuescoTableWithSoop(table, matches, nowMs),
  );
  const liveTables = shouldFetchCuesco
    ? buildFallbackLiveTablesFromSoop(matches, [], reconciledTables, rawCuesco.redisByTable)
    : reconciledTables;

  return {
    reachable: parsedMatches !== null || catalog.reachable,
    activeTournament,
    selectedTournament,
    tournaments: catalog.tournaments,
    matches,
    liveTables,
  };
}

export async function getUmbScheduleData(
  gameNo?: number,
  opts?: UmbScheduleOptions,
): Promise<UmbScheduleData> {
  if (isUmbOffline()) {
    return {
      reachable: false,
      activeTournament: null,
      selectedTournament: null,
      tournaments: [],
      matches: [],
      liveTables: [],
    };
  }

  const includeLiveTables = opts?.includeLiveTables !== false;
  const key = `${gameNo ?? "default"}:${includeLiveTables ? 1 : 0}`;
  const existing = scheduleInFlight.get(key);
  if (existing) return existing;

  const flight = buildUmbScheduleData(gameNo, includeLiveTables).finally(() => {
    scheduleInFlight.delete(key);
  });
  scheduleInFlight.set(key, flight);
  return flight;
}
