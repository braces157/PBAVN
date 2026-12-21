import { cache } from "react";
import { keepAlive } from "../background";
import {
  computePeriodRanks,
  normalizePeriodStat,
  tourSeasonWindow,
  type ComputedCircuitRanks,
} from "../period";
import { getPeriodStats, getTourHistory, seasonTtl } from "./api";

const circuitRanksCache = new Map<
  string,
  { ranks: Map<string, ComputedCircuitRanks>; freshUntil: number; staleUntil: number }
>();
const circuitRanksFlight = new Map<string, Promise<Map<string, ComputedCircuitRanks>>>();

async function computeSeasonCircuitRanks(
  key: string,
  seasonCode: string,
  pbaType: string,
): Promise<Map<string, ComputedCircuitRanks>> {
  const tours = await getTourHistory();
  const window = tourSeasonWindow(tours, seasonCode);
  if (!window) return new Map();
  const period = await getPeriodStats({
    startDate: window.startDate,
    endDate: window.endDate,
    pbaType,
  });
  if (period.length === 0) return new Map();
  const ranks = computePeriodRanks(period.map(normalizePeriodStat));
  const ttlMs = seasonTtl(seasonCode) * 1000;
  const now = Date.now();
  if (circuitRanksCache.size >= 80) {
    const oldest = circuitRanksCache.keys().next().value;
    if (oldest !== undefined) circuitRanksCache.delete(oldest);
  }
  circuitRanksCache.set(key, {
    ranks,
    freshUntil: now + ttlMs,
    staleUntil: now + ttlMs + 86_400_000,
  });
  return ranks;
}

/**
 * Circuit-wide ranks computed from `/stats/service/period` across the season's
 * tour date span, memoized cross-request with SWR so profile season switches
 * never re-sort the full circuit.
 */
export const getSeasonCircuitRanks = cache(
  async (seasonCode: string, pbaType: string): Promise<Map<string, ComputedCircuitRanks>> => {
    const key = `${seasonCode}:${pbaType}`;
    const now = Date.now();
    const hit = circuitRanksCache.get(key);
    if (hit && hit.staleUntil > now) {
      if (hit.freshUntil <= now && !circuitRanksFlight.has(key)) {
        const bg = computeSeasonCircuitRanks(key, seasonCode, pbaType)
          .catch(() => hit.ranks)
          .finally(() => {
            circuitRanksFlight.delete(key);
          });
        circuitRanksFlight.set(key, bg);
        keepAlive(bg);
      }
      return hit.ranks;
    }
    let pending = circuitRanksFlight.get(key);
    if (!pending) {
      pending = computeSeasonCircuitRanks(key, seasonCode, pbaType).finally(() => {
        circuitRanksFlight.delete(key);
      });
      circuitRanksFlight.set(key, pending);
    }
    return pending;
  },
);
