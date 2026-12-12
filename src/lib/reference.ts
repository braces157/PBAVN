export const CIRCUITS = [
  { name: "PBA Tour", code: "PBA1", blurb: "The top men's professional 3-cushion circuit and flagship tour championships." },
  { name: "LPBA Tour", code: "LPBA1", blurb: "The women's professional 3-cushion circuit, running an overlapping calendar of championships and world titles." },
  { name: "Dream Tour", code: "PBA2", blurb: "The development tier, where players earn ranking points towards promotion." },
  { name: "Challenge Tour", code: "PBA3", blurb: "The entry tier for newly qualified professionals." },
  { name: "Team League", code: "TLG", blurb: "Franchise competition contesting singles, doubles and mixed-doubles 3-cushion sets across regular rounds plus postseason." },
  {
    name: "UMB 3-Cushion",
    code: "UMB",
    blurb: "Union Mondiale de Billard international circuit covering 3-Cushion World Cups, World Championships, and National Teams events.",
  },
];

export const UMB_VS_PBA_RULES = [
  {
    rule: "Carom scoring",
    umb: "1 pt for every valid 3-cushion carom (no 2-point bank shots).",
    pba: "1 pt standard carom; 2 pts for bank shots (cushion before first object ball), with no miss penalty.",
  },
  {
    rule: "Match format",
    umb: "Single 30/40-pt races in qualifiers & groups; 50-pt race in World Cup & World Championship knockouts.",
    pba: "Multi-set play (Best of 4/5/7 to 15 or 11 pts; LPBA 11/9 pts after 25-pt opening rounds).",
  },
  {
    rule: "Equalizing inning",
    umb: "Equalizing inning applies in group & qualifier races (draws allowed; knockouts played to 50 pts).",
    pba: "No equalizing inning — a set ends the instant either player reaches the target score.",
  },
  {
    rule: "Tiebreaker",
    umb: "Penalty shootout from the break formation when knockout matches finish tied (ext_score).",
    pba: "Sudden-death Shootout (SO) from break formation on 2–2 ties in PBA R128/R64.",
  },
  {
    rule: "Shot clock",
    umb: "40 seconds per shot with 2 timeouts per match.",
    pba: "35 seconds per shot with limited timeouts per set.",
  },
];

export const ENDPOINTS = [
  { path: "/{lang}/ajax/info", what: "Homepage aggregate — news, rankings, galleries, videos" },
  { path: "/{lang}/ajax/leagueInfoList", what: "Circuit codes" },
  { path: "/{lang}/tournament/schedule/ajax/season", what: "Season list" },
  { path: "/{lang}/tournament/schedule/ajax/list", what: "Tournament calendar" },
  { path: "/{lang}/tournament/schedule/ajax/detail", what: "Single event detail" },
  { path: "/{lang}/player/search/ajax/indexList", what: "Player directory with season totals" },
  { path: "/{lang}/player/search/ajax/detail", what: "Player profile" },
  { path: "/{lang}/stats/ranking_prize/ajax/list", what: "Prize-money table" },
  { path: "/{lang}/stats/ranking_point/ajax/list", what: "Ranking-point table" },
  { path: "/{lang}/stats/service/season", what: "Per-player season statistics" },
  { path: "/{lang}/stats/service/tour", what: "Per-player, per-event statistics" },
  { path: "/{lang}/stats/service/champion", what: "Player titles" },
  { path: "/{lang}/stats/service/top5/season", what: "Season category leaders" },
  { path: "/{lang}/stats/service/headtohead", what: "Two-player head-to-head aggregate" },
  { path: "/{lang}/teamLeague/ajax/season", what: "Team league seasons" },
  { path: "/{lang}/teamLeague/ajax/gameList", what: "Team league rounds" },
  { path: "/{lang}/teamLeague/stats/ajax/seasonTeam", what: "Team standings" },
  { path: "/{lang}/teamLeague/stats/ajax/seasonPlayer", what: "Team league player statistics" },
  { path: "/{lang}/teamLeague/stats/ajax/getTeamWinLoseByTeam", what: "Team-vs-team record matrix" },
  { path: "/{lang}/media/press/ajax/list", what: "Press releases" },
  { path: "/{lang}/media/video/ajax/list", what: "Video feed" },
  { path: "app.pbatour.org/mob/contest_new/code_behind/live_info.asp", what: "Live scoreboard fragment" },
  { path: "app.pbatour.org/mob/contest_new/code_behind/contest_result_sur.asp", what: "Event brackets and per-player match search" },
  { path: "team.pbatour.org/mob/code_behind/getPlanDetailEnd_new2.asp", what: "Team-league round fixtures" },
  { path: "team.pbatour.org/mob/code_behind/getPlanResult_new.asp", what: "One fixture's score board and bouts" },
  { path: "team.pbatour.org/mob/ko/planResultDetail.asp", what: "One bout's record-sheet codes" },
  { path: "team.pbatour.org/mob/code_behind/getPlanResultDetail.asp", what: "One bout's per-inning chain as JSON" },
];

export const UMB_ENDPOINTS = [
  { path: "billiards.sooplive.com/api/games", what: "UMB tournament catalog (filtered by csc_no != null)" },
  { path: "billiards.sooplive.com/api/game/{gameNo}/matches", what: "Full UMB tournament stages, match box scores & VOD IDs" },
  { path: "billiards.sooplive.com/api/match/{matchNo}/record", what: "Per-inning carom breakdown (set_list) from Sept 2024 onward" },
  { path: "billiards.sooplive.com/api/match/today", what: "Today's scheduled and live UMB matches" },
  { path: "billiards.sooplive.com/api/match/live", what: "Active official SOOP billiards live broadcast streams" },
  { path: "umb.cuesco.net/competition/liveScore?idx={cscNo}", what: "Live Cuesco table ID discovery for active UMB events (plain HTTP)" },
  { path: "umbeu.cueuny.com/tournament/live/webtables/{cscNo}", what: "All-tables live UMB scoreboard grid (plain HTTP)" },
  { path: "score.cuesco.net/board/getRedisLastData", what: "Real-time Cuesco Redis live table snapshot — current run, turn & timeouts" },
  { path: "www.umb-carom.org/ranking", what: "Official UMB WorldPlayers ranking table and PDF archive link" },
];
