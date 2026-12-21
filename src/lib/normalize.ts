/**
 * Upstream → domain. Every screen consumes these shapes, so this is the one
 * place that knows about `_EN` suffixes, Korean column aliases and the
 * placeholder strings the legacy CMS emits for "not decided yet".
 */

export * from "./normalize/leagues.ts";
export * from "./normalize/events.ts";
export {
  normalizePlayer, normalizePlayerStat, winRate, hasStatData, LEADER_CATEGORIES,
  type Player, type PlayerStatLine,
} from "./normalize/players.ts";
export * from "./normalize/teams.ts";
export * from "./normalize/articles.ts";
