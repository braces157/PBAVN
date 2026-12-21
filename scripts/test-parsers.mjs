import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

import {
  parseScorecard,
  parseSetInnings,
  parseSets,
  parseTotals,
  parseLiveBoard,
} from "../src/lib/pba/scoreboard-parse.ts";
import {
  bracketRound,
  mergeDatedBracketRows,
  mergeEventBracketMatches,
  parseBracketRows,
  parseRoundBracketSize,
  parseScheduledBracketRows,
} from "../src/lib/pba/bracket-parse.ts";
import { normaliseStamp, parseDatedBracketRows, roundName } from "../src/lib/pba/bracket-dated-parse.ts";
import { parseLiveTourCards, parseUpcomingTourCards } from "../src/lib/pba/day-cards-parse.ts";
import { parseLiveTeamFixtures } from "../src/lib/pba/team-live-parse.ts";
import { parseSearchHtml, parseSearchRows } from "../src/lib/pba/search-parse.ts";
import {
  parseFixtureBouts,
  parseInnings,
  parseRoundFixtures,
  parseTptCodes,
} from "../src/lib/pba/team-matches-parse.ts";
import { computePeriodRanks, tourSeasonWindow } from "../src/lib/period-ranks.ts";
import {
  extractClubCodeFromLogo,
  matchRosterPlayer,
  matchTeamByNameOrLogo,
} from "../src/lib/team-links.ts";
import {
  fixtureLeaguePoints,
  groupFixturesByMatchday,
  parseFixtureStamp,
  selectPreviewMatchdays,
  selectSameDayFixtures,
} from "../src/lib/team-fixtures.ts";
import { buildBracketTree } from "../src/lib/bracket-tree.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const fixture = (name) => readFileSync(join(here, "..", "tests", "fixtures", name), "utf8");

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

const scorecardHtml = fixture("match-68308.html");
const setHtml = fixture("set-139146.html");
const totalsHtml = fixture("totals-68308.html");

const scorecard = parseScorecard(scorecardHtml, totalsHtml, "68308");

check("a blank final turn retains the player's last running score", () => {
  const innings = parseSetInnings(`<table><tbody>
    <tr><td>1</td><td>2</td><td>0</td><td>2</td><td>3</td><td>0</td><td>3</td></tr>
    <tr><td>2</td><td>1</td><td>0</td><td>3</td><td></td><td></td><td></td></tr>
  </tbody></table>`);
  assert.equal(innings.rows[1].sides[1].total, 3);
});

check("a scoring turn with a missing total advances the previous score", () => {
  const innings = parseSetInnings(`<table><tbody>
    <tr><td>1</td><td>3</td><td>0</td><td>3</td><td>1</td><td>0</td><td>1</td></tr>
    <tr><td>2</td><td>0</td><td>1</td><td></td><td>0</td><td>0</td><td>1</td></tr>
  </tbody></table>`);
  assert.equal(innings.rows[1].sides[0].total, 5);
});

check("match page yields every set", () => {
  assert.equal(scorecard.sets.length, 5);
});

check("a match page with no totals fragment still yields its sets", () => {
  assert.equal(parseScorecard(scorecardHtml, null, "68308").sets.length, 5);
  assert.deepEqual(parseScorecard(null, totalsHtml, "68308").totals.length > 0, true);
});

check("set parsing is independent of the totals fragment", () => {
  assert.deepEqual(parseSets(scorecardHtml), scorecard.sets);
});

check("set keeps its race format, date and set id", () => {
  const first = scorecard.sets[0];
  assert.equal(first.setNo, 1);
  assert.equal(first.gameType, "GP15");
  assert.equal(first.playedOn, "11-25");
  assert.equal(first.pcgmCode, "139146");
});

check("set order is published order, not document order", () => {
  assert.deepEqual(
    scorecard.sets.map((set) => set.setNo),
    [1, 2, 3, 4, 5],
  );
});

check("both players carry points, innings, average and high run", () => {
  const [first, second] = scorecard.sets[0].players;
  assert.equal(first.name, "황형범");
  assert.equal(first.points, 9);
  assert.equal(first.innings, 17);
  assert.equal(first.average, 0.529);
  assert.equal(first.highRun, 3);
  assert.equal(second.name, "김임권");
  assert.equal(second.points, 15);
  assert.equal(second.innings, 17);
  assert.equal(second.average, 0.882);
});

check("the set winner is the player who reached the race target", () => {
  const [first, second] = scorecard.sets[0].players;
  assert.equal(first.won, false);
  assert.equal(second.won, true);
  assert.equal(second.points, Number(scorecard.sets[0].gameType?.replace("GP", "")));
});

check("match totals are read as value, label, value", () => {
  const average = scorecard.totals.find((row) => row.label === "AVG");
  assert.ok(average, "no AVG row");
  assert.equal(average.left, "1.049");
  assert.equal(average.right, "1.366");
  const innings = scorecard.totals.find((row) => row.label === "이닝");
  assert.ok(innings, "no innings row");
  assert.equal(innings.left, "41");
});

check("match totals never include the player header row", () => {
  assert.ok(!scorecard.totals.some((row) => /^VS$/i.test(row.label)));
});

const innings = parseSetInnings(setHtml);

check("set record names both players and the breaker", () => {
  assert.deepEqual(innings.players, ["황형범", "김임권"]);
  assert.equal(innings.breaker, 0);
});

check("set record has one row per inning", () => {
  assert.ok(innings.rows.length >= 5, `only ${innings.rows.length} innings`);
  assert.deepEqual(
    innings.rows.map((row) => row.inning),
    Array.from({ length: innings.rows.length }, (_, index) => index + 1),
  );
});

check("first inning carries each player's 1P, 2P and score", () => {
  const [first] = innings.rows;
  assert.deepEqual(first.sides[0], { onePoint: 1, twoPoint: 0, total: 1 });
  assert.deepEqual(first.sides[1], { onePoint: 0, twoPoint: 0, total: 0 });
});

check("every inning splits into exactly two player groups", () => {
  for (const row of innings.rows) assert.equal(row.sides.length, 2);
});

check("running score never goes backwards", () => {
  for (const side of [0, 1]) {
    let previous = 0;
    for (const row of innings.rows) {
      assert.ok(
        row.sides[side].total >= previous,
        `side ${side} dropped from ${previous} to ${row.sides[side].total} at inning ${row.inning}`,
      );
      previous = row.sides[side].total;
    }
  }
});

check("innings reconcile with the set score on the match page", () => {
  const [first, second] = scorecard.sets[0].players;
  const last = innings.rows.at(-1);
  assert.equal(last.sides[0].total, first.points);
  assert.equal(last.sides[1].total, second.points);
});

check("per-inning points add up to the running score", () => {
  for (const side of [0, 1]) {
    let scored = 0;
    for (const row of innings.rows) {
      const cell = row.sides[side];
      scored += cell.onePoint + cell.twoPoint * 2;
      assert.ok(
        Math.abs(scored - cell.total) <= 1,
        `side ${side} inning ${row.inning}: ${scored} scored vs ${cell.total} published`,
      );
    }
  }
});

check("a missing response is an empty scorecard, not an exception", () => {
  assert.deepEqual(parseScorecard(null, null, "1"), { pstCode: "1", sets: [], totals: [] });
  assert.deepEqual(parseSetInnings(null), { players: [], breaker: null, rows: [] });
  assert.deepEqual(parseTotals(null), []);
  assert.deepEqual(parseLiveBoard(null), []);
});

check("a column heading is never mistaken for a player", () => {
  for (const set of scorecard.sets) {
    assert.equal(set.players.length, 2, `set ${set.setNo} has ${set.players.length} players`);
    for (const player of set.players) {
      assert.ok(player.points > 0, `set ${set.setNo} player "${player.name}" has no points`);
    }
  }
});

check("unrecognised markup yields nothing rather than a guess", () => {
  assert.deepEqual(parseScorecard("<html><body>maintenance</body></html>", "9").sets, []);
  assert.deepEqual(parseSetInnings("<table><tr><td>1</td></tr></table>").rows, []);
});

check("live board finds the scorecard link when a match is live", () => {
  const fragment = `<a href="#" onclick="javascript:setview(98885);">세트결과</a>`;
  assert.deepEqual(parseLiveBoard(fragment), [{ pstCode: "98885", watchUrl: null }]);
});

check("live board attaches a broadcast link to the match", () => {
  const fragment = `<a onclick="youTubeHelp('https://www.youtube.com/watch?v=abc123XYZ_');">LIVE</a>
    <a href="#" onclick="setview(41);">세트결과</a>`;
  const [match] = parseLiveBoard(fragment);
  assert.equal(match.pstCode, "41");
  assert.equal(match.watchUrl, "https://www.youtube.com/watch?v=abc123XYZ_");
});

check("live board binds each broadcast to its own table, including missing links", () => {
  const html = `
    <div class="set_game"><a onclick="setview(4101)">set</a>
      <a href="https://youtu.be/first">watch</a></div>
    <div class="set_game"><a href="?PSTCode=4102">set</a></div>
    <div class="set_game"><a href="https://www.youtube.com/watch?v=third">watch</a>
      <a onclick="setview(4103)">set</a></div>`;
  assert.deepEqual(parseLiveBoard(html), [
    { pstCode: "4101", watchUrl: "https://youtu.be/first" },
    { pstCode: "4102", watchUrl: null },
    { pstCode: "4103", watchUrl: "https://www.youtube.com/watch?v=third" },
  ]);
});

check("two live tables can publish adjacent broadcast and scorecard links without wrappers", () => {
  const first = '<a href="https://youtu.be/one">watch</a><a onclick="setview(91)">set</a>';
  const second = '<a href="https://youtu.be/two">watch</a><a onclick="setview(92)">set</a>';
  assert.deepEqual(parseLiveBoard(first + second), [
    { pstCode: "91", watchUrl: "https://youtu.be/one" },
    { pstCode: "92", watchUrl: "https://youtu.be/two" },
  ]);
});

check("live board finds a match whichever way the code is carried", () => {
  for (const fragment of [
    `<a href="/mob/contest_new/admin_en/live_info_setview.asp?PSTCode=4101">sheet</a>`,
    `<a href="#" onclick="setview(4101);">세트결과</a>`,
    `<li data-pstcode="4101">table 3</li>`,
  ]) {
    assert.deepEqual(
      parseLiveBoard(fragment).map((match) => match.pstCode),
      ["4101"],
      fragment,
    );
  }
});

check("the idle live board yields no matches", () => {
  assert.deepEqual(parseLiveBoard('<style>\n\t.pt5 { padding: 5px 1px !important; }\n</style>'), []);
});

const final = parseBracketRows(fixture("bracket-final.html"), 2);
const lastSixteen = parseBracketRows(fixture("bracket-r16.html"), 16);
const englishFinal = parseBracketRows(fixture("bracket-english.html"), 2);

check("the English variant of the same page parses to the same shape", () => {
  assert.equal(englishFinal.length, 1);
  const names = englishFinal[0].sides.map((side) => side.name);
  // Production asks for LangCode=en, so names must survive in Latin script.
  assert.ok(names.every((name) => /^[\x20-\x7E]+$/.test(name)), names.join(", "));
  assert.equal(englishFinal[0].sides.filter((side) => side.won).length, 1);
  assert.ok(englishFinal[0].pstCode.length > 0);
});

check("a bracket row carries the match code that opens its card", () => {
  assert.equal(final.length, 1);
  assert.equal(final[0].pstCode, "68377");
  assert.equal(final[0].matchNo, "127");
  assert.equal(final[0].table, "T1");
  assert.equal(final[0].scheduledAt, "23-11-30 23:47");
  assert.equal(final[0].round, "Final");
});

check("both players come through with their member codes in row order", () => {
  const [loser, winner] = final[0].sides;
  assert.equal(loser.name, "레펀스");
  assert.equal(loser.memCode, "M0017156");
  assert.equal(loser.sets, 1);
  assert.equal(loser.average, 1.581);
  assert.equal(loser.highRun, 7);
  assert.equal(loser.won, false);
  assert.equal(winner.name, "조재호");
  assert.equal(winner.memCode, "M0017784");
  assert.equal(winner.sets, 4);
  assert.equal(winner.won, true);
});

check("a deeper bracket yields one row per drawn match", () => {
  assert.equal(lastSixteen.length, 8);
  assert.ok(lastSixteen.every((match) => match.sides.length === 2));
  assert.ok(lastSixteen.every((match) => match.round === "Round of 16"));
  assert.equal(new Set(lastSixteen.map((match) => match.pstCode)).size, lastSixteen.length);
});

check("every match in a bracket records exactly one winner", () => {
  for (const match of lastSixteen) {
    assert.equal(
      match.sides.filter((side) => side.won).length,
      1,
      `match ${match.matchNo} has ${match.sides.filter((side) => side.won).length} winners`,
    );
  }
});

check("a bracket heading is never mistaken for a player", () => {
  for (const match of [...final, ...lastSixteen]) {
    for (const side of match.sides) {
      assert.ok(side.name.length > 0);
      assert.notEqual(side.name, "Player");
      assert.notEqual(side.memCode, "");
    }
  }
});

check("a round is named from the bracket depth, not the Korean label", () => {
  assert.equal(bracketRound(2), "Final");
  assert.equal(bracketRound(4), "Semi-final");
  assert.equal(bracketRound(8), "Quarter-final");
  assert.equal(bracketRound(128), "Round of 128");
  assert.equal(bracketRound(3), "Bracket of 3");
});

check("a bracket that did not answer yields no matches", () => {
  assert.deepEqual(parseBracketRows(null, 8), []);
  assert.deepEqual(parseBracketRows("<html><body>maintenance</body></html>", 8), []);
});

const searchRows = parseSearchRows(fixture("search-tour271-cho.html"));

check("a name search yields every drawn match of the tour", () => {
  assert.equal(searchRows.length, 16);
});

check("search rows resolve their round from the tit_round headings", () => {
  assert.deepEqual(
    [...new Set(searchRows.map((row) => row.round))],
    ["Final", "Semifinal", "Round 8", "Round 16", "Round 32", "Round 64", "Round 128"],
  );
  assert.equal(searchRows[0].round, "Final");
  assert.equal(searchRows[3].round, "Round 16");
  assert.equal(searchRows[15].round, "Round 128");
});

check("search rows carry both member codes in row order", () => {
  assert.equal(searchRows[0].sides[0].memCode, "M0017111");
  assert.equal(searchRows[0].sides[1].memCode, "M0017113");
  for (const row of searchRows) {
    assert.equal(row.sides.length, 2, `match ${row.matchNo} has ${row.sides.length} sides`);
    for (const side of row.sides) {
      assert.match(side.memCode ?? "", /^M\d+$/, `${row.matchNo}: ${side.name} has no MemCode`);
    }
  }
});

check("every searched match records exactly one winner", () => {
  for (const row of searchRows) {
    assert.equal(
      row.sides.filter((side) => side.won).length,
      1,
      `match ${row.matchNo} has ${row.sides.filter((side) => side.won).length} winners`,
    );
  }
});

check("search rows keep the English names the terminal published", () => {
  for (const row of searchRows) {
    for (const side of row.sides) {
      assert.match(side.name, /^[\x20-\x7E]+$/, row.pstCode);
      assert.ok(side.name.length > 0);
    }
  }
});

check("a search row keeps its card code, match number and kickoff", () => {
  const first = searchRows[0];
  assert.equal(first.pstCode, "98885");
  assert.equal(first.matchNo, "127");
  assert.equal(first.scheduledAt, "00:08");
  const [winner, loser] = first.sides;
  assert.equal(winner.name, "KH Cho");
  assert.equal(winner.sets, 4);
  assert.equal(winner.average, 1.276);
  assert.equal(winner.highRun, 7);
  assert.equal(winner.won, true);
  assert.equal(loser.name, "Martinez");
  assert.equal(loser.sets, 3);
  assert.equal(loser.average, 1.316);
  assert.equal(loser.highRun, 11);
  assert.equal(loser.won, false);
});

check("an empty search body is zero rows, not a crash", () => {
  assert.deepEqual(parseSearchRows(fixture("search-empty.html")), []);
  assert.deepEqual(parseSearchRows(""), []);
  assert.deepEqual(parseSearchRows(null), []);
  assert.deepEqual(parseSearchRows("<html><body>maintenance</body></html>"), []);
});

check("a row without its own heading inherits the round above it", () => {
  const fragment = `
    <div class="set_box">
      <div class="tit_round"><strong class="t18 number0">Quarter-final</strong></div>
      <div class="content_block_set">
        <span class="no_order">No 9</span>
        <a href="#" onclick="javascript:setview(101);">set</a>
        <a href="#" onclick="javascript:matchlayer('M01','M02');">h2h</a>
        <ul class="win_lost_block01_set">
          <li><span class="t_name">Player</span><span class="t_set">Set</span></li>
          <li><span class="t_name">A</span><span class="t_set">4</span><span class="icon_win">W</span></li>
          <li><span class="t_name">B</span><span class="t_set">2</span></li>
        </ul>
      </div>
    </div>
    <div class="set_box">
      <div class="content_block_set">
        <span class="no_order">No 8</span>
        <a href="#" onclick="javascript:setview(102);">set</a>
        <a href="#" onclick="javascript:matchlayer('M03','M04');">h2h</a>
        <ul class="win_lost_block01_set">
          <li><span class="t_name">C</span><span class="t_set">4</span><span class="icon_win">W</span></li>
          <li><span class="t_name">D</span><span class="t_set">1</span></li>
        </ul>
      </div>
    </div>`;
  const rows = parseSearchRows(fragment);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].round, "Quarter-final");
  assert.equal(rows[1].round, "Quarter-final");
  assert.equal(rows[1].pstCode, "102");
});

const playedRound = parseRoundFixtures(fixture("team-fixtures-93.html"));
const scheduledRound = parseRoundFixtures(fixture("team-fixtures-94-scheduled.html"));

check("a played round listing yields every fixture", () => {
  assert.equal(playedRound.length, 45);
  assert.ok(playedRound.every((fixture) => fixture.played));
});

check("a played fixture reads both clubs, their codes and their score columns", () => {
  const first = playedRound[0];
  assert.equal(first.gameNo, "1");
  assert.equal(first.playedAt, "2026-09-14 16:01");
  assert.equal(first.home.clubCode, "T00003");
  assert.equal(first.away.clubCode, "T00002");
  assert.equal(first.home.name, "CROWN HAITAI");
  assert.equal(first.home.sets, 4);
  assert.equal(first.home.average, 2.588);
  assert.equal(first.home.highRun, 11);
  assert.equal(first.home.draws, 0);
  assert.equal(first.home.losses, 0);
  assert.equal(first.home.won, true);
  assert.equal(first.away.sets, 0);
  assert.equal(first.away.average, 0.8);
  assert.equal(first.away.losses, 4);
  assert.equal(first.away.won, false);
});

check("a played round keeps every club code pair", () => {
  for (const fixture of playedRound) {
    assert.match(fixture.home.clubCode ?? "", /^T\d+$/, fixture.gameNo ?? "");
    assert.match(fixture.away.clubCode ?? "", /^T\d+$/, fixture.gameNo ?? "");
  }
});

check("the team column heading row is never a side", () => {
  for (const fixture of [...playedRound, ...scheduledRound]) {
    assert.notEqual(fixture.home.name, "Team");
    assert.notEqual(fixture.away.name, "Team");
    assert.ok(fixture.home.name.length > 0, JSON.stringify(fixture));
    assert.ok(fixture.away.name.length > 0, JSON.stringify(fixture));
  }
});

check("a scheduled block parses with a date, a game number and no score", () => {
  assert.equal(scheduledRound.length, 34);
  assert.ok(scheduledRound.every((fixture) => !fixture.played));
  const first = scheduledRound[0];
  assert.equal(first.gameNo, "6");
  assert.equal(first.playedAt, "2026-11-02 15:00");
  assert.equal(first.home.sets, null);
  assert.equal(first.home.average, null);
  assert.equal(first.home.won, false);
  assert.equal(first.away.sets, null);
});

check("a scheduled block accepts Korean club names and the no_order round label", () => {
  // `no_order` reads "4 Round" where a match number would sit on a played
  // block; the game number still comes from viewResult. Club names arrive in
  // Korean on scheduled blocks — display resolves them through club codes.
  assert.ok(scheduledRound.every((fixture) => /^\d+$/.test(fixture.gameNo ?? "")));
  assert.equal(scheduledRound[0].home.name, "에스와이");
  assert.equal(scheduledRound[0].away.name, "웰컴저축은행");
  assert.equal(scheduledRound[0].home.clubCode, "T00021");
  assert.equal(scheduledRound[0].away.clubCode, "T00002");
});

check("an unrecognised round listing yields no fixtures", () => {
  assert.deepEqual(parseRoundFixtures(null), []);
  assert.deepEqual(parseRoundFixtures("<html><body>maintenance</body></html>"), []);
});

const bouts38 = parseFixtureBouts(fixture("team-bouts-38.html"));

check("the bout fragment reads the score board", () => {
  assert.equal(bouts38.homeName, "하림 용가리즈");
  assert.equal(bouts38.awayName, "하나카드 하나페이");
  assert.match(bouts38.homeLogo ?? "", /T00029_LOGO/);
  assert.match(bouts38.awayLogo ?? "", /T00020_LOGO/);
  assert.equal(bouts38.homeSets, 2);
  assert.equal(bouts38.awaySets, 4);
  assert.equal(bouts38.homeAverage, 1.423);
  assert.equal(bouts38.awayAverage, 2.259);
  assert.equal(bouts38.homeHighRun, 12);
  assert.equal(bouts38.awayHighRun, 12);
  assert.equal(bouts38.winner, "away");
});

check("a played fixture carries one bout per set with its record sheet", () => {
  assert.equal(bouts38.bouts.length, 6);
  assert.deepEqual(
    bouts38.bouts.map((bout) => bout.setNo),
    [1, 2, 3, 4, 5, 6],
  );
  assert.deepEqual(
    bouts38.bouts.map((bout) => bout.tgCode),
    ["12657", "12658", "12659", "12660", "12661", "12662"],
  );
  const first = bouts38.bouts[0];
  assert.equal(first.format, "GP11");
  assert.equal(first.playedAt, "2026-09-18 21:06");
  assert.deepEqual(first.sides[0].names, ["P.응우옌", "쩐득민"]);
  assert.deepEqual(first.sides[1].names, ["초클루", "Q.응우옌"]);
  assert.equal(first.sides[0].points, 9);
  assert.equal(first.sides[0].innings, 7);
  assert.equal(first.sides[0].average, 1.286);
  assert.equal(first.sides[1].points, 11);
  assert.equal(first.sides[1].innings, 8);
  assert.equal(first.sides[1].won, true);
  assert.equal(first.sides[0].won, false);
});

check("every bout of a played fixture records exactly one winner", () => {
  for (const bout of bouts38.bouts) {
    assert.equal(
      bout.sides.filter((side) => side.won).length,
      1,
      `set ${bout.setNo}`,
    );
  }
});

check("a live fragment shows the running set with no record sheet", () => {
  const live = parseFixtureBouts(fixture("team-bouts-live.html"));
  assert.ok(live, "live fragment did not parse");
  assert.equal(live.bouts.length, 1);
  const running = live.bouts[0];
  assert.equal(running.setNo, 1);
  assert.equal(running.tgCode, null);
  assert.equal(running.format, "GP11");
  assert.equal(running.sides[0].points, 5);
  assert.equal(running.sides[0].innings, 3);
  assert.equal(live.winner, null);
});

check("an unrecognised bout fragment yields nothing rather than a guess", () => {
  assert.equal(parseFixtureBouts(null), null);
  assert.equal(parseFixtureBouts("<html><body>maintenance</body></html>"), null);
});

const tpt = parseTptCodes(fixture("team-bout-detail-12657.html"));

check("the detail page yields the two TPT codes and the last inning", () => {
  assert.equal(tpt.tptCode1, "25317");
  assert.equal(tpt.tptCode2, "25318");
  assert.equal(tpt.lastInning, 8);
});

check("a detail page without TPT variables yields nothing", () => {
  assert.equal(parseTptCodes(null), null);
  assert.equal(parseTptCodes("<html><body>no sheet here</body></html>"), null);
});

check("team innings ignore non-object envelopes", () => {
  for (const json of ["null", "42", "true", "[]", '"text"']) {
    assert.deepEqual(parseInnings(json), { maxInnings: 0, rows: [] });
  }
});

check("team innings accept numeric scores, including zero, and skip invalid sides", () => {
  const parsed = parseInnings(JSON.stringify({
    MaxInn: 2,
    InnInfo1: [{ InnScore: 0, TotalScore: 0 }, { InnScore: 3, OnePoint: 1, TwoPoint: 1, TotalScore: 3 }],
    InnInfo2: [null, { InnScore: {}, TotalScore: 1 }],
  }));
  assert.deepEqual(parsed, { maxInnings: 2, rows: [
    { inning: 1, sides: [{ score: 0, onePoint: 0, twoPoint: 0, total: 0 }, null] },
    { inning: 2, sides: [{ score: 3, onePoint: 1, twoPoint: 1, total: 3 }, null] },
  ] });
});

const boutInnings = parseInnings(fixture("team-innings-12657.json"));

check("the innings JSON rows to the longer side", () => {
  assert.equal(boutInnings.maxInnings, 8);
  assert.equal(boutInnings.rows.length, 8);
  assert.equal(boutInnings.rows[7].sides[0], null);
  assert.equal(boutInnings.rows[7].sides[1].total, 11);
});

check("the per-inning score and the running total stay distinct", () => {
  const third = boutInnings.rows[2].sides[0];
  assert.equal(third.score, 3);
  assert.equal(third.total, 5);
  assert.equal(third.onePoint, 3);
  assert.equal(third.twoPoint, 0);
});

check("the running total never decreases on either side", () => {
  for (const side of [0, 1]) {
    let previous = 0;
    for (const row of boutInnings.rows) {
      const cell = row.sides[side];
      if (!cell) continue;
      assert.ok(
        cell.total >= previous,
        `side ${side} dropped from ${previous} to ${cell.total} at inning ${row.inning}`,
      );
      previous = cell.total;
    }
  }
});

check("an unparseable innings answer yields an empty chain", () => {
  assert.deepEqual(parseInnings(null), { maxInnings: 0, rows: [] });
  assert.deepEqual(parseInnings("<html>oops</html>"), { maxInnings: 0, rows: [] });
  assert.deepEqual(parseInnings("{}"), { maxInnings: 0, rows: [] });
});

// An empty season has an envelope with an empty list. An outage has no envelope
// and must never trigger a fallback to the previous season.
check("the season fallback is gated on the feed answering, not just on emptiness", () => {
  const page = readFileSync(
    join(root, "src/lib/pba/profile.ts"),
    "utf8",
  );
  assert.match(
    page,
    /if \(first\.answered && !requestedSeason && !hasStatData/,
    "the older-season fallback must require first.answered",
  );
  assert.match(
    page,
    /seasonUnavailable/,
    "an unanswered current season must render the partial-data notice",
  );
  // A failed probe cannot supply a fallback season.
  assert.match(
    page,
    /probe\.answered && hasStatData/,
    "a probe that did not answer can never be chosen as the fallback season",
  );
});

// The "what happened on this day" read depends on two facts about the Korean
// bracket response that the English one silently drops: the full kickoff, and
// the win mark. Both are asserted here against saved markup, because a
// regression in either turns a day's results into an empty list.

const datedHtml = fixture("bracket-dated-ko.html");
const undatedHtml = fixture("bracket-en-undated.html");

check("a dated bracket row carries the full kickoff", () => {
  const rows = parseDatedBracketRows(datedHtml, 4);
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.match(row.at, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    assert.equal(row.day, row.at.slice(0, 10));
  }
});

check("the two-digit year is expanded, not invented", () => {
  assert.equal(normaliseStamp("26-10-27 00:08"), "2026-10-27 00:08");
  assert.equal(normaliseStamp("2026-10-27 09:05"), "2026-10-27 09:05");
  assert.equal(normaliseStamp("00:08"), null, "a bare clock is not a date");
});

check("a dated row keeps both sides and exactly one winner", () => {
  for (const row of parseDatedBracketRows(datedHtml, 4)) {
    assert.equal(row.sides.length, 2);
    assert.equal(row.sides.filter((side) => side.won).length, 1);
    for (const side of row.sides) {
      assert.ok(side.nameKo.length > 0, "a side always names its player");
      assert.ok(side.memCode, "the member code is what the name join uses");
    }
  }
});

check("a dated row names its round from the bracket depth", () => {
  const rows = parseDatedBracketRows(datedHtml, 4);
  assert.equal(rows[0].round, "Semi-final");
  assert.equal(roundName(2), "Final");
  assert.equal(roundName(128), "Round of 128");
});

check("the English response publishes a clock but no date, so it cannot place a match on a day", () => {
  const rows = parseDatedBracketRows(undatedHtml, 4);
  assert.equal(rows.length, 2, "the rows are still read");
  for (const row of rows) {
    assert.equal(row.at, null, "a bare clock must not be turned into a date");
    assert.equal(row.day, null);
    assert.equal(row.sides.length, 2);
  }
  assert.equal(parseBracketRows(undatedHtml, 4).length, 2);
});

check("the Korean and English responses agree on the match codes", () => {
  const ko = parseDatedBracketRows(datedHtml, 4).map((row) => row.pstCode).sort();
  const en = parseBracketRows(undatedHtml, 4).map((row) => row.pstCode).sort();
  assert.deepEqual(ko, en);
});
// The tour live board answers an empty fragment for a team-league round, so the
// only surface that publishes a running franchise fixture is
// team.pbatour.org/mob/ko/live.asp. A site that reads only the tour board says
// "no match in play" during a live round; these checks pin the parse that keeps
// that from silently regressing to an empty list.

const teamLiveHtml = fixture("team-live-in-progress.html");

check("the team live page yields the fixture on the table", () => {
  const live = parseLiveTeamFixtures(teamLiveHtml);
  assert.equal(live.length, 1);
  assert.equal(live[0].sides.length, 2);
});

check("a live team fixture carries both clubs, their codes and the fixture score", () => {
  const [fixtureRow] = parseLiveTeamFixtures(teamLiveHtml);
  const [home, away] = fixtureRow.sides;
  assert.ok(home.nameKo.length > 0 && away.nameKo.length > 0);
  assert.ok(home.clubCode && away.clubCode, "club codes are the join candidate for English names");
  assert.equal(typeof home.sets, "number");
  assert.equal(typeof away.sets, "number");
});

check("a live team fixture names the player on the table for each club", () => {
  const [fixtureRow] = parseLiveTeamFixtures(teamLiveHtml);
  assert.ok(fixtureRow.sides.every((side) => typeof side.player === "string" && side.player.length > 0));
  assert.ok(fixtureRow.sides.some((side) => side.average !== null));
});

check("a live team fixture reads the set being played and its innings", () => {
  const [fixtureRow] = parseLiveTeamFixtures(teamLiveHtml);
  assert.ok(fixtureRow.setNo !== null, "the set number drives the header");
  assert.ok(fixtureRow.setLabel && /Set$/i.test(fixtureRow.setLabel));
  assert.ok(fixtureRow.innings !== null);
});

check("a live team fixture keeps the broadcast link", () => {
  const [fixtureRow] = parseLiveTeamFixtures(teamLiveHtml);
  assert.match(fixtureRow.watchUrl ?? "", /^https?:\/\//);
});

check("an idle team page yields no fixture rather than a half row", () => {
  assert.equal(parseLiveTeamFixtures(teamLiveHtml.replace(/class="in-progress"/g, 'class="idle"')).length, 0);
  assert.equal(parseLiveTeamFixtures(null).length, 0);
  assert.equal(parseLiveTeamFixtures("").length, 0);
});
check("a live team fixture lists every bout, played and announced", () => {
  const [fixtureRow] = parseLiveTeamFixtures(teamLiveHtml);
  assert.ok(fixtureRow.bouts.length >= 4, "the fixture is six bouts; the page lists them all");
  const played = fixtureRow.bouts.filter((bout) => bout.status === "final");
  assert.ok(played.length >= 1, "at least one bout has a result");
  // A scheduled bout is still a line-up: two named sides, no score.
  for (const bout of fixtureRow.bouts.filter((entry) => entry.status !== "final")) {
    assert.equal(bout.sides.length, 2);
    assert.ok(bout.sides.every((side) => side.name.length > 0));
    assert.ok(bout.sides.every((side) => side.points === null));
  }
});

check("a played bout carries its format, kickoff and points over innings", () => {
  const [fixtureRow] = parseLiveTeamFixtures(teamLiveHtml);
  for (const bout of fixtureRow.bouts.filter((entry) => entry.status === "final")) {
    assert.match(bout.format ?? "", /^GP\d+$/);
    assert.match(bout.playedAt ?? "", /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    for (const side of bout.sides) {
      assert.equal(typeof side.points, "number");
      assert.equal(typeof side.innings, "number");
    }
    assert.equal(bout.sides.filter((side) => side.won).length, 1, "exactly one side wins a bout");
  }
});

check("bouts are ordered newest first so the live one is at the top of the list", () => {
  const [fixtureRow] = parseLiveTeamFixtures(teamLiveHtml);
  const numbers = fixtureRow.bouts.map((bout) => bout.setNo ?? 0);
  assert.deepEqual(numbers, [...numbers].sort((a, b) => b - a));
});

check("tourSeasonWindow derives the exact cross-year span from tour dates and returns null when empty", () => {
  const tours = [
    { 시즌코드: 2025, 투어시작일자: "2025-06-15", 투어종료일자: "2025-06-23" },
    { 시즌코드: 2025, 투어시작일자: "2026-03-06", 투어종료일자: "2026-03-23" },
    { 시즌코드: 2024, 투어시작일자: "2024-06-16", 투어종료일자: "2025-03-17" },
  ];
  assert.deepEqual(tourSeasonWindow(tours, "2025"), {
    startDate: "2025-06-15",
    endDate: "2026-03-23",
  });
  assert.equal(tourSeasonWindow(tours, "2023"), null);
});

check("computePeriodRanks assigns competition ranks for winRate, points, and shootoutRate", () => {
  const make = (memCode, wins, losses, points, tbWins, tbLosses) => ({
    memCode,
    matches: wins + losses,
    winRate: wins + losses > 0 ? wins / (wins + losses) : null,
    points,
    tiebreak: { wins: tbWins, losses: tbLosses },
  });
  const ranks = computePeriodRanks([
    make("A", 8, 2, 1000, 2, 0), // 80%, 1000 pts, 100% TB
    make("B", 4, 1, 1500, 1, 1), // 80% (tied 1st), 1500 pts (1st), 50% TB (2nd)
    make("C", 3, 7, 1000, 0, 0), // 30% (3rd), 1000 pts (tied 2nd), no TB (0)
  ]);
  assert.deepEqual(ranks.get("A"), { winRate: 1, points: 2, shootoutRate: 1 });
  assert.deepEqual(ranks.get("B"), { winRate: 1, points: 1, shootoutRate: 2 });
  assert.deepEqual(ranks.get("C"), { winRate: 3, points: 2, shootoutRate: 0 });
});

check("team-links matches club codes from logo URLs and short player names to rosters", () => {
  assert.equal(
    extractClubCodeFromLogo("https://teamfile.billiboard.co.kr/team/T00030_LOGO_300.png"),
    "T00030",
  );
  const teams = [
    { code: "T00030", name: "Breakers", shortName: "Breakers" },
    { code: "T00029", name: "Harim Yonggaris", shortName: "Harim" },
  ];
  assert.equal(
    matchTeamByNameOrLogo(teams, "Breakers", "https://teamfile.billiboard.co.kr/team/T00030_LOGO_300.png")?.code,
    "T00030",
  );
  assert.equal(matchTeamByNameOrLogo(teams, "Harim YONGGARIS", null)?.code, "T00029");

  const roster = [
    { code: "M0017102", name: "Sang-yong LEE", nameEn: "Sang-yong LEE" },
    { code: "M0017143", name: "Seung-jin LEE", nameEn: "Seung-jin LEE" },
    { code: "M0022044", name: "Antonio MONTES", nameEn: "Antonio MONTES" },
    { code: "M0017782", name: "Phuong-linh NGUYEN", nameEn: "Phuong-linh NGUYEN" },
  ];
  assert.equal(matchRosterPlayer("SY Lee", roster)?.code, "M0017102");
  assert.equal(matchRosterPlayer("SJ Lee", roster)?.code, "M0017143");
  assert.equal(matchRosterPlayer("Montes", roster)?.code, "M0022044");
  assert.equal(matchRosterPlayer("P. Nguyen", roster)?.code, "M0017782");

  const ambiguousRoster = [
    { code: "M0000001", name: "Jae-ho KIM", nameEn: "Jae-ho KIM" },
    { code: "M0000002", name: "Jun KIM", nameEn: "Jun KIM" },
  ];
  assert.equal(matchRosterPlayer("J. Kim", ambiguousRoster), null);
});

check("player-codes.json normalizes display artifacts and omits ambiguous aliases", () => {
  const codes = JSON.parse(readFileSync(join(root, "src", "lib", "pba", "data", "player-codes.json"), "utf8"));
  assert.equal(codes["sung-ki jung"], "M0025037");
  assert.equal(codes["sung-ki?jung"], undefined);
  assert.equal(codes["ga-eun park"], undefined);
  assert.equal(codes["박가은"], "M0022002");
  assert.equal(codes["박가은(b)"], "M0022407");
});

check("LPBA points-format (Point/Inn) bracket rows parse in both dated and English parsers", () => {
  const lpbaKo = `
    <div class="set_box">
      <div class="tit_round"><strong class="t18 number0">64강</strong> <span class="t14">대진 결과 (점수제 경기)</span></div>
      <div class="content_block_set bg_col01 br5px">
        <div class="proud_box_set">
          <span class="no_order t15">No 90</span>
          <span class="t14">T6</span><span class="icon_divi">|</span>
          <span class="t14">26-11-22 20:10</span>
          <a href="#" onclick="javascript:matchlayer('M0020070','M0017283');">상대전적</a>
          <a href="#" onclick="javascript:setview(99488);">상세결과</a>
        </div>
        <ul class="win_lost_block01_set">
          <li><span class="t_order">Result</span><span class="t_name">Player</span><span class="t_avg">Avg</span><span class="t_high">HR</span><span class="">Point/Inn</span></li>
          <li class="player_end"><span class="t_order"><span class="icon_win">W</span></span><span class="t_name">전어람</span><span class="t_avg">1.000</span><span class="t_high">5</span><span class="" style="width:80px;">23/23</span></li>
          <li><span class="t_order"><span class="icon_lost">&nbsp;</span></span><span class="t_name">이화연</span><span class="t_avg">0.913</span><span class="t_high">3</span><span class="" style="width:80px;">21/23</span></li>
        </ul>
      </div>
    </div>`;
  const dated = parseDatedBracketRows(lpbaKo, 64);
  assert.equal(dated.length, 1);
  assert.equal(dated[0].pstCode, "99488");
  assert.equal(dated[0].day, "2026-11-22");
  assert.equal(dated[0].sides.length, 2);
  assert.equal(dated[0].sides[0].sets, 23);
  assert.equal(dated[0].sides[0].won, true);
  assert.equal(dated[0].sides[1].sets, 21);
  assert.equal(dated[0].sides[1].won, false);

  const bracket = parseBracketRows(lpbaKo, 64);
  assert.equal(bracket.length, 1);
  assert.equal(bracket[0].sides[0].sets, 23);
  assert.equal(bracket[0].sides[1].sets, 21);
});

check("parseUpcomingTourCards extracts scheduled tour fixtures from next_game_new2.asp", () => {
  const html = `
    <div class="set_game">
      <div class="vers_box_set"><a href="#" onclick="javascript:comGameResultSet('en', '274', 'LPBA1', 'M0017225', 'M0020077');return false;">Player Comparison</a></div>
      <div class="tbl_info">No <strong>1</strong> <span class="pt5">|</span> <strong>Round 32</strong>
        <span class="btn_box" style="width:160px;">11-23 <span class="pt5">|</span> 15:30</span>
      </div>
      <ul class="score_01 lpba_bg3">
        <li><a href="#" onclick="javascript:comPlayerInfoTour('en', 'LPBA1', 'M0017225', 'GY Kim','');return false;"><div class="name_lft"><span class="spbox w_80">GY Kim</span><span class="set_point">0</span></div></a></li>
        <li><a href="#" onclick="javascript:comPlayerInfoTour('en', 'LPBA1', 'M0020077', 'MJ Hwang','');return false;"><div class="name_lft"><span class="spbox w_80">MJ Hwang</span><span class="set_point">0</span></div></a></li>
      </ul>
    </div>`;
  const cards = parseUpcomingTourCards(html);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].tourCode, "274");
  assert.equal(cards[0].league, "LPBA1");
  assert.equal(cards[0].matchNo, "1");
  assert.equal(cards[0].round, "Round of 32");
  assert.equal(cards[0].monthDay, "11-23");
  assert.equal(cards[0].clock, "15:30");
  assert.deepEqual(cards[0].sides, [
    { name: "GY Kim", memCode: "M0017225" },
    { name: "MJ Hwang", memCode: "M0020077" },
  ]);
});

check("parseLiveTourCards extracts live tables, sets, averages and high runs from live_info.asp", () => {
  const html = `
    <div class="set_game">
      <div class="vers_box_set"><a href="#" onclick="javascript:comGameResultSet('en', '273', 'PBA1', 'M0017748', 'M0022430');return false;">Player Comparison</a></div>
      <div class="tbl_info">No <strong>41</strong> <span class="pt5">|</span> <strong>Round 128</strong> T1 <span class="pt5">|</span> inn 7
        <span class="btn_box child_height"><a href="#" onclick="javascript: setview(99495);return false;">set</a></span>
      </div>
      <ul class="score_01">
        <li>
          <a href="#" onclick="javascript:comPlayerInfoTour('en', 'PBA1', 'M0017748', 'HB MOON','');return false;"><div class="name_lft"><span class="spbox w_80">HB MOON</span> <span class="set_point ">0</span></div></a>
          <div class="player_lft"><span class="point_box01"><span class="number0 t22 w_col">2</span><br><span class="avg_col">AVG 0.333</span><br><span class="avg_col">HR 2</span></span></div>
        </li>
        <li>
          <a href="#" onclick="javascript:comPlayerInfoTour('en', 'PBA1', 'M0022430', 'SW CHOI','');return false;"><div class="name_lft"><span class="spbox w_80">SW CHOI</span> <span class="set_point ">1</span></div></a>
          <div class="player_rgt"><span class="point_box02"><span class="number0 t22 y_col">3</span><br><span class="avg_col">AVG 0.429</span><br><span class="avg_col">HR 2</span></span></div>
        </li>
      </ul>
    </div>`;
  const cards = parseLiveTourCards(html);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].pstCode, "99495");
  assert.equal(cards[0].tourCode, "273");
  assert.equal(cards[0].matchNo, "41");
  assert.equal(cards[0].round, "Round of 128");
  assert.equal(cards[0].table, "T1");
  assert.equal(cards[0].sides[0].name, "HB MOON");
  assert.equal(cards[0].sides[0].sets, 0);
  assert.equal(cards[0].sides[0].average, 0.333);
  assert.equal(cards[0].sides[0].highRun, 2);
  assert.equal(cards[0].sides[1].name, "SW CHOI");
  assert.equal(cards[0].sides[1].sets, 1);
  assert.equal(cards[0].sides[1].points, 3);
});

check("mergeDatedBracketRows enriches English bracket rows with match dates and tables", () => {
  const enRows = parseBracketRows(fixture("bracket-en-undated.html"), 4);
  const koRows = parseDatedBracketRows(fixture("bracket-dated-ko.html"), 4);
  assert.equal(enRows[0].scheduledAt, "17:54");
  assert.equal(enRows[0].table, null);

  const merged = mergeDatedBracketRows(enRows, koRows);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].pstCode, "98883");
  assert.equal(merged[0].scheduledAt, "2026-10-26 17:54");
  assert.equal(merged[0].table, "T1");
  assert.deepEqual(
    merged[0].sides.map((s) => s.name),
    ["Montes", "KH Cho"],
  );
  assert.equal(merged[1].scheduledAt, "2026-10-26 14:26");
  assert.equal(merged[1].table, "T1");
});

check("parseFixtureStamp shifts post-midnight finishes back to the competition matchday", () => {
  const normal = parseFixtureStamp("2026-07-05 21:20");
  assert.equal(normal?.matchday, "2026-07-05");
  assert.equal(normal?.afterMidnight, false);

  const late = parseFixtureStamp("2026-07-06 00:11");
  assert.equal(late?.matchday, "2026-07-05");
  assert.equal(late?.afterMidnight, true);
  assert.equal(late?.clock, "00:11");

  const shortYear = parseFixtureStamp("26-08-12 13:41");
  assert.equal(shortYear?.isoDay, "2026-08-12");
  assert.equal(shortYear?.matchday, "2026-08-12");
});

check("groupFixturesByMatchday orders scrambled pairing-matrix fixtures chronologically by matchday", () => {
  const mk = (gameNo, playedAt, homeSets, awaySets, played = true) => ({
    gameNo,
    playedAt,
    played,
    home: { clubCode: "T00001", name: "Home", sets: homeSets, average: 1.5, highRun: 7, draws: 0, losses: 0, won: homeSets > awaySets },
    away: { clubCode: "T00002", name: "Away", sets: awaySets, average: 1.3, highRun: 5, draws: 0, losses: 0, won: awaySets > homeSets },
  });
  const scrambled = [
    mk("1", "2026-07-06 16:53", 4, 2),
    mk("2", "2026-07-05 21:20", 4, 3),
    mk("3", "2026-07-06 00:11", 2, 4), // post-midnight finish of Day 1
    mk("4", "2026-07-05 15:56", 4, 1),
    mk("5", "2026-07-06 14:39", 4, 0),
  ];
  const groups = groupFixturesByMatchday(scrambled, { order: "asc" });
  assert.equal(groups.length, 2);
  assert.equal(groups[0].dayNumber, 1);
  assert.equal(groups[0].key, "2026-07-05");
  assert.deepEqual(groups[0].rows.map((r) => r.gameNo), ["4", "2", "3"]);
  assert.equal(groups[1].dayNumber, 2);
  assert.equal(groups[1].key, "2026-07-06");
  assert.deepEqual(groups[1].rows.map((r) => r.gameNo), ["5", "1"]);

  // League points calculation: 4-2 = 3-0, 4-3 = 2-1, 2-4 = 0-3
  assert.deepEqual(fixtureLeaguePoints(scrambled[0]), { homePts: 3, awayPts: 0, isFullDistance: false });
  assert.deepEqual(fixtureLeaguePoints(scrambled[1]), { homePts: 2, awayPts: 1, isFullDistance: true });
  assert.deepEqual(fixtureLeaguePoints(scrambled[2]), { homePts: 0, awayPts: 3, isFullDistance: false });

  const sameDay = selectSameDayFixtures(scrambled, "2", 6);
  assert.equal(sameDay.dayNumber, 1);
  assert.deepEqual(sameDay.fixtures.map((r) => r.gameNo), ["4", "3"]);

  const preview = selectPreviewMatchdays(scrambled, 1);
  assert.equal(preview.dayRangeLabel, "Day 2");
  assert.deepEqual(preview.fixtures.map((r) => r.gameNo), ["5", "1"]);
});

check("LPBA qualifying (iBLCode=256) points-format rows parse with Qualifying round and scores", () => {
  const koHtml = `
    <div class="set_box">
      <div class="tit_round"><strong class="t18 number0">Q</strong> <span class="t14">대진 결과 (점수제 경기)</span></div>
      <div class="content_block_set bg_col01 br5px">
        <div class="proud_box_set">
          <span class="no_order t15">No 20</span>
          <span class="t14">T2</span>
          <span class="icon_divi">|</span>
          <span class="t14">26-12-05 15:21</span>
          <a href="#" onclick="javascript:matchlayer('M0017207','M0020071');" class="btn_detail">상대전적</a>
          <a href="#" onclick="javascript:setview(99673);" class="btn_detail">상세결과</a>
        </div>
        <ul class="win_lost_block01_set">
          <li><span class="t_order">Result</span><span class="t_name">Player</span><span class="t_avg">Avg</span><span class="t_high">HR</span><span>Point/Inn</span></li>
          <li class="player_end"><span class="t_order"><span class="icon_lost">&nbsp;</span></span><span class="t_name">R. 고바야시</span><span class="t_avg">0.519</span><span class="t_high">3</span><span>14/27</span></li>
          <li><span class="t_order"><span class="icon_win">W</span></span><span class="t_name">정혜빈</span><span class="t_avg">0.852</span><span class="t_high">5</span><span>23/27</span></li>
        </ul>
      </div>
    </div>`;
  const enHtml = koHtml
    .replace("R. 고바야시", "R.Kobayashi")
    .replace("정혜빈", "HB Jung")
    .replace("26-12-05 15:21", "15:21");

  const dated = parseDatedBracketRows(koHtml, 256);
  assert.equal(dated.length, 1);
  assert.equal(dated[0].pstCode, "99673");
  assert.equal(dated[0].day, "2026-12-05");
  assert.equal(dated[0].round, "Qualifying");
  assert.equal(dated[0].isPointsFormat, true);
  assert.equal(dated[0].sides[0].sets, 14);
  assert.equal(dated[0].sides[1].sets, 23);
  assert.equal(dated[0].sides[1].won, true);

  const en = parseBracketRows(enHtml, 256);
  assert.equal(en.length, 1);
  assert.equal(en[0].round, "Qualifying");
  assert.equal(en[0].isPointsFormat, true);
  assert.deepEqual(en[0].sides.map((s) => s.name), ["R.Kobayashi", "HB Jung"]);

  const [history] = parseSearchRows(enHtml);
  assert.deepEqual(history?.sides, en[0].sides);
  assert.equal(history.isPointsFormat, true);
  assert.deepEqual(parseSearchHtml(enHtml), [history]);

  assert.equal(roundName(256), "Round of 256");
  assert.equal(roundName(512), "Round of 512");
  assert.equal(bracketRound(512), "Round of 512");

  const tree = buildBracketTree(en, { league: "LPBA1", entrants: 160 });
  assert.equal(tree.drawSize, 128);
  assert.equal(tree.rounds[0], 256);
  assert.equal(tree.byRound[256]?.length, 1);
  assert.equal(tree.progress[0]?.shortLabel, "Q");
  assert.equal(tree.progress[0]?.playedCount, 1);
});

check("parseScheduledBracketRows parses PBA & LPBA contest_schedule.asp draws without misreading race format as sets", () => {
  const html = `
    <div class="set_box">
      <div class="tit_round">
        <strong class="t18 number0">Round 128</strong>
        <span class="t14">(set match)</span>
      </div>
      <div class="content_block bg_col01 br5px">
        <div class="proud_box">
          <span class="no_order t15" style="">No <span class="number0 t18">2</span></span>
          <a href="#" onclick="javascript:comGameResultSet('en', '276', 'PBA1', 'M0022319', 'M0017028');return false;" class="btn_compare_eng">H2H</a>
          <div class="d_day">2026-12-07 <span class="icon_divi">|</span> 12:30</div>
        </div>
        <ul class="win_lost_block01">
          <li><span class="t_name">Player</span><span class="t_nation">Nationality</span><span class="t_set">Set</span></li>
          <li><span class="t_name">Jeong-geuk BANG</span><span class="t_nation">KOR</span><span class="t_set">4</span></li>
          <li class="player_bg"><span class="t_name">Heung-sik PARK1</span><span class="t_nation">KOR</span><span class="t_set">4</span></li>
        </ul>
      </div>
    </div>
    <div class="set_box">
      <div class="content_block bg_col01 br5px">
        <div class="proud_box">
          <span class="no_order t15">No <span class="number0 t18">41</span></span>
          <div class="d_day">2026-12-06 <span class="icon_divi">|</span> 12:10</div>
        </div>
        <ul class="win_lost_block01">
          <li><span class="t_name">Player</span><span class="t_nation">Nationality</span></li>
          <!--<a href="#" onclick="javascript:comPlayerInfo('en', 'LPBA1', 'M0017224', 'Min-ju BAEK');return false;">-->
          <li><span class="t_name">Min-ju BAEK</span><span class="t_nation">KOR</span></li>
          <!--</a>-->
          <!--<a href="#" onclick="javascript:comPlayerInfo('en', 'LPBA1', 'M0024076', 'Byeol KIM');return false;">-->
          <li class="player_bg"><span class="t_name">Byeol KIM</span><span class="t_nation">KOR</span></li>
          <!--</a>-->
        </ul>
      </div>
    </div>
    <div class="set_box">
      <div class="tit_round"><strong class="t18 number0">Round 64</strong></div>
      <div class="content_block bg_col01 br5px">
        <div class="proud_box">
          <span class="no_order t15">No <span class="number0 t18">65</span></span>
          <div class="d_day">2026-12-06 <span class="icon_divi">|</span> 15:50</div>
        </div>
        <ul class="win_lost_block01">
          <li><span class="t_name">Player</span></li>
          <!--<a href="#" onclick="javascript:comPlayerInfo('en', 'LPBA1', 'M0022011', 'Su-bin CHUNG');return false;">-->
          <li><span class="t_name">Su-bin CHUNG</span></li>
          <!--<a href="#" onclick="javascript:comPlayerInfo('en', 'LPBA1', 'M0022051', 'Hye-won IM');return false;">-->
          <li><span class="t_name">Hye-won IM</span></li>
        </ul>
      </div>
    </div>`;

  const rows = parseScheduledBracketRows(html);
  assert.equal(rows.length, 3);

  assert.equal(rows[0].bracketSize, 128);
  assert.equal(rows[0].round, "Round of 128");
  assert.equal(rows[0].matchNo, "2");
  assert.equal(rows[0].pstCode, "");
  assert.equal(rows[0].scheduledAt, "2026-12-07 12:30");
  assert.deepEqual(rows[0].sides.map((s) => [s.name, s.memCode, s.sets, s.won]), [
    ["Jeong-geuk BANG", "M0022319", null, false],
    ["Heung-sik PARK1", "M0017028", null, false],
  ]);

  // Block 2 inherits Round 128 and reads MemCodes from commented comPlayerInfo.
  assert.equal(rows[1].bracketSize, 128);
  assert.equal(rows[1].matchNo, "41");
  assert.deepEqual(rows[1].sides.map((s) => s.memCode), ["M0017224", "M0024076"]);

  assert.equal(rows[2].bracketSize, 64);
  assert.equal(rows[2].round, "Round of 64");
  assert.equal(rows[2].matchNo, "65");
  assert.equal(rows[2].scheduledAt, "2026-12-06 15:50");
});

check("mergeEventBracketMatches keeps finished > live > scheduled precedence and slots into buildBracketTree", () => {
  const mkSide = (name, memCode, sets, won) => ({ name, memCode, sets, average: null, highRun: null, won });
  const finished = [
    {
      pstCode: "99701",
      matchNo: "1",
      table: "T1",
      scheduledAt: "2026-12-06 11:00",
      round: "Round of 128",
      bracketSize: 128,
      sides: [mkSide("A", "M1", 3, true), mkSide("B", "M2", 1, false)],
    },
  ];
  const live = [
    // Duplicate of finished match #1 must be dropped.
    {
      pstCode: "99701",
      matchNo: "1",
      table: "T1",
      scheduledAt: null,
      round: "Round of 128",
      bracketSize: 128,
      live: true,
      sides: [mkSide("A", "M1", 2, false), mkSide("B", "M2", 1, false)],
    },
    {
      pstCode: "99702",
      matchNo: "2",
      table: "T2",
      scheduledAt: null,
      round: "Round of 128",
      bracketSize: 128,
      live: true,
      sides: [mkSide("C", "M3", 1, false), mkSide("D", "M4", 1, false)],
    },
  ];
  const scheduled = [
    // Duplicate of live match #2 must be dropped.
    {
      pstCode: "",
      matchNo: "2",
      table: null,
      scheduledAt: "2026-12-06 12:30",
      round: "Round of 128",
      bracketSize: 128,
      sides: [mkSide("C", "M3", null, false), mkSide("D", "M4", null, false)],
    },
    {
      pstCode: "",
      matchNo: "3",
      table: null,
      scheduledAt: "2026-12-07 12:30",
      round: "Round of 128",
      bracketSize: 128,
      sides: [mkSide("E", "M5", null, false), mkSide("F", "M6", null, false)],
    },
  ];

  const merged = mergeEventBracketMatches(finished, live, scheduled);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].pstCode, "99701");
  assert.equal(merged[0].live, undefined);
  assert.equal(merged[1].pstCode, "99702");
  assert.equal(merged[1].live, true);
  assert.equal(merged[2].pstCode, "");
  assert.equal(merged[2].scheduledAt, "2026-12-07 12:30");

  const upcomingOnly = buildBracketTree([scheduled[1]], { league: "PBA1", entrants: 128 });
  assert.equal(upcomingOnly.drawSize, 128);
  assert.equal(upcomingOnly.defaultSectionId, "q1");
  assert.equal(upcomingOnly.byRound[128][2].match?.matchNo, "3");

  assert.deepEqual(parseRoundBracketSize("Round 128"), { bracketSize: 128, round: "Round of 128" });
  assert.deepEqual(parseRoundBracketSize("Quarter-final"), { bracketSize: 8, round: "Quarter-final" });
  assert.deepEqual(parseRoundBracketSize("결승"), { bracketSize: 2, round: "Final" });
  assert.deepEqual(parseRoundBracketSize("Q"), { bracketSize: 256, round: "Qualifying" });
});

check("day-cards-parse and bracket-dated-parse extract ISO-2 country codes from flags_big/{iso2}.jpg", () => {
  const upcomingHtml = `
    <div class="set_game">
      <div class="vers_box_set"><a href="#" onclick="javascript:comGameResultSet('en', '276', 'PBA1', 'M0017782', 'M0020080');return false;">Player Comparison</a></div>
      <div class="tbl_info">No <strong>5</strong> <span class="pt5">|</span> <strong>Round 128</strong>
        <span class="btn_box">12-07 <span class="pt5">|</span> 12:30</span>
      </div>
      <ul class="score_01">
        <li><a href="#" onclick="javascript:comPlayerInfoTour('en', 'PBA1', 'M0017782', 'P. Nguyen','');return false;"><div class="name_lft"><span class="spbox w_80"><img id='img_flag' src='https://app.pbatour.org/mob/images/flag/flags_big/vn.jpg' class='flag' alt='국기' />P. Nguyen</span><span class="set_point">0</span></div></a></li>
        <li><a href="#" onclick="javascript:comPlayerInfoTour('en', 'PBA1', 'M0020080', 'TK Kim','');return false;"><div class="name_lft"><span class="spbox w_80"><img id='img_flag' src='https://app.pbatour.org/mob/images/flag/flags_big/kr.jpg' class='flag' alt='국기' />TK Kim</span><span class="set_point">0</span></div></a></li>
      </ul>
    </div>`;
  const upcoming = parseUpcomingTourCards(upcomingHtml);
  assert.equal(upcoming.length, 1);
  assert.equal(upcoming[0].sides[0].nation, "VN");
  assert.equal(upcoming[0].sides[1].nation, "KR");

  const liveHtml = `
    <div class="set_game">
      <div class="vers_box_set"><a href="#" onclick="javascript:comGameResultSet('en', '275', 'LPBA1', 'M0022435', 'M0017192');return false;">Player Comparison</a></div>
      <div class="tbl_info">No <strong>72</strong> <span class="pt5">|</span> <strong>Round 64</strong> T1
        <span class="btn_box"><a href="#" onclick="javascript:setview(99745);return false;">set</a></span>
      </div>
      <ul class="score_01">
        <li><a href="#" onclick="javascript:comPlayerInfoTour('en', 'LPBA1', 'M0022435', 'TT Luong','');return false;"><div class="name_lft"><span class="spbox w_80"><img id='img_flag' src='https://app.pbatour.org/mob/images/flag/flags_big/vn.jpg' />TT Luong</span><span class="set_point">0</span></div></a></li>
        <li><a href="#" onclick="javascript:comPlayerInfoTour('en', 'LPBA1', 'M0017192', 'JY Oh','');return false;"><div class="name_lft"><span class="spbox w_80"><img id='img_flag' src='https://app.pbatour.org/mob/images/flag/flags_big/kr.jpg' />JY Oh</span><span class="set_point">0</span></div></a></li>
      </ul>
    </div>`;
  const live = parseLiveTourCards(liveHtml);
  assert.equal(live.length, 1);
  assert.equal(live[0].sides[0].nation, "VN");
  assert.equal(live[0].sides[1].nation, "KR");

  const bracketHtml = `
    <div class="set_box">
      <span class="no_order t15">No 62</span>
      <span class="t14">T1</span>
      <span class="t14">26-12-06 15:24</span>
      <a href="#" onclick="javascript:matchlayer('M0020007','M0017271');">H2H</a>
      <a href="#" onclick="javascript:setview(99739);">set</a>
      <ul class="win_lost_block01_set">
        <li class="player_end"><span class="t_order"><span class="icon_win">W</span></span><span class="t_name"><img id='img_flag' src='https://app.pbatour.org/mob/images/flag/flags_big/kh.jpg' />피아비</span><span class="t_set">2</span><span class="t_avg">1.100</span><span class="t_high">5</span></li>
        <li class="player_end"><span class="t_order"><span class="icon_lost">L</span></span><span class="t_name"><img id='img_flag' src='https://app.pbatour.org/mob/images/flag/flags_big/kr.jpg' />박다솜</span><span class="t_set">0</span><span class="t_avg">0.700</span><span class="t_high">3</span></li>
      </ul>
    </div>`;
  const dated = parseDatedBracketRows(bracketHtml, 128);
  assert.equal(dated.length, 1);
  assert.equal(dated[0].sides[0].nation, "KH");
  assert.equal(dated[0].sides[1].nation, "KR");
});

check("missing player score never shifts member codes and explicit t_set sets isPointsFormat=false", () => {
  const missingFirstScore = `
    <div class="set_box">
      <div class="tit_round"><strong>Round of 256</strong></div>
      <span class="no_order t15">No 1</span>
      <a href="#" onclick="javascript:matchlayer('M0017207','M0099999');">H2H</a>
      <a href="#" onclick="javascript:setview(99673);">set</a>
      <ul class="win_lost_block01_set">
        <li class="player_end"><span class="t_name">Player One</span><span>—</span><span class="t_avg">0.500</span><span class="t_high">2</span></li>
        <li class="player_end"><span class="t_order"><span class="icon_win">W</span></span><span class="t_name">Player Two</span><span>25/20</span><span class="t_avg">1.250</span><span class="t_high">6</span></li>
      </ul>
    </div>`;
  assert.deepEqual(parseSearchRows(missingFirstScore), []);
  assert.deepEqual(parseBracketRows(missingFirstScore, 256), []);

  const explicitSetRow = `
    <div class="set_box">
      <span class="no_order t15">No 2</span>
      <a href="#" onclick="javascript:matchlayer('M001','M002');">H2H</a>
      <a href="#" onclick="javascript:setview(99674);">set</a>
      <ul class="win_lost_block01_set">
        <li class="player_end"><span class="t_order"><span class="icon_win">W</span></span><span class="t_name">Player A</span><span class="t_set">3</span><span class="t_avg">1.500</span><span class="t_high">7</span></li>
        <li class="player_end"><span class="t_name">Player B</span><span class="t_set">1</span><span class="t_avg">1.100</span><span class="t_high">4</span></li>
      </ul>
    </div>`;
  const [setMatch] = parseBracketRows(explicitSetRow, 256);
  assert.equal(setMatch.isPointsFormat, false);
});

check("mergeDatedBracketRows ignores conflicting member codes and mergeEventBracketMatches keeps qualifying stages distinct", () => {
  const english = [{
    pstCode: "10", matchNo: "1", table: null, scheduledAt: null, round: "Round of 128", bracketSize: 128,
    sides: [
      { name: "A", memCode: "M1", sets: 2, average: 1, highRun: 3, won: false },
      { name: "B", memCode: "M2", sets: 3, average: 1.2, highRun: 4, won: false },
    ],
  }];
  const datedConflict = [{
    pstCode: "10", at: "2026-12-22 10:00", table: "T1",
    sides: [{ memCode: "M2", won: true }, { memCode: "M9", won: false }],
  }];
  const merged = mergeDatedBracketRows(english, datedConflict);
  assert.equal(merged[0].sides[0].won, false);
  assert.equal(merged[0].sides[1].won, true);

  const stageMatch = (round, pstCode, pair) => ({
    pstCode, matchNo: "1", table: null, scheduledAt: null, round, bracketSize: 256,
    sides: [
      { name: pair[0], memCode: pair[0], sets: 25, average: 1, highRun: 4, won: true },
      { name: pair[1], memCode: pair[1], sets: 12, average: 0.7, highRun: 2, won: false },
    ],
  });
  const qualMerged = mergeEventBracketMatches([
    stageMatch("Pre-Qualifying", "1", ["A", "B"]),
    stageMatch("Prelim Qualifying", "2", ["C", "D"]),
    stageMatch("Qualifying", "3", ["E", "F"]),
  ], [], []);
  assert.equal(qualMerged.length, 3);
});

console.log(`\n${passed}/${passed + failures.length} parser checks passed`);
if (failures.length > 0) {
  console.log(`failing: ${failures.join(", ")}`);
  process.exit(1);
}
