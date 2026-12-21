/**
 * Composed reads. Pages should not talk to `api.ts` directly when the answer is
 * "the current season" or "what is on right now" — those questions have one
 * correct answer per request, and `cache()` keeps them to a single upstream hit.
 */

import { cache } from "react";
import { getPlayer, getRanking, getSeasonLeaders, type RankingKind } from "./api";

export * from "./seasons";
export {
  getActiveTeamSeason,
  getEventTeamFixtures,
  getEventTeamRound,
  getPlayerTeamClub,
  getTeamBoard,
} from "./team-service";
export * from "./player-history";
export * from "./circuit-ranks";
export * from "./tour-labels";
export {
  getPlayerAliasesByCode,
  getPlayerCodeIndex,
  getPlayerNameIndex,
  lookupKoreanName,
  resolveKoreanName,
  resolveMatchPlayerCodes,
  resolveOfficialTeamPlayer,
  resolvePlayerAliases,
  resolvePlayerCode,
} from "./player-identity";

export const getPlayerCached = cache(getPlayer);

export const getRankingBoard = cache<(
  params: { kind: RankingKind; leagueCode: string; season: string; tourCode?: string },
) => ReturnType<typeof getRanking>>(getRanking);

export const getLeaders = cache(async (season: string, pbaType: string) => {
  return getSeasonLeaders({ seasonCode: season, pbaType });
});
