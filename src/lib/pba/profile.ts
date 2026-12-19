import { cache } from "react";
import { after } from "next/server";
import { hasStatData, normalizePlayer, normalizePlayerStat, statLeagueCode } from "../normalize";
import { isValidMemCode } from "../security";
import {
  getPlayer, getPlayerCareerRank, getPlayerChampionships, getPlayerSeasonRank,
  getPlayerTourStats, readPlayerSeasonStats,
} from "./api";
import { getRequestFailures, trackFailures } from "./failures";
import { getPlayerTeamClub, getSeasonCircuitRanks, getSeasonList } from "./service";
import { playerStore } from "./player-store";

async function loadProfile(memCode: string, season: string, fresh: boolean) {
  return trackFailures(async () => {
    const [detail, seasons] = await Promise.all([getPlayer(memCode, fresh), getSeasonList()]);
    const raw = !detail && fresh && getRequestFailures().length ? await getPlayer(memCode) : detail;
    if (!raw || raw.MemCode !== memCode) return null;

    const currentSeason = seasons[0];
    const requestedSeason = seasons.find(s => s.SeasonCode === season)?.SeasonCode;
    const pbaType = statLeagueCode(normalizePlayer(raw).league);

    async function loadSeason() {
      let seasonCode = requestedSeason ?? currentSeason.SeasonCode;
      const first = await readPlayerSeasonStats({ memCode, seasonCode, pbaType }, fresh);
      let seasonStat = first.stat;
      let seasonUnavailable = !first.answered;
      if (first.answered && !requestedSeason && !hasStatData(normalizePlayerStat(seasonStat))) {
        const candidates = seasons.slice(1, 5);
        const probes = await Promise.all(candidates.map(s =>
          readPlayerSeasonStats({ memCode, seasonCode: s.SeasonCode, pbaType }, fresh),
        ));
        const winner = probes.findIndex(probe => probe.answered && hasStatData(normalizePlayerStat(probe.stat)));
        const failure = probes.findIndex(probe => !probe.answered);
        seasonUnavailable = failure >= 0 && (winner < 0 || failure < winner);
        if (winner >= 0 && !seasonUnavailable) {
          seasonCode = candidates[winner].SeasonCode;
          seasonStat = probes[winner].stat;
        }
      }
      const params = { memCode, seasonCode, pbaType };
      const [tourStats, seasonRank, ranks] = await Promise.all([
        getPlayerTourStats(params, fresh),
        getPlayerSeasonRank(params, fresh),
        hasStatData(normalizePlayerStat(seasonStat)) ? getSeasonCircuitRanks(seasonCode, pbaType) : null,
      ]);
      return {
        seasonCode, seasonStat, seasonUnavailable, tourStats, seasonRank,
        computedRanks: ranks?.get(memCode) ?? null, fieldSize: ranks?.size ?? 0,
      };
    }

    const [stats, championships, careerRank, teamClub] = await Promise.all([
      loadSeason(), getPlayerChampionships(memCode, fresh), getPlayerCareerRank(memCode, fresh),
      getPlayerTeamClub(memCode),
    ]);
    return {
      raw, seasons, requestedSeason, pbaType, ...stats, championships, careerRank, teamClub,
      failures: getRequestFailures(),
    };
  });
}

type Profile = Awaited<ReturnType<typeof loadProfile>>;
const readProfile = playerStore<Profile>("profile");

export const getPlayerProfile = cache(async (memCode: string, season?: string, force = false) => {
  if (!isValidMemCode(memCode)) return null;
  const key = season && /^\d{4}$/.test(season) ? season : "latest";
  return readProfile(memCode, key, fresh => loadProfile(memCode, key, fresh),
    value => !!value && value.raw?.MemCode === memCode && !value.seasonUnavailable &&
      value.failures?.length === 0 && value.seasons?.length > 0 &&
      (key === "latest" || value.requestedSeason === key),
    after, force,
  );
});
