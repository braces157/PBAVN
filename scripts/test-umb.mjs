// Unit & fixture contract tests for the UMB data layer:
//   - SOOP Billiards JSON parsers
//   - Cuesco live webtables + liveScore iframe + Redis snapshot parsers & merger
//   - UMB WorldPlayers ranking HTML parser
//   - Cross-tour PBA <-> UMB player identity bridge
//   - UMB transport, cache lifetimes and concurrent service requests
//
// Run via:
//   node --experimental-strip-types scripts/test-umb.mjs

import { register } from "node:module";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { overviewRefreshDelay } from "../src/lib/umb/overview-refresh.ts";

import {
  mergeStreamsWithLiveMatches,
  normalizeUmbPhotoUrl,
  parseSoopGames,
  parseSoopLiveStreams,
  parseSoopMatchPlayer,
  parseSoopMatchRecord,
  parseSoopMatches,
  parseSoopOfficialLiveMatches,
  resolveVenueTimeZone,
  sanitizeHttpsUrl,
  soopKstToUtcIso,
  sortUmbMatchesChronologically,
} from "../src/lib/umb/soop-parse.ts";
import {
  buildFallbackLiveTablesFromSoop,
  mergeCuescoTableWithRedis,
  parseCuescoLiveScoreIframes,
  parseCuescoRedisSnapshot,
  parseCuescoWebtables,
  reconcileCuescoTableWithSoop,
  toUmbLivePollResponse,
} from "../src/lib/umb/cuesco-parse.ts";
import { parseUmbRankings } from "../src/lib/umb/ranking-parse.ts";
import {
  caromLatinKeys,
  findPbaEnglishNameByKorean,
  findPbaKoreanNameByCode,
  matchPbaPlayerCode,
  namesMatchCarom,
  normalizeCaromName,
  normalizeCountryToIso2,
} from "../src/lib/umb/player-bridge.ts";
import {
  findUmbPlayerInIndex,
  getUmbPlayerByNo,
  getUmbPlayerIndex,
} from "../src/lib/umb/player-index.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const fixture = (name) => readFileSync(join(root, "tests", "fixtures", name), "utf8");

let passed = 0;
const failures = [];

function check(name, run) {
  try {
    run();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL  ${name}\n      ${String(error.message).split("\n")[0]}`);
  }
}

// ---------------------------------------------------------------------------
// 1. SOOP games catalog (umb-games.json)
// ---------------------------------------------------------------------------
const gamesJson = JSON.parse(fixture("umb-games.json"));
const tournaments = parseSoopGames(gamesJson);

check("umb-games.json filters out non-UMB games (csc_no == null) and keeps UMB events", () => {
  assert.equal(gamesJson.list.length, 7);
  assert.equal(tournaments.length, 5);
  assert.ok(tournaments.every((t) => t.cscNo > 0 && t.gameNo > 0));
});

check("umb-games.json maps Hurghada 2026 active tournament fields accurately", () => {
  const hurghada = tournaments[0];
  assert.equal(hurghada.gameNo, 221);
  assert.equal(hurghada.cscNo, 215);
  assert.equal(hurghada.status, "PLAYING");
  assert.equal(hurghada.eventCode, "01");
  assert.equal(hurghada.titleEn, "HURGHADA World Cup 3-Cushion 2026");
  assert.equal(hurghada.cityEn, "HURGHADA");
  assert.equal(hurghada.countryCode, "EGY");
  assert.equal(hurghada.venueTimeZone, "Africa/Cairo");
  assert.equal(hurghada.startDate, "2026-12-06");
  assert.equal(hurghada.endDate, "2026-12-12");
  assert.ok(hurghada.logoUrl?.startsWith("https://"));
  assert.equal(tournaments[1].venueTimeZone, "Asia/Seoul");
  assert.equal(tournaments[2].venueTimeZone, "Europe/Paris");
});

check("soopKstToUtcIso converts SOOP KST (+09:00) timestamps to canonical UTC ISO and validates dates", () => {
  assert.equal(soopKstToUtcIso("2026-12-06 18:00:00"), "2026-12-06T09:00:00.000Z");
  assert.equal(soopKstToUtcIso("2026-12-07 00:00:00"), "2026-12-06T15:00:00.000Z");
  assert.equal(soopKstToUtcIso("2026-11-02 11:00"), "2026-11-02T02:00:00.000Z");
  assert.equal(soopKstToUtcIso("2026-02-31 12:00:00"), null);
  assert.equal(soopKstToUtcIso(""), null);
  assert.equal(soopKstToUtcIso(null), null);
});

check("resolveVenueTimeZone maps UMB host countries and city overrides to IANA zones", () => {
  assert.equal(resolveVenueTimeZone("EGY", "HURGHADA"), "Africa/Cairo");
  assert.equal(resolveVenueTimeZone("KOR", "YANGGU"), "Asia/Seoul");
  assert.equal(resolveVenueTimeZone("VIE", "HO CHI MINH"), "Asia/Ho_Chi_Minh");
  assert.equal(resolveVenueTimeZone("FRA", "BLOIS"), "Europe/Paris");
  assert.equal(resolveVenueTimeZone("USA", "Las Vegas"), "America/Los_Angeles");
  assert.equal(resolveVenueTimeZone("USA", "New York"), "America/New_York");
  assert.equal(resolveVenueTimeZone("TUR"), "Europe/Istanbul");
  assert.equal(resolveVenueTimeZone("ESP"), "Europe/Madrid");
  assert.equal(resolveVenueTimeZone("COL"), "America/Bogota");
  assert.equal(resolveVenueTimeZone("UNKNOWN"), null);
});

check("sanitizeHttpsUrl strips http://, javascript:, and relative URLs for CSP compliance", () => {
  assert.equal(sanitizeHttpsUrl("http://eukzintl.cuesco.net/players/40512/a.png"), null);
  assert.equal(sanitizeHttpsUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeHttpsUrl("/static/img/fs.png"), null);
  assert.equal(sanitizeHttpsUrl(""), null);
  assert.equal(
    sanitizeHttpsUrl("https://sports.img.sooplive.com/billiards/game/logo.png"),
    "https://sports.img.sooplive.com/billiards/game/logo.png",
  );

  const synthetic = parseSoopGames({
    list: [
      {
        game_no: 999,
        csc_no: 300,
        game_status: "FINISHED",
        event_code: "01",
        title_en: "Test Event",
        logo_url: "http://insecure.example/logo.png",
        match_min_datetime: "2026-01-01 00:00:00",
        match_max_datetime: "2026-01-07 23:59:59",
      },
    ],
  });
  assert.equal(synthetic.length, 1);
  assert.equal(synthetic[0].logoUrl, null);
});

check("normalizeUmbPhotoUrl strips fs.png placeholders and upgrades Cuesco/Kozoom URLs to HTTPS", () => {
  assert.equal(normalizeUmbPhotoUrl("https://d10vbuomtgnp40.cloudfront.net/players/fs.png"), null);
  assert.equal(normalizeUmbPhotoUrl("/static/img/sub/fs.png"), null);
  assert.equal(normalizeUmbPhotoUrl(""), null);
  assert.equal(normalizeUmbPhotoUrl(null), null);
  assert.equal(
    normalizeUmbPhotoUrl("http://eukzintl.cuesco.net/players/40512/FfGghShTxYyIAtdTPbsD.gif"),
    "https://d10vbuomtgnp40.cloudfront.net/players/40512/FfGghShTxYyIAtdTPbsD.gif",
  );
  assert.equal(
    normalizeUmbPhotoUrl("http://live.kozoom.com/livescore/images/joueurs/live/cavusoglu.jpg"),
    "https://live.kozoom.com/livescore/images/joueurs/live/cavusoglu.jpg",
  );
  // Any other http:// host must still be rejected
  assert.equal(normalizeUmbPhotoUrl("http://insecure.example/players/1/a.png"), null);
  assert.equal(normalizeUmbPhotoUrl("javascript:alert(1)"), null);
});

// ---------------------------------------------------------------------------
// 2. SOOP match record (umb-match-record.json) & matches / streams parsers
// ---------------------------------------------------------------------------
const recordJson = JSON.parse(fixture("umb-match-record.json"));
const record = parseSoopMatchRecord(recordJson, 23487);

check("umb-match-record.json parses Zanetti vs Tasdemir box score and 35 innings", () => {
  assert.ok(record, "record should parse");
  assert.equal(record.matchNo, 23487);
  assert.equal(record.gameTitle, "YANGGU World Cup 3-Cushion 2026");
  assert.equal(record.players.length, 2);

  const [zanetti, tasdemir] = record.players;
  assert.equal(zanetti.playerNo, 283);
  assert.equal(zanetti.nameEn, "Marco ZANETTI");
  assert.equal(zanetti.score, 42);
  assert.equal(zanetti.innings, 35);
  assert.equal(zanetti.average, 1.2);
  assert.equal(zanetti.highRun1, 6);
  assert.equal(zanetti.highRun2, 5);
  assert.equal(zanetti.result, "LOSE");
  assert.ok(zanetti.photoUrl?.startsWith("https://"));

  assert.equal(tasdemir.playerNo, 313);
  assert.equal(tasdemir.nameEn, "Tayfun TASDEMIR");
  assert.equal(tasdemir.score, 50);
  assert.equal(tasdemir.innings, 35);
  assert.equal(tasdemir.average, 1.428);
  assert.equal(tasdemir.highRun1, 9);
  assert.equal(tasdemir.highRun2, 6);
  assert.equal(tasdemir.result, "WIN");

  assert.equal(record.sets.length, 1);
  assert.equal(record.sets[0].setNo, 1);
  assert.equal(record.sets[0].innings.length, 35);
});

check("umb-match-record.json per-inning turns reconcile to exact final scores", () => {
  assert.ok(record);
  const innings = record.sets[0].innings;
  for (let side = 0; side < 2; side += 1) {
    let running = 0;
    for (let i = 0; i < innings.length; i += 1) {
      assert.equal(innings[i].inning, i + 1);
      const cell = innings[i].players[side];
      running += cell.addScore;
      assert.equal(cell.sumScore, running);
    }
    assert.equal(running, record.players[side].score);
  }
});

check("parseSoopMatchRecord returns null for invalid/empty payloads", () => {
  assert.equal(parseSoopMatchRecord(null, 1), null);
  assert.equal(parseSoopMatchRecord({}, 1), null);
  assert.equal(parseSoopMatchRecord({ player_list: [] }, 1), null);
});

check("parseSoopMatches handles both array (today) and match_list payloads, brokeFirst, and http stripping", () => {
  const rawMatch = {
    match_no: 23487,
    game_no: 217,
    record_yn: "Y",
    stage_type: "FINALS",
    stage_name: "FINAL-16",
    stage_group_name: "16",
    match_table_no: 1,
    match_datetime: "2026-11-07 12:00:00",
    match_status: "FINISHED",
    replay_no: 211957841,
    highlight_no: 0,
    live_id: "afbilliards1",
    broad_no: 0,
    title_en: "YANGGU World Cup 3-Cushion 2026",
    player_list: [
      {
        player_no: 283,
        name_en: "Marco ZANETTI",
        name_ko: "마르코 자네티",
        nick: "M. ZANETTI",
        nationality: "ita",
        photo: "http://insecure.example/photo.png",
        flag: "https://d1i22d35u9cvpo.cloudfront.net/website/flag/ITA.png",
        total_score: 50,
        total_inning: 30,
        total_average: "1.666",
        highrun1: 8,
        highrun2: 6,
        ext_score: 2,
        result: "WIN",
        first_attack_no: 283,
      },
      {
        player_no: 313,
        name_en: "Tayfun TASDEMIR",
        nationality: "TUR",
        total_score: 0,
        total_inning: 0,
        total_average: "0.000",
        result: "NONE",
        first_attack_no: 283,
      },
    ],
  };

  const fromArray = parseSoopMatches([rawMatch]);
  const fromObject = parseSoopMatches({ match_list: [rawMatch] });
  assert.deepEqual(fromArray, fromObject);
  assert.equal(fromArray[0].hasRecord, true);
  assert.equal(fromArray[0].replayNo, 211957841);
  assert.equal(fromArray[0].players[0].brokeFirst, true);
  assert.equal(fromArray[0].players[0].extScore, 2);
  assert.equal(fromArray[0].players[0].nationality, "ITA");
  assert.equal(fromArray[0].players[0].photoUrl, null);
  assert.ok(fromArray[0].players[0].flagUrl?.startsWith("https://"));
  assert.equal(fromArray[0].players[1].brokeFirst, false);
  assert.equal(fromArray[0].players[1].average, null);

  const fallbackPlayer = parseSoopMatchPlayer({ player_no: 1, nick: "J. DOE", total_score: 10, total_inning: 5 });
  assert.equal(fallbackPlayer.nameEn, "J. DOE");
  assert.equal(fallbackPlayer.average, 2);
  assert.equal(fallbackPlayer.isTbd, undefined);

  // SOOP future-round placeholder `{ player_no: 0 }` must set isTbd: true
  const tbdPlayer = parseSoopMatchPlayer({ player_no: 0 });
  assert.equal(tbdPlayer.playerNo, 0);
  assert.equal(tbdPlayer.nameEn, "");
  assert.equal(tbdPlayer.isTbd, true);

  // kickoffIso + chronological sorting
  assert.equal(fromArray[0].kickoffIso, "2026-11-07T03:00:00.000Z");
  const unsorted = parseSoopMatches([
    { match_no: 2, game_no: 221, match_table_no: 2, match_datetime: "2026-12-07 00:00:00", player_list: [] },
    { match_no: 1, game_no: 221, match_table_no: 1, match_datetime: "2026-12-06 18:00:00", player_list: [] },
    { match_no: 3, game_no: 221, match_table_no: 1, match_datetime: "", player_list: [] },
  ]);
  const sorted = sortUmbMatchesChronologically(unsorted);
  assert.deepEqual(
    sorted.map((m) => m.matchNo),
    [1, 2, 3],
  );
});

check("parseSoopLiveStreams merges official and community streams, decodes entities, and deduplicates", () => {
  const streams = parseSoopLiveStreams({
    official_live_list: [
      {
        broad_no: 101,
        broad_title: "Hurghada Table 1 &amp; Official",
        current_viewer: "1200",
        live_id: "afbilliards1",
      },
    ],
    billiard_live_list: [
      {
        broad_no: 101,
        broad_title: "Duplicate should keep official=true",
        current_viewer: "1200",
        user_id: "afbilliards1",
      },
      {
        broad_no: 202,
        broad_title: "1st Women&#039;s Tournament",
        current_viewer: "45",
        user_id: "ryongsabu",
      },
    ],
  });
  assert.equal(streams.length, 2);
  assert.deepEqual(streams[0], {
    broadNo: 101,
    title: "Hurghada Table 1 & Official",
    viewers: 1200,
    liveId: "afbilliards1",
    official: true,
  });
  assert.deepEqual(streams[1], {
    broadNo: 202,
    title: "1st Women's Tournament",
    viewers: 45,
    liveId: "ryongsabu",
    official: false,
  });
});

// ---------------------------------------------------------------------------
// 3. Cuesco webtables + liveScore iframes + Redis snapshot (umb-webtables.html, umb-redis-live.json)
// ---------------------------------------------------------------------------
const webtablesHtml = fixture("umb-webtables.html");
const redisJson = JSON.parse(fixture("umb-redis-live.json"));

const webtables = parseCuescoWebtables(webtablesHtml);
const redisSnapshot = parseCuescoRedisSnapshot(redisJson);

check("umb-webtables.html parses all 6 active Hurghada tables cleanly", () => {
  assert.equal(webtables.length, 6);
  assert.deepEqual(
    webtables.map((t) => t.tableNo),
    [1, 2, 3, 6, 7, 8],
  );

  const t1 = webtables[0];
  assert.equal(t1.roundLabel, "PPPQ - GROUP A");
  assert.equal(t1.kickoff, "11:00");
  assert.equal(t1.innings, 1);
  assert.equal(t1.players[0].id, "40512");
  assert.equal(t1.players[0].name, "Gerritsen BEERSMA");
  assert.equal(
    t1.players[0].photoUrl,
    "https://d10vbuomtgnp40.cloudfront.net/players/40512/FfGghShTxYyIAtdTPbsD.gif",
  );
  assert.equal(t1.players[1].id, "40408");
  assert.equal(t1.players[1].name, "Sameh EL NAGAR");
  assert.equal(
    t1.players[1].photoUrl,
    "https://d10vbuomtgnp40.cloudfront.net/players/40408/s0IWNM942CLYov5yIFG5.png",
  );

  // Table 2 has a fallback /static/img/sub/fs.png avatar -> id and photoUrl must be null
  const t2 = webtables[1];
  assert.equal(t2.players[0].id, null);
  assert.equal(t2.players[0].photoUrl, null);
  assert.equal(t2.players[0].name, "Joeri WILKOWSKI");
  assert.equal(t2.players[1].id, "39835");

  // Table 3 player 2 has http://live.kozoom.com/... -> upgraded to https://live.kozoom.com/...
  const t3 = webtables[2];
  assert.equal(
    t3.players[1].photoUrl,
    "https://live.kozoom.com/livescore/images/joueurs/live/cavusoglu.jpg",
  );

  // Ensure zero http:// photoUrl leaks across all parsed webtables
  for (const table of webtables) {
    for (const p of table.players) {
      if (p.photoUrl) assert.ok(p.photoUrl.startsWith("https://"), `non-HTTPS photoUrl: ${p.photoUrl}`);
    }
  }

  // Table 8 is at INN 0 -> status unknown and average null
  const t8 = webtables.at(-1);
  assert.ok(t8);
  assert.equal(t8.tableNo, 8);
  assert.equal(t8.innings, 0);
  assert.equal(t8.status, "unknown");
  assert.equal(t8.players[0].average, null);
});

check("umb-redis-live.json parses live Redis snapshot and enriches Table 1", () => {
  assert.ok(redisSnapshot, "redis snapshot should parse");
  assert.equal(redisSnapshot.status, "playing");
  assert.equal(redisSnapshot.currentPlayerId, "40512");
  assert.equal(redisSnapshot.inning, 1);
  assert.equal(redisSnapshot.players[0].id, "40512");
  assert.equal(redisSnapshot.players[1].id, "40408");

  const merged = mergeCuescoTableWithRedis(webtables[0], redisSnapshot);
  assert.equal(merged.status, "playing");
  assert.equal(merged.currentPlayerId, "40512");
  assert.equal(merged.lastEventAtMs, 1796475532195);
  assert.equal(merged.players[0].isCurrent, true);
  assert.equal(merged.players[1].isCurrent, false);
});

check("reconcileCuescoTableWithSoop attaches kickoffIso/matchNo and gates pre-session/stale tables to scheduled", () => {
  const soopSample = parseSoopMatches([
    {
      match_no: 23519,
      game_no: 221,
      match_table_no: 1,
      match_datetime: "2026-12-06 18:00:00",
      match_status: "READY",
      stage_name: "PPPQ",
      stage_group_name: "A",
      player_list: [
        { player_no: 853, name_en: "Gerritsen BEERSMA", nick: "G. BEERSMA", nationality: "NED" },
        { player_no: 1029, name_en: "Sameh EL NAGAR", nick: "S. EL NAGAR", nationality: "EGY" },
      ],
    },
  ]);

  const merged = mergeCuescoTableWithRedis(webtables[0], redisSnapshot);

  // 1h40m BEFORE 18:00 KST (09:00Z): 07:20Z -> must gate to "scheduled" (never false LIVE)
  const beforeKickoff = reconcileCuescoTableWithSoop(
    merged,
    soopSample,
    Date.parse("2026-12-06T07:20:00.000Z"),
  );
  assert.equal(beforeKickoff.status, "scheduled");
  assert.equal(beforeKickoff.kickoffIso, "2026-12-06T09:00:00.000Z");
  assert.equal(beforeKickoff.matchNo, 23519);
  assert.equal(beforeKickoff.players[0].playerNo, 853);
  assert.equal(beforeKickoff.players[1].playerNo, 1029);
  assert.equal(beforeKickoff.currentPlayerId, null);
  assert.equal(beforeKickoff.players[0].isCurrent, false);

  // After kickoff (09:05Z), WITH stale Redis event from yesterday (>2h old) & 0:0 -> still "scheduled"
  const staleRedis = reconcileCuescoTableWithSoop(
    { ...merged, lastEventAtMs: Date.parse("2026-12-05T10:42:33.000Z") },
    soopSample,
    Date.parse("2026-12-06T09:05:00.000Z"),
  );
  assert.equal(staleRedis.status, "scheduled");

  // After kickoff (09:05Z) with fresh Redis event -> genuinely "playing"
  const genuineLive = reconcileCuescoTableWithSoop(
    { ...merged, lastEventAtMs: Date.parse("2026-12-06T09:04:00.000Z") },
    soopSample,
    Date.parse("2026-12-06T09:05:00.000Z"),
  );
  assert.equal(genuineLive.status, "playing");
  assert.equal(genuineLive.players[0].isCurrent, true);

  // Active scoring (score > 0) stays "playing" even if SOOP status hasn't flipped yet
  const activeScore = reconcileCuescoTableWithSoop(
    {
      ...merged,
      players: [
        { ...merged.players[0], score: 3 },
        merged.players[1],
      ],
    },
    soopSample,
    Date.parse("2026-12-06T09:05:00.000Z"),
  );
  assert.equal(activeScore.status, "playing");
});

check("mergeCuescoTableWithRedis handles swapped player order, active runs, timeouts, and paused state", () => {
  const activeSnap = parseCuescoRedisSnapshot({
    game: {
      status: "paused",
      current_player: "40408",
      player1: { id: "40408", score: "24", current_score: "5", innings: "12", hr: "7", used_timeouts: "1" },
      player2: { id: "40512", score: "18", current_score: "0", innings: "12", hr: "4", used_timeouts: "2" },
    },
    system: { inning: "12", extensionMode: "false", timeSmi: "1796475999000" },
  });
  const merged = mergeCuescoTableWithRedis(webtables[0], activeSnap);
  assert.equal(merged.status, "paused");
  assert.equal(merged.innings, 12);
  // Player 0 in webtables is 40512 (matched to Redis player2), Player 1 is 40408 (matched to Redis player1)
  assert.equal(merged.players[0].id, "40512");
  assert.equal(merged.players[0].score, 18);
  assert.equal(merged.players[0].currentRun, 0);
  assert.equal(merged.players[0].average, 1.5);
  assert.equal(merged.players[0].highRun, 4);
  assert.equal(merged.players[0].timeoutsUsed, 2);
  assert.equal(merged.players[0].isCurrent, false);

  assert.equal(merged.players[1].id, "40408");
  assert.equal(merged.players[1].score, 24);
  assert.equal(merged.players[1].currentRun, 5);
  assert.equal(merged.players[1].average, 2);
  assert.equal(merged.players[1].highRun, 7);
  assert.equal(merged.players[1].timeoutsUsed, 1);
  assert.equal(merged.players[1].isCurrent, true);
});

check("parseCuescoLiveScoreIframes extracts table refs from raw and HTML-escaped query strings", () => {
  const html = `
    <iframe src="http://score.cuesco.net/tv/scoreBoard?loginid=umb_2&amp;id=27854&amp;type=TOURNAMENT"></iframe>
    <iframe src="http://score.cuesco.net/tv/scoreBoard?loginid=umb_1&id=27848&type=TOURNAMENT"></iframe>
    <iframe src="http://score.cuesco.net/tv/scoreBoard?loginid=umb_3&id=bad&type=TOURNAMENT"></iframe>
  `;
  const refs = parseCuescoLiveScoreIframes(html);
  assert.deepEqual(refs, [
    { tableNo: 1, gameId: "27848", type: "TOURNAMENT", keyName: "TOURNAMENT-27848" },
    { tableNo: 2, gameId: "27854", type: "TOURNAMENT", keyName: "TOURNAMENT-27854" },
  ]);
});

// ---------------------------------------------------------------------------
// 4. UMB WorldPlayers rankings (umb-ranking.html)
// ---------------------------------------------------------------------------
const rankingHtml = fixture("umb-ranking.html");
const rankings = parseUmbRankings(rankingHtml);

check("umb-ranking.html parses edition label, HTTPS PDF URL, and all 20 snapshot rows", () => {
  assert.equal(rankings.editionLabel, "WorldPlayers - Edition 25/2026 (04.12.2026)");
  assert.ok(rankings.pdfUrl?.startsWith("https://www.umb-carom.org/uploads/rankings/"));
  assert.ok(rankings.pdfUrl?.endsWith(".pdf"));
  assert.equal(rankings.rows.length, 20);

  assert.deepEqual(rankings.rows[0], { pos: 1, name: "MERCKX Eddy", federation: "BE", points: 474 });
  assert.deepEqual(rankings.rows[1], { pos: 2, name: "CHO Myung Woo", federation: "KR", points: 458 });
  assert.deepEqual(rankings.rows[4], { pos: 5, name: "BAO Phuong Vinh", federation: "VN", points: 296 });
  assert.deepEqual(rankings.rows[8], { pos: 9, name: "CAUDRON Frederic", federation: "BE", points: 273 });
});

check("umb-ranking.html handles suspended warning glyphs, HTML entities, 4-letter feds, and negative points", () => {
  const kimJunTae = rankings.rows.find((r) => r.pos === 230);
  assert.deepEqual(kimJunTae, { pos: 230, name: "KIM Jun Tae", federation: "KR", points: 12 });

  const giannakou = rankings.rows.find((r) => r.pos === 2109);
  assert.deepEqual(giannakou, { pos: 2109, name: "GIANNAKOU Christos", federation: "CY", points: 0 });

  const molina = rankings.rows.find((r) => r.pos === 2624);
  assert.deepEqual(molina, { pos: 2624, name: "MOLINA Martínez Eduardo", federation: "ES", points: 0 });

  const ncbf = rankings.rows.find((r) => r.pos === 2975);
  assert.equal(ncbf?.federation, "NCBF");

  const sanchez = rankings.rows.find((r) => r.pos === 3510);
  assert.deepEqual(sanchez, { pos: 3510, name: "SANCHEZ Daniel", federation: "ES", points: 0 });

  const negativePts = rankings.rows.find((r) => r.pos === 3617);
  assert.equal(negativePts?.points, -1);

  // http:// PDF link must be stripped to null
  const insecurePdf = parseUmbRankings(`<a href="http://evil.example/rank.pdf">PDF</a>`);
  assert.equal(insecurePdf.pdfUrl, null);

  // Preceding non-edition <option selected> ("In this ranking") must never shadow the Edition label
  const dualSelectedNoHeading = parseUmbRankings(
    `<select><option selected>In this ranking</option></select>` +
      `<select><option selected>WorldPlayers - Edition 25/2026 (04.12.2026)</option></select>`,
  );
  assert.equal(dualSelectedNoHeading.editionLabel, "WorldPlayers - Edition 25/2026 (04.12.2026)");
});

// ---------------------------------------------------------------------------
// 5. Cross-tour player bridge (player-bridge.ts)
// ---------------------------------------------------------------------------
check("normalizeCaromName strips diacritics, Turkish dotless i, Vietnamese d-stroke, warning emoji, and punctuation", () => {
  assert.equal(normalizeCaromName("MOLINA Martínez Eduardo"), "molina martinez eduardo");
  assert.equal(normalizeCaromName("ARIAS Lu\u0131s"), "arias luis");
  assert.equal(normalizeCaromName("Trần Đức Minh"), "tran duc minh");
  assert.equal(normalizeCaromName("KIM Jun Tae ⚠️"), "kim jun tae");
  assert.equal(normalizeCaromName("Jun-tae KIM"), "jun tae kim");
  assert.equal(normalizeCaromName("프레드릭 쿠드롱"), "프레드릭 쿠드롱");
});

check("matchPbaPlayerCode resolves known crossover stars across Hangul, SOOP First-LAST, and UMB LAST-First", () => {
  assert.equal(matchPbaPlayerCode({ nameKo: "프레드릭 쿠드롱" }), "M0017122");
  assert.equal(matchPbaPlayerCode({ nameEn: "CAUDRON Frederic" }), "M0017122");
  assert.equal(matchPbaPlayerCode({ nameEn: "Frederic CAUDRON" }), "M0017122");

  assert.equal(matchPbaPlayerCode({ nameKo: "다니엘 산체스" }), "M0022424");
  assert.equal(matchPbaPlayerCode({ nameEn: "SANCHEZ Daniel" }), "M0022424");
  assert.equal(matchPbaPlayerCode({ nameEn: "Daniel SANCHEZ" }), "M0022424");

  assert.equal(matchPbaPlayerCode({ nameEn: "HOFMAN Glenn" }), "M0017133");
  assert.equal(matchPbaPlayerCode({ nameEn: "KIM Jun Tae" }), "M0024069");
  assert.equal(matchPbaPlayerCode({ nameEn: "SAYGINER Semih" }), "M0022428");
  assert.equal(matchPbaPlayerCode({ nameEn: "COKLU Murat Naci" }), "M0022426");
  assert.equal(matchPbaPlayerCode({ nameEn: "CENET Lutfi" }), "M0022425");
  assert.equal(matchPbaPlayerCode({ nameEn: "LEPPENS Eddy" }), "M0017156");
  assert.equal(matchPbaPlayerCode({ nameEn: "TRAN Duc Minh" }), "M0020019");
  assert.equal(matchPbaPlayerCode({ nameEn: "CHO Jae Ho" }), "M0017784");
  assert.equal(matchPbaPlayerCode({ nameEn: "CHOI Sung Won" }), "M0022430");
  assert.equal(matchPbaPlayerCode({ nameKo: "마 꽝" }), "M0024008");
  assert.equal(matchPbaPlayerCode({ nameKo: "마꽝" }), "M0024008");

  // Multi-word surname rotation (Jean-Paul DE BRUIJN <-> DE BRUIJN Jean-Paul)
  const deBruijnCode = matchPbaPlayerCode({ nameEn: "DE BRUIJN Jean-Paul" });
  assert.ok(deBruijnCode, "DE BRUIJN Jean-Paul should match PBA profile");
  assert.equal(deBruijnCode, matchPbaPlayerCode({ nameKo: "장폴 드 브루윈" }));

  // Reverse helpers
  assert.equal(findPbaKoreanNameByCode("M0017122"), "프레드릭 쿠드롱");
  assert.equal(findPbaEnglishNameByKorean("프레드릭 쿠드롱"), "Frederic CAUDRON");
});

check("matchPbaPlayerCode avoids false positives on non-PBA UMB stars, surname-only queries, and swapped syllables", () => {
  assert.equal(matchPbaPlayerCode({ nameEn: "MERCKX Eddy" }), null);
  assert.equal(matchPbaPlayerCode({ nameEn: "JASPERS Dick" }), null);
  assert.equal(matchPbaPlayerCode({ nameEn: "BAO Phuong Vinh" }), null);
  assert.equal(matchPbaPlayerCode({ nameEn: "SIDHOM Sameh" }), null);
  assert.equal(matchPbaPlayerCode({ nameEn: "TASDEMIR Tayfun" }), null);
  assert.equal(matchPbaPlayerCode({ nameEn: "SANCHEZ Ubaldo" }), null);
  assert.equal(matchPbaPlayerCode({ nameEn: "SANCHEZ" }), null);
  assert.equal(matchPbaPlayerCode({ nameEn: "" }), null);

  // Syllable order preservation: Min-su KIM must NOT match Su-min KIM
  assert.equal(
    namesMatchCarom({ nameEn: "Min-su KIM" }, { nameEn: "KIM Su Min" }),
    false,
  );
  assert.equal(
    namesMatchCarom({ nameEn: "Min-su KIM" }, { nameEn: "KIM Min Su" }),
    true,
  );
  assert.ok(caromLatinKeys("Jun-tae KIM").includes("kim juntae"));
  assert.ok(caromLatinKeys("KIM Jun Tae").includes("kim juntae"));
});

check("normalizeCountryToIso2 maps IOC/ISO-3, ISO-2, and English country names consistently", () => {
  assert.equal(normalizeCountryToIso2("KOR"), "KR");
  assert.equal(normalizeCountryToIso2("VIE"), "VN");
  assert.equal(normalizeCountryToIso2("VNM"), "VN");
  assert.equal(normalizeCountryToIso2("NED"), "NL");
  assert.equal(normalizeCountryToIso2("BEL"), "BE");
  assert.equal(normalizeCountryToIso2("Belgium"), "BE");
  assert.equal(normalizeCountryToIso2("Spain"), "ES");
  assert.equal(normalizeCountryToIso2("Türkiye"), "TR");
  assert.equal(normalizeCountryToIso2("EG"), "EG");
  assert.equal(normalizeCountryToIso2(""), null);
});

// ---------------------------------------------------------------------------
// 6. Local player directory
// ---------------------------------------------------------------------------
check("src/lib/umb/data/players.json and player-index.ts provide 800+ UMB players with verified HTTPS PFPs", () => {
  const all = getUmbPlayerIndex();
  assert.ok(all.length >= 800, `expected >= 800 UMB players, got ${all.length}`);

  for (const p of all) {
    assert.ok(p.playerNo > 0);
    if (p.photoUrl) {
      assert.ok(p.photoUrl.startsWith("https://"), `non-HTTPS photoUrl for ${p.playerNo}: ${p.photoUrl}`);
      assert.equal(/\/fs\.png$/i.test(p.photoUrl), false, `fs.png leaked for ${p.playerNo}`);
    }
  }

  // Verify top stars by playerNo
  const merckx = getUmbPlayerByNo(309);
  assert.ok(merckx && merckx.photoUrl?.startsWith("https://"), "Eddy Merckx (#309) should have HTTPS PFP");
  const cho = getUmbPlayerByNo(285);
  assert.ok(cho && cho.photoUrl?.startsWith("https://"), "Cho Myung-woo (#285) should have HTTPS PFP");
  const tranQc = getUmbPlayerByNo(299);
  assert.ok(tranQc && tranQc.photoUrl?.startsWith("https://"), "Tran Quyet Chien (#299) should have HTTPS PFP");
  const baoPv = getUmbPlayerByNo(307);
  assert.ok(baoPv && baoPv.photoUrl?.startsWith("https://"), "Bao Phuong Vinh (#307) should have HTTPS PFP");
  const caudron = getUmbPlayerByNo(1461);
  assert.ok(caudron && caudron.photoUrl?.startsWith("https://"), "Frederic Caudron (#1461) should have HTTPS PFP");

  // Verify name + federation lookup from UMB ranking format ("LAST First", ISO-2)
  assert.equal(findUmbPlayerInIndex({ nameEn: "MERCKX Eddy", federation: "BE" })?.playerNo, 309);
  assert.equal(findUmbPlayerInIndex({ nameEn: "CHO Myung Woo", federation: "KR" })?.playerNo, 285);
  assert.equal(findUmbPlayerInIndex({ nameEn: "TRAN Quyet Chien", federation: "VN" })?.playerNo, 299);
  assert.equal(findUmbPlayerInIndex({ nameEn: "BAO Phuong Vinh", federation: "VN" })?.playerNo, 307);
  assert.equal(findUmbPlayerInIndex({ nameEn: "CAUDRON Frederic", federation: "BE" })?.playerNo, 1461);
  assert.equal(findUmbPlayerInIndex({ nameKo: "프레드릭 쿠드롱" })?.playerNo, 1461);
});

// 7. Polling and overview refresh contracts
check("toUmbLivePollResponse strips heavy schedule arrays and /api/umb/live supports ?mode=poll", () => {
  const sampleMatch = parseSoopMatches([
    {
      match_no: 99999,
      game_no: 221,
      match_table_no: 1,
      match_datetime: "2026-12-06 18:00:00",
      match_status: "READY",
      player_list: [],
    },
  ])[0];

  const fullFeed = {
    reachable: true,
    fetchedAt: "2026-12-06T09:00:00.000Z",
    activeTournament: tournaments[0],
    tables: webtables.slice(0, 2),
    todayMatches: [sampleMatch],
    scheduleMatches: Array.from({ length: 50 }, () => sampleMatch),
    streams: [{ broadNo: 101, title: "Live T1", viewers: 500, liveId: "afbilliards1", official: true }],
  };

  const poll = toUmbLivePollResponse(fullFeed);
  assert.equal("todayMatches" in poll, false);
  assert.equal("scheduleMatches" in poll, false);
  assert.equal(poll.reachable, true);
  assert.equal(poll.fetchedAt, fullFeed.fetchedAt);
  assert.equal(poll.activeTournament?.gameNo, 221);
  assert.equal(poll.tables.length, 2);
  assert.equal(poll.streams.length, 1);
  assert.ok(
    JSON.stringify(poll).length < JSON.stringify(fullFeed).length * 0.4,
    "poll payload should be dramatically smaller than full feed with scheduleMatches",
  );

  const liveRouteSrc = readFileSync(join(root, "src", "app", "api", "umb", "live", "route.ts"), "utf8");
  assert.match(liveRouteSrc, /searchParams\.get\(["']mode["']\)\s*===\s*["']poll["']/);
  assert.match(liveRouteSrc, /includeSchedule:\s*!pollMode/);
  assert.match(liveRouteSrc, /toUmbLivePollResponse/);
});

check("the UMB hub can be prerendered while live requests stay dynamic", () => {
  const hub = readFileSync(join(root, "src/app/umb/page.tsx"), "utf8");
  const live = readFileSync(join(root, "src/app/api/umb/live/route.ts"), "utf8");
  assert.doesNotMatch(hub, /force-dynamic/);
  const ttl = Number(hub.match(/export const revalidate = (\d+)/)?.[1]);
  assert.ok(ttl > 0 && ttl <= 15);
  assert.match(live, /export const dynamic = "force-dynamic"/);
  assert.match(live, /"no-store"/);
});

check("a stale overview retries a slow rebuild, then stops on a healthy idle snapshot", () => {
  const idle = { live: false, degraded: false };
  assert.equal(overviewRefreshDelay(idle, 1_000, 0), null);
  assert.deepEqual([0, 1, 2, 3].map(n => overviewRefreshDelay(idle, 60_000, n)),
    [4_000, 4_000, 4_000, null]);
  assert.equal(overviewRefreshDelay({ ...idle, live: true }, 1_000, 0), 30_000);
});

check("a recently failed overview waits for revalidation and keeps checking for recovery", () => {
  const degraded = { live: false, degraded: true };
  assert.equal(overviewRefreshDelay(degraded, 1_000, 0), 15_000);
  assert.equal(overviewRefreshDelay(degraded, 16_000, 1), 4_000);
  assert.equal(overviewRefreshDelay(degraded, 60_000, 3), 30_000);
});

check("mergeCuescoTableWithRedis ignores stale Redis snapshots from a different match on the same table", () => {
  const mismatchedSnap = parseCuescoRedisSnapshot({
    game: {
      status: "playing",
      current_player: "99901",
      player1: { id: "99901", score: "39", current_score: "7", innings: "18", hr: "11", used_timeouts: "2" },
      player2: { id: "99902", score: "27", current_score: "0", innings: "18", hr: "6", used_timeouts: "1" },
    },
    system: { inning: "18", extensionMode: "false", timeSmi: "1796475999000" },
  });
  const guarded = mergeCuescoTableWithRedis(webtables[0], mismatchedSnap);
  // Table 1 players are 40512 & 40408 at 0:0 — must NOT inherit 39:27 from mismatched IDs 99901/99902
  assert.equal(guarded.players[0].id, "40512");
  assert.equal(guarded.players[0].score, webtables[0].players[0].score);
  assert.equal(guarded.players[1].score, webtables[0].players[1].score);
  assert.equal(guarded.innings, webtables[0].innings);
});

// ---------------------------------------------------------------------------
// 8. Live SOOP fallback tables, stream merging, bogus 0.000 live avg guard, watch metadata
// ---------------------------------------------------------------------------
check("parseSoopMatchPlayer returns null average when SOOP live match reports score > 0 with 0 innings and 0.000 avg", () => {
  const livePlayer = parseSoopMatchPlayer({
    player_no: 463,
    name_en: "Jean Paul DE BRUIJN",
    nationality: "NED",
    total_score: 23,
    total_inning: 0,
    total_average: "0.000",
    result: "NONE",
  });
  assert.equal(livePlayer.score, 23);
  assert.equal(livePlayer.innings, 0);
  assert.equal(livePlayer.average, null);

  // Finished match with real innings keeps exact average (even if 0.000 with 0 score)
  const finishedZero = parseSoopMatchPlayer({
    player_no: 463,
    name_en: "Jean Paul DE BRUIJN",
    total_score: 0,
    total_inning: 10,
    total_average: "0.000",
    result: "LOSE",
  });
  assert.equal(finishedZero.average, 0);
});

check("buildFallbackLiveTablesFromSoop synthesizes live tables when Cuesco webtables is empty and merges Redis", () => {
  const soopLivePayload = {
    official_live_list: [
      {
        match_no: 23807,
        game_no: 221,
        stage_type: "QUALIFIERS",
        stage_name: "Qual.",
        stage_group_name: "A",
        match_table_no: 1,
        match_datetime: "2026-12-09 17:00:00",
        match_status: "PLAYING",
        live_id: "afbilliards1",
        broad_no: 299187287,
        broad_title: "[HUWC2026_QUAL] J.D. LIM vs J.P. DE BRUIJN",
        current_viewer: "271",
        player_list: [
          {
            player_no: 463,
            name_en: "Jean Paul DE BRUIJN",
            nationality: "NED",
            photo: "https://d10vbuomtgnp40.cloudfront.net/players/12/a.png",
            total_score: 23,
            total_inning: 0,
            total_average: "0.000",
          },
          {
            player_no: 1439,
            name_en: "Jung Deok LIM",
            nationality: "KOR",
            photo: "https://d10vbuomtgnp40.cloudfront.net/players/40672/b.gif",
            total_score: 16,
            total_inning: 0,
            total_average: "0.000",
          },
        ],
      },
    ],
  };

  const liveMatches = parseSoopOfficialLiveMatches(soopLivePayload);
  const streams = parseSoopLiveStreams(soopLivePayload);
  assert.equal(liveMatches.length, 1);
  assert.equal(streams.length, 1);
  assert.equal(streams[0].matchNo, 23807);
  assert.equal(streams[0].tableNo, 1);

  // Without Cuesco webtables OR Redis -> SOOP fallback table still renders with watch link!
  const soopOnly = buildFallbackLiveTablesFromSoop(liveMatches, streams, []);
  assert.equal(soopOnly.length, 1);
  assert.equal(soopOnly[0].tableNo, 1);
  assert.equal(soopOnly[0].matchNo, 23807);
  assert.equal(soopOnly[0].status, "playing");
  assert.equal(soopOnly[0].source, "soop");
  assert.equal(soopOnly[0].liveId, "afbilliards1");
  assert.equal(soopOnly[0].broadNo, 299187287);
  assert.equal(soopOnly[0].viewers, 271);
  assert.equal(soopOnly[0].players[0].nationality, "NED");
  assert.equal(soopOnly[0].players[0].average, null);

  // With Redis snapshot present even when webtables failed -> upgraded with live innings/avg/turn!
  const redisSnap = parseCuescoRedisSnapshot({
    game: {
      status: "playing",
      current_player: "40672",
      player1: { id: "40672", score: "17", current_score: "1", innings: "14", hr: "5", used_timeouts: "1" },
      player2: { id: "12", score: "23", current_score: "0", innings: "14", hr: "6", used_timeouts: "0" },
    },
    system: { inning: "14", timeSmi: String(Date.now()) },
  });
  const redisMap = new Map([[1, redisSnap]]);
  const enriched = buildFallbackLiveTablesFromSoop(liveMatches, streams, [], redisMap);
  assert.equal(enriched.length, 1);
  assert.equal(enriched[0].source, "cuesco");
  assert.equal(enriched[0].innings, 14);
  assert.equal(enriched[0].players[0].score, 23);
  assert.equal(enriched[0].players[0].average, 1.643);
  assert.equal(enriched[0].players[1].score, 17);
  assert.equal(enriched[0].players[1].isCurrent, true);
  assert.equal(enriched[0].players[1].currentRun, 1);

  // Fallback streams from PLAYING schedule matches when /api/match/live returns empty
  const fallbackStreams = mergeStreamsWithLiveMatches([], liveMatches);
  assert.equal(fallbackStreams.length, 1);
  assert.equal(fallbackStreams[0].broadNo, 299187287);
  assert.equal(fallbackStreams[0].liveId, "afbilliards1");
  assert.equal(fallbackStreams[0].official, true);

  // Reconcile attaches liveId, broadNo, viewers, gameNo, and player nationality onto Cuesco tables
  const reconciled = reconcileCuescoTableWithSoop(
    {
      ...webtables[0],
      tableNo: 1,
      players: [
        { ...webtables[0].players[0], id: "12", name: "Jean Paul DE BRUIJN", score: 23 },
        { ...webtables[0].players[1], id: "40672", name: "LIM Jung Deok", score: 16 },
      ],
    },
    liveMatches,
    Date.parse("2026-12-09T08:40:00.000Z"),
    streams,
  );
  assert.equal(reconciled.matchNo, 23807);
  assert.equal(reconciled.gameNo, 221);
  assert.equal(reconciled.liveId, "afbilliards1");
  assert.equal(reconciled.broadNo, 299187287);
  assert.equal(reconciled.viewers, 271);
  assert.equal(reconciled.players[0].nationality, "NED");
  assert.equal(reconciled.players[1].nationality, "KOR");

  // Reversed Cuesco player order must still align to SOOP canonical [0, 1] slots (PBA-36)
  const reversedReconciled = reconcileCuescoTableWithSoop(
    {
      ...webtables[0],
      tableNo: 1,
      players: [
        { ...webtables[0].players[0], id: "40672", name: "LIM Jung Deok", score: 16 },
        { ...webtables[0].players[1], id: "12", name: "Jean Paul DE BRUIJN", score: 23 },
      ],
    },
    liveMatches,
    Date.parse("2026-12-09T08:40:00.000Z"),
    streams,
  );
  assert.equal(reversedReconciled.players[0].name, "Jean Paul DE BRUIJN");
  assert.equal(reversedReconciled.players[0].score, 23);
  assert.equal(reversedReconciled.players[0].nationality, "NED");
  assert.equal(reversedReconciled.players[1].name, "LIM Jung Deok");
  assert.equal(reversedReconciled.players[1].score, 16);
  assert.equal(reversedReconciled.players[1].nationality, "KOR");
});


check("explicit offsets validate the local calendar before UTC conversion", () => {
  for (const suffix of ["Z", "+09:00", "-0500"]) {
    assert.equal(soopKstToUtcIso("2026-02-29T04:30:00" + suffix), null);
    assert.equal(soopKstToUtcIso("2026-04-31T04:30:00" + suffix), null);
    assert.equal(soopKstToUtcIso("2026-01-01T24:00:00" + suffix), null);
  }
  assert.equal(soopKstToUtcIso("2024-02-29T01:30:00+03:00"), "2024-02-28T22:30:00.000Z");
});

check("invalid numeric HTML entities cannot break SOOP, Cuesco or rankings", () => {
  const encoded = "A&#x110000;&#9999999999;&#xD800;&#66;";
  const streams = parseSoopLiveStreams({ official_live_list: [{ broad_no: 1, broad_title: encoded }] });
  assert.equal(streams[0].title, "AB");
  const tables = parseCuescoWebtables(webtablesHtml.replace("Gerritsen BEERSMA", encoded));
  assert.equal(tables[0].players[0].name, "AB");
  assert.equal(parseUmbRankings("<h2>Edition " + encoded + "</h2>").editionLabel, "Edition AB");
});

check("Redis must agree on both known sides in either order and preserve rejected SOOP scores", () => {
  const match = parseSoopMatches([{
    match_no: 1, match_status: "PLAYING", match_table_no: 1,
    player_list: webtables[0].players.map(p => ({ name_en: p.name, photo: p.photoUrl, total_score: 3 })),
  }]);
  const original = buildFallbackLiveTablesFromSoop(match);
  assert.equal(original[0].source, "soop");
  for (const [a, b] of [["40512", "999"], ["999", "40512"], ["999", "888"]]) {
    const snap = parseCuescoRedisSnapshot({
      game: { player1: { id: a, score: 40 }, player2: { id: b, score: 30 } },
    });
    assert.ok(snap);
    assert.deepEqual(mergeCuescoTableWithRedis(webtables[0], snap), webtables[0]);
    assert.deepEqual(buildFallbackLiveTablesFromSoop(match, [], [], new Map([[1, snap]])), original);
  }
});

check("the bridge and directory agree on Latin rotations and federation aliases", () => {
  for (const [alias, iso] of [["MAR", "MA"], ["IRQ", "IQ"], ["United States", "US"], ["Republic of Korea", "KR"]]) {
    assert.equal(normalizeCountryToIso2(alias), iso);
    assert.equal(findUmbPlayerInIndex({ nameEn: "MERCKX Eddy", federation: alias }), null);
  }
  for (const nameEn of ["CHO Myung Woo", "Myung-woo CHO", "CHO Myungwoo"]) {
    assert.ok(caromLatinKeys(nameEn).includes("cho myungwoo"));
    assert.equal(findUmbPlayerInIndex({ nameEn, federation: "South Korea" })?.playerNo, 285);
  }
  assert.equal(findUmbPlayerInIndex({ nameEn: "Trần Quyết Chiến", federation: "VNM" })?.playerNo, 299);
});

// Exercise the public modules with real parsing, request validation, and RAM caches.
// Only the network and Next request context are simulated. No credentials are needed.
delete process.env.NEON_LINK;
delete process.env.PBA_OFFLINE;
const requests = [];
const persisted = new Map();
let respond = () => null;
let now = Date.now();
const realNow = Date.now;
Date.now = () => now;
const settle = () => new Promise(resolve => setImmediate(resolve));

globalThis.umbRequest = (options, callback) => {
  const req = new EventEmitter();
  req.write = () => {};
  req.destroy = error => req.emit("error", error);
  req.end = async () => {
    requests.push(options);
    const payload = await respond(options.path);
    const res = Object.assign(new EventEmitter(), {
      statusCode: payload === null ? 503 : 200,
      headers: {}, complete: true, destroy() {},
    });
    callback(res);
    res.emit("data", Buffer.from(typeof payload === "string" ? payload : JSON.stringify(payload)));
    res.emit("end");
  };
  return req;
};
globalThis.umbCache = (load, parts) => async (...args) => {
  const key = JSON.stringify([parts, args]);
  if (!persisted.has(key)) persisted.set(key, await load(...args));
  return persisted.get(key);
};

const mocks = {
  "node:http": "export class Agent { constructor(opts) { this.options = opts; } } export const request = globalThis.umbRequest;",
  "next/cache": "export const unstable_cache = globalThis.umbCache;",
  "next/server": "export function after(work) { void work(); }",
};
mocks["node:https"] = mocks["node:http"];
register("data:text/javascript," + encodeURIComponent(`
  const mocks = ${JSON.stringify(mocks)};
  export function resolve(spec, context, next) {
    if (context.parentURL?.includes("/src/lib/")) {
      if (mocks[spec]) return { url: "data:text/javascript," + encodeURIComponent(mocks[spec]), shortCircuit: true };
      if (spec.startsWith(".") && !spec.endsWith(".ts") && !spec.endsWith(".json")) spec += ".ts";
    }
    return next(spec, context);
  }
`));

const http = await import("../src/lib/umb/http.ts");
const service = await import("../src/lib/umb/service.ts");

async function checkAsync(name, run) {
  try {
    await run();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL  ${name}\n${error.stack}`);
  } finally {
    await settle();
    respond = () => null;
  }
}

await checkAsync("UMB enforces protocol, host, credentials, TLS, offline, byte and timeout limits", async () => {
  for (const url of ["https://www.umb-carom.org", "https://billiards.sooplive.com",
    "http://umb.cuesco.net", "http://score.cuesco.net", "http://umbeu.cueuny.com"]) {
    assert.equal(http.assertAllowedUmbUrl(url).origin, url);
    assert.throws(() => http.assertAllowedUmbUrl(url.replace(/^https?/, url.startsWith("https") ? "http" : "https")));
    assert.throws(() => http.assertAllowedUmbUrl(url + ".invalid"));
    assert.throws(() => http.assertAllowedUmbUrl(url + ":123"));
    assert.throws(() => http.assertAllowedUmbUrl(url.replace("//", "//user@")), /CREDENTIALS_DISALLOWED/);
  }
  process.env.PBA_OFFLINE = "1";
  try {
    assert.equal(await http.fetchUmbText(http.SOOP_ORIGIN), null);
    assert.equal(requests.length, 0);
  } finally {
    delete process.env.PBA_OFFLINE;
  }
  respond = () => "too large";
  assert.equal(await http.fetchUmbText(http.SOOP_ORIGIN, { maxBytes: 4 }), null);
  assert.equal(requests.at(-1).agent.options.rejectUnauthorized, true);
  respond = () => new Promise(() => {});
  assert.equal(await http.fetchUmbText(http.SOOP_ORIGIN, { timeoutMs: 5 }), null);
});

check("the player hero is synchronous and performs no network I/O", () => {
  const count = requests.length;
  assert.equal(service.getUmbPlayerHero(1461).pbaMemCode, "M0017122");
  assert.equal(service.getUmbPlayerHero(299).pbaMemCode, null);
  assert.equal(requests.length, count);
});

await checkAsync("shared HTTP entries respect the current caller's stale deadline", async () => {
  const url = http.SOOP_ORIGIN + "/ttl";
  assert.equal(http.buildUmbCacheKey({ url, revalidate: 15 }), http.buildUmbCacheKey({ url, revalidate: 86400 }));
  assert.equal(http.computeUmbStaleGraceMs(0), 0);
  assert.equal(http.computeUmbStaleGraceMs(15), 120000);
  let version = 0;
  respond = () => String(++version);
  const read = (revalidate, staleGraceSeconds) => http.fetchUmbText(url, { revalidate, staleGraceSeconds, persistent: false });
  assert.equal(await read(86400), "1");
  assert.equal(await read(15), "1");
  now += 3600000;
  assert.equal(await read(15), "2");
  now += 16000;
  assert.equal(await read(15), "2");
  await settle();
  assert.equal(await read(15), "3");
  now += 16000;
  assert.equal(await read(15, 0), "4");
});

await checkAsync("a delayed SWR write cannot replace a newer explicit refresh", async () => {
  const url = http.SOOP_ORIGIN + "/race";
  const read = (revalidate = 15) => http.fetchUmbText(url, { revalidate });
  respond = () => "0";
  await read();
  now += 16000;
  const slow = Promise.withResolvers();
  respond = () => slow.promise;
  assert.equal(await read(), "0");
  respond = () => "2";
  const refreshed = read(0);
  await settle();
  slow.resolve("1");
  assert.equal(await refreshed, "2");
  await settle();
  assert.equal(await read(), "2");
});

await checkAsync("Next cache hits retain the original fetch time and cannot revive expired responses", async () => {
  const load = () => http.runWithPersistentCache(["clock"], 60, async () => "value");
  const first = await load();
  now += 5000;
  assert.equal((await load()).fetchedAt, first.fetchedAt);
  const url = http.SOOP_ORIGIN + "/persistent";
  respond = () => "archive";
  assert.equal(await http.fetchUmbText(url, { revalidate: 60, staleGraceSeconds: 0 }), "archive");
  now += 3600000;
  respond = () => "current";
  assert.equal(await http.fetchUmbText(url, { revalidate: 60, staleGraceSeconds: 0 }), "current");
});

const streamsAt = version => ({ official_live_list: [{ broad_no: version }] });
const pollOptions = { includeSchedule: false };

await checkAsync("a delayed full feed cannot seed an older poll over a newer poll", async () => {
  const today = Promise.withResolvers();
  let version = 1;
  respond = path => {
    if (path === "/api/match/today") return today.promise;
    if (path === "/api/match/live") return streamsAt(version);
    return [];
  };
  await service.getUmbTournaments({ fresh: true });
  const full = service.getUmbLiveFeed();
  await settle();
  version = 2;
  const poll = await service.getUmbLiveFeed({ ...pollOptions, fresh: true });
  today.resolve([]);
  assert.equal((await full).streams[0].broadNo, 1);
  assert.equal(poll.streams[0].broadNo, 2);
  assert.equal((await service.getUmbLiveFeed(pollOptions)).streams[0].broadNo, 2);
});

await checkAsync("poll writes are ordered by request start even when an explicit refresh finishes last", async () => {
  now += 16000;
  const catalog = Promise.withResolvers();
  let version = 1;
  respond = path => path === "/api/games" ? catalog.promise : streamsAt(version);
  const slow = service.getUmbLiveFeed({ ...pollOptions, fresh: true });
  await settle();
  version = 2;
  const newer = await service.getUmbLiveFeed(pollOptions);
  catalog.resolve([]);
  assert.equal((await slow).streams[0].broadNo, 1);
  assert.equal(newer.streams[0].broadNo, 2);
  assert.equal((await service.getUmbLiveFeed(pollOptions)).streams[0].broadNo, 2);
});

await checkAsync("a catalog alone cannot replace live results or extend their grace", async () => {
  respond = path => path === "/api/games" ? [] : streamsAt(7);
  await service.getUmbLiveFeed({ ...pollOptions, fresh: true });
  respond = path => path === "/api/games" ? [] : null;
  now += 16000;
  const degraded = await service.getUmbLiveFeed(pollOptions);
  assert.equal(degraded.reachable, false);
  assert.equal(degraded.streams[0].broadNo, 7);
  now += 120000;
  assert.deepEqual((await service.getUmbLiveFeed(pollOptions)).streams, []);
});

await checkAsync("failed and malformed rankings never persist as a healthy empty edition", async () => {
  persisted.clear();
  for (const payload of [null, "<html><h2>Edition unavailable</h2>Bad gateway</html>"]) {
    respond = () => payload;
    const data = await service.getUmbRankings();
    assert.equal(data.reachable, false);
    assert.deepEqual(data.rows, []);
    assert.equal(persisted.size, 0);
  }
  respond = () => rankingHtml;
  const good = await service.getUmbRankings();
  assert.equal(good.rows.length, 20);
  assert.equal(good.reachable, true);
  assert.equal(persisted.size, 1);
  persisted.clear();
  respond = () => "<html>Bad gateway</html>";
  now += 3600001;
  assert.deepEqual((await service.getUmbRankings()).rows, good.rows);
  await settle();
  const degraded = await service.getUmbRankings();
  assert.equal(degraded.reachable, false);
  assert.deepEqual(degraded.rows, good.rows);
  await settle();
  assert.equal(persisted.size, 0);
  now += 86400000;
  const expired = await service.getUmbRankings();
  assert.equal(expired.reachable, false);
  assert.deepEqual(expired.rows, []);
});

const game = (game_no, game_status) => ({ game_no, game_status, csc_no: 215 });
const matchList = (game_no, match_no) => [{ game_no, match_no, player_list: [{ player_no: 299 }] }];
const schedule = gameNo => service.getUmbScheduleData(gameNo, { includeLiveTables: false });
const archived = gameNo => [...persisted.values()].some(feed =>
  Array.isArray(feed.value) && feed.value.some(match => match.gameNo === gameNo && match.matchNo > 0));

await checkAsync("cold player details cannot archive uncatalogued or playing events", async () => {
  persisted.clear();
  now += 3600000;
  const [active, missing] = service.getUmbPlayerHero(299).recentGameNos;
  const catalog = Promise.withResolvers();
  let version = 1;
  respond = path => {
    if (path === "/api/games") return catalog.promise;
    if (path === "/ranking") return rankingHtml;
    return matchList(Number(path.split("/")[3]), version);
  };
  const player = service.getUmbPlayerDetails(299);
  await settle();
  catalog.resolve([game(active, "PLAYING")]);
  assert.ok((await player).upcomingMatches.length);
  assert.equal(archived(active), false);
  assert.equal(archived(missing), false);
  now += 16000;
  version = 2;
  for (const id of [active, missing]) {
    const data = await service.getUmbTournamentMatches(id);
    assert.equal(data.matches[0].matchNo, 2);
  }
});

await checkAsync("only explicit FINISHED events persist, and status transitions force reloads", async () => {
  const id = 821;
  let status = "FINISHED";
  let version = 1;
  respond = path => path === "/api/games" ? [game(id, status)] : matchList(id, version);
  const reload = async () => {
    await service.getUmbTournaments({ fresh: true });
    return (await schedule(id)).matches[0].matchNo;
  };
  assert.equal(await reload(), 1);
  assert.ok(archived(id));
  status = "PLAYING";
  version = 2;
  assert.equal(await reload(), 2);
  status = "FINISHED";
  version = 3;
  assert.equal(await reload(), 3);
});

await checkAsync("missing and pending game statuses stay on short cache lifetimes", async () => {
  for (const [id, status] of [[822, undefined], [823, "READY"]]) {
    let version = 1;
    respond = path => path === "/api/games" ? [game(id, status)] : matchList(id, version);
    await service.getUmbTournaments({ fresh: true });
    assert.equal((await schedule(id)).matches[0].matchNo, 1);
    assert.equal(archived(id), false);
    now += 16000;
    version = 2;
    assert.equal((await schedule(id)).matches[0].matchNo, 2);
  }
});

await checkAsync("failed match reads degrade schedules and only retain compatible, unexpired results", async () => {
  const id = 824;
  let payload = null;
  respond = path => path === "/api/games" ? [game(id, "PLAYING")] : payload;
  await service.getUmbTournaments({ fresh: true });
  const failed = await schedule(id);
  assert.equal(failed.reachable, false);
  assert.equal(failed.selectedTournament.gameNo, id);
  payload = { error: "bad gateway" };
  assert.equal((await service.getUmbTournamentMatches(id)).reachable, false);
  payload = matchList(id, 42);
  assert.equal((await schedule(id)).reachable, true);
  now += 16000;
  payload = null;
  const degraded = await schedule(id);
  assert.equal(degraded.reachable, false);
  assert.equal(degraded.matches[0].matchNo, 42);
  assert.equal((await service.getUmbTournamentMatches(id)).reachable, false);
  now += 90000;
  assert.deepEqual((await schedule(id)).matches, []);
  payload = [];
  assert.equal((await schedule(id)).reachable, true);
});

await checkAsync("a delayed catalog cannot restore FINISHED after a fresh PLAYING result", async () => {
  now += 3600000;
  persisted.clear();
  const delayed = Promise.withResolvers();
  const id = 825;
  respond = () => delayed.promise;
  const cold = service.getUmbTournaments();
  await settle();
  respond = path => path === "/api/games" ? [game(id, "PLAYING")] : matchList(id, 1);
  const fresh = await service.getUmbTournaments({ fresh: true });
  delayed.resolve([game(id, "FINISHED")]);
  await cold;
  assert.equal(fresh.tournaments[0].status, "PLAYING");
  assert.equal((await schedule(id)).selectedTournament.status, "PLAYING");
  assert.equal(archived(id), false);
});

await checkAsync("an invalid catalog degrades the schedule without caching an empty tournament list", async () => {
  now += 3600000;
  persisted.clear();
  respond = () => ({ error: "unavailable" });
  assert.equal((await schedule(826)).reachable, false);
  assert.equal(persisted.size, 0);
  respond = path => path === "/api/games" ? [game(826, "PLAYING")] : [];
  assert.equal((await schedule(826)).selectedTournament.gameNo, 826);
  respond = () => null;
  const fallback = await service.getUmbTournaments({ fresh: true });
  assert.equal(fallback.reachable, false);
  assert.equal(fallback.tournaments[0].gameNo, 826);
  now += 1800000;
  assert.deepEqual((await service.getUmbTournaments({ fresh: true })).tournaments, []);
});

Date.now = realNow;

console.log(`\n${passed}/${passed + failures.length} UMB tests passed`);
if (failures.length > 0) {
  console.log(`failing: ${failures.join(", ")}`);
  process.exit(1);
}
