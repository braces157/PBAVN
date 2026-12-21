// The five-set fixture includes the full first-set turn record, so derived
// statistics can be checked against the published score.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

import { parseScorecard, parseSetInnings } from "../src/lib/pba/scoreboard-parse.ts";
import {
  analyseSet,
  compareTotals,
  isSingleGamePointsMatch,
  matchScoreLabel,
  matchWinnerSide,
  playerResult,
  progression,
  setsWon,
  summariseMatch,
} from "../src/lib/match.ts";
import { buildBracketTree, indexBracketPlayers } from "../src/lib/bracket-tree.ts";
import { groupDaysByWeekAndMonth, kstDay } from "../src/lib/format.ts";
import {
  dedupeLeadingBodyHeadline,
  dedupeSummaryHeadline,
  detectNewsCategory,
  harmonizeBodyNamesWithHeadline,
  normalizeNewsPlayerNames,
  splitNewsHeadline,
} from "../src/lib/news.ts";
import { matchesPlayerQuery, scorePlayerMatch } from "../src/lib/player-search.ts";

const here = dirname(fileURLToPath(import.meta.url));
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

const scorecard = parseScorecard(
  fixture("match-68308.html"),
  fixture("totals-68308.html"),
  "68308",
);

const set = analyseSet(scorecard.sets[0], parseSetInnings(fixture("set-139146.html")));
const [loser, winner] = set.sides;

check("the race target is read from the set format", () => {
  assert.equal(set.target, 15);
  assert.equal(set.gameType, "GP15");
});

check("the set winner is the side that reached the target", () => {
  assert.equal(set.winner, winner.index);
  assert.equal(winner.points, set.target);
  assert.equal(winner.shortBy, 0);
  assert.ok(loser.shortBy > 0);
});

check("every turn is attached to a side", () => {
  assert.equal(loser.turns.length, set.innings);
  assert.equal(winner.turns.length, set.innings);
  assert.equal(set.innings, 17);
});

check("conversions reconcile with the published set score", () => {
  for (const side of set.sides) {
    assert.equal(side.ones + side.twos * 2, side.points, `${side.name} conversions`);
  }
});

check("the published average agrees with the one we can compute", () => {
  for (const side of set.sides) {
    assert.ok(side.average !== null);
    assert.ok(
      Math.abs(side.points / side.innings - side.average) < 0.002,
      `${side.name}: ${side.points}/${side.innings} vs published ${side.average}`,
    );
  }
});

check("empty and scoring turns add up to the innings played", () => {
  for (const side of set.sides) {
    assert.equal(side.emptyTurns + side.scoringTurns, set.innings);
  }
});

check("scoring streaks are counted from the turns, not the total", () => {
  assert.equal(loser.bestStreak, 3);
  assert.equal(winner.bestStreak, 2);
});

check("the best single turn is the high run published on the match page", () => {
  // A turn in carom billiards is a run, not a fixed number of points, so the
  // largest turn in the record has to equal the high run from a different
  // fragment. If either parser drifts, this breaks.
  for (const side of set.sides) {
    const best = Math.max(...side.turns.map((turn) => turn.scored));
    assert.equal(best, side.highRun, `${side.name}: best turn ${best} vs published HR ${side.highRun}`);
    assert.ok(best <= set.target, `${side.name} scored ${best} past a race to ${set.target}`);
  }
});

check("the progression chart spans the whole set and never dips", () => {
  const line = progression(set);
  assert.equal(line.innings, set.innings);
  for (const series of line.series) {
    assert.equal(series.length, set.innings);
    for (let index = 1; index < series.length; index += 1) {
      assert.ok(series[index] >= series[index - 1], `dipped at inning ${index + 1}`);
    }
    assert.equal(series.at(-1), set.sides[line.series.indexOf(series)].points);
  }
});

check("a set without a turn record still describes itself", () => {
  const bare = analyseSet(scorecard.sets[1], null);
  assert.equal(bare.hasTurns, false);
  assert.deepEqual(bare.sides[0].turns, []);
  assert.ok(bare.sides[0].name.length > 0);
  assert.ok(bare.sides[0].points > 0);
});

check("every set awards exactly one win", () => {
  assert.equal(
    scorecard.sets.filter((item) => item.players.filter((player) => player.won).length === 1).length,
    scorecard.sets.length,
  );
});

check("sets won across the match equals the number of sets", () => {
  const won = setsWon(scorecard.sets);
  assert.equal(
    won.reduce((sum, count) => sum + count, 0),
    scorecard.sets.length,
  );
});

const summary = summariseMatch([set]);

check("a format flag is not mistaken for a race target", () => {
  // Set five of this match is published as GP99, a special format, not a race
  // to ninety-nine. Claiming a target would put a 2-1 set on a 99-point axis.
  const decider = analyseSet(scorecard.sets[4], null);
  assert.equal(decider.gameType, "GP99");
  assert.equal(decider.target, null);
  assert.equal(decider.sides[0].shortBy, null);
  // The winner is still known, from the published result rather than the total.
  assert.equal(decider.winner, 0);
  assert.equal(decider.sides[0].won, true);
});

check("68308 has four regulation sets and a separate shootout winner", () => {
  const analysed = scorecard.sets.map(s => analyseSet(s, null));
  const match = summariseMatch(analysed);
  assert.deepEqual(setsWon(scorecard.sets), [3, 2]);
  assert.deepEqual(match.setsWon, [2, 2]);
  assert.deepEqual(match.totalPoints, [43, 56]);
  assert.deepEqual(match.totalInnings, [41, 41]);
  assert.deepEqual(match.average.map(a => a.toFixed(3)), ["1.049", "1.366"]);
  assert.equal(match.shootoutWinner, 0);
  assert.equal(summariseMatch(analysed.slice(0, 4)).shootoutWinner, null);
});

check("68308 preserves both the SET score and the win/loss row", () => {
  const rows = compareTotals(scorecard.totals);
  assert.deepEqual(rows.find(r => r.label === "Sets"),
    { label: "Sets", left: "2", right: "2", better: "none" });
  assert.deepEqual(rows.find(r => r.label === "Result"),
    { label: "Result", left: "Win", right: "Loss", better: "left" });
});

check("mobile history requires a decided match before awarding a loss", () => {
  const sides = [{ memCode: "A", won: false }, { memCode: "B", won: false }];
  assert.equal(playerResult({ sides }, "A"), null);
  sides[1].won = true;
  assert.equal(playerResult({ sides, live: true }, "A"), null);
  assert.equal(playerResult({ sides }, "A"), "loss");
  assert.equal(playerResult({ sides }, "B"), "win");
  assert.equal(playerResult({ sides }, "C"), null);
});

check("published scoring format overrides bracket depth in both directions", () => {
  const sides = [{ name: "A", sets: 2, won: true }, { name: "B", sets: 2, won: false }];
  const tree = buildBracketTree([
    { matchNo: "1", bracketSize: 32, isPointsFormat: true, sides },
    { matchNo: "1", bracketSize: 256, isPointsFormat: false, sides },
  ], { league: "PBA2" });
  assert.equal(tree.byRound[32][0].isPointsRound, true);
  assert.equal(tree.byRound[32][0].isShootout, false);
  assert.equal(tree.byRound[256][0].isPointsRound, false);
});

check("match totals aggregate the sets", () => {
  assert.deepEqual(summary.setsWon, [set.sides[0].won ? 1 : 0, set.sides[1].won ? 1 : 0]);
  assert.equal(summary.setsWon[1], 1);
  assert.equal(summary.totalPoints[0], loser.points);
  assert.equal(summary.totalInnings[0], loser.innings);
  assert.equal(summary.coveredSets, 1);
});

check("a match average is points over innings, never a division by zero", () => {
  for (let index = 0; index < summary.average.length; index += 1) {
    const innings = summary.totalInnings[index];
    const average = summary.average[index];
    if (innings === 0) assert.equal(average, null);
    else assert.ok(average !== null && Number.isFinite(average));
  }
});

check("the published comparison table ranks the better side per row", () => {
  const rows = compareTotals(scorecard.totals);
  const average = rows.find((row) => row.label === "Average");
  const highRun = rows.find((row) => row.label === "High run");
  const innings = rows.find((row) => row.label === "Innings");
  assert.equal(average?.better, "right");
  assert.equal(highRun?.better, "left");
  assert.equal(innings?.better, "none");
});

check("comparison rows are ordered for reading, not for the upstream table", () => {
  const labels = compareTotals(scorecard.totals).map((row) => row.label);
  assert.ok(labels.indexOf("Average") < labels.indexOf("Innings"));
  assert.equal(labels[0], "Sets");
});

check("no row is duplicated after labels are translated", () => {
  const labels = compareTotals(scorecard.totals).map((row) => row.label);
  assert.equal(new Set(labels).size, labels.length);
});

check("an empty scorecard summarises without throwing", () => {
  const empty = summariseMatch([]);
  assert.deepEqual(empty.setsWon, []);
  assert.deepEqual(empty.average, []);
  assert.equal(empty.coveredSets, 0);
  assert.deepEqual(compareTotals([]), []);
});

check("PBA 128-draw binary bracket maps R128 pairs into R64 and propagates winners", () => {
  const tree = buildBracketTree(
    [
      {
        pstCode: "1003",
        matchNo: "3",
        table: "T1",
        scheduledAt: null,
        round: "Round of 128",
        bracketSize: 128,
        sides: [
          { name: "SW Ko", memCode: "M1", sets: 3, average: 1.8, highRun: 6, won: true },
          { name: "DS Jung", memCode: "M2", sets: 0, average: 1.2, highRun: 5, won: false },
        ],
      },
      {
        pstCode: "1004",
        matchNo: "4",
        table: "T2",
        scheduledAt: null,
        round: "Round of 128",
        bracketSize: 128,
        sides: [
          { name: "SM Kim2", memCode: "M3", sets: 1, average: 1.4, highRun: 11, won: false },
          { name: "SP Eom", memCode: "M4", sets: 3, average: 2.2, highRun: 9, won: true },
        ],
      },
    ],
    { league: "PBA1", entrants: 128 },
  );
  assert.equal(tree.drawSize, 128);
  assert.equal(tree.defaultSectionId, "q1");
  const r64Slot1 = tree.byRound[64][1];
  assert.equal(r64Slot1.displayMatchNo, 66);
  assert.equal(r64Slot1.sides[0].name, "SW Ko");
  assert.equal(r64Slot1.sides[0].projected, true);
  assert.equal(r64Slot1.sides[1].name, "SP Eom");
  assert.equal(r64Slot1.sides[1].projected, true);
  const players = indexBracketPlayers(tree);
  assert.ok(players.some((p) => p.name === "SW Ko" && p.sectionId === "q1" && p.stillAlive));
});

check("LPBA 64-draw pairs R64 (#65..96) cleanly into R32 (#1..16) -> Final (#31)", () => {
  const tree = buildBracketTree(
    [
      {
        pstCode: "2093",
        matchNo: "93",
        table: "T1",
        scheduledAt: null,
        round: "Round of 64",
        bracketSize: 64,
        sides: [
          { name: "YJ Kang", memCode: "L1", sets: 25, average: 1.1, highRun: 5, won: true },
          { name: "YW Park", memCode: "L2", sets: 18, average: 0.8, highRun: 4, won: false },
        ],
      },
      {
        pstCode: "2094",
        matchNo: "94",
        table: "T2",
        scheduledAt: null,
        round: "Round of 64",
        bracketSize: 64,
        sides: [
          { name: "AR Jun", memCode: "L3", sets: 19, average: 0.7, highRun: 3, won: false },
          { name: "SY Lee", memCode: "L4", sets: 25, average: 1.0, highRun: 6, won: true },
        ],
      },
    ],
    { league: "LPBA1", entrants: 64 },
  );
  assert.equal(tree.drawSize, 64);
  const r32Slot14 = tree.byRound[32][14];
  assert.equal(r32Slot14.displayMatchNo, 15);
  assert.equal(r32Slot14.sides[0].name, "YJ Kang");
  assert.equal(r32Slot14.sides[1].name, "SY Lee");
});

check("GP25 single-game points match is recognised separately from set-format matches", () => {
  const gp25 = analyseSet(
    {
      setNo: 1,
      pcgmCode: "188913",
      gameType: "GP25",
      playedOn: "12-05",
      players: [
        { name: "R.Kobayashi", points: 14, innings: 27, average: 0.519, highRun: 3, won: false, broke: false },
        { name: "HB Jung", points: 23, innings: 27, average: 0.852, highRun: 5, won: true, broke: false },
      ],
    },
    null,
  );
  assert.equal(gp25.target, 25);
  assert.equal(isSingleGamePointsMatch([gp25]), true);
  assert.equal(isSingleGamePointsMatch([set]), false);
});

check("player search matches full names, initials, hyphens, accents, and Korean romanization variants", () => {
  assert.equal(matchesPlayerQuery("Semih Sayginer", ["Sayginer", "Semih SAYGINER"]), true);
  assert.equal(matchesPlayerQuery("Sayginer", ["Sayginer", "Semih SAYGINER"]), true);
  assert.equal(matchesPlayerQuery("Si-Yoon Ju", ["SY Ju"]), true);
  assert.equal(matchesPlayerQuery("SY Ju", ["Si-yoon JU"]), true);
  assert.equal(matchesPlayerQuery("Nguyễn", ["Quoc-Nguyen NGUYEN"]), true);
  assert.equal(matchesPlayerQuery("Nguyen", ["Quoc-Nguyen NGUYEN"]), true);
  assert.equal(matchesPlayerQuery("Quoc Nguyen", ["Quoc-Nguyen NGUYEN"]), true);
  assert.equal(matchesPlayerQuery("Quoc-Nguyen", ["Quoc Nguyen NGUYEN"]), true);
  assert.equal(matchesPlayerQuery("Duc-Anh-Chien Nguyen", ["D. Nguyen", "duc-anh-chien nguyen"]), true);
  assert.equal(matchesPlayerQuery("Jin-ah Kim", ["Jin-a KIM"]), true);
  assert.equal(matchesPlayerQuery("Jina Kim", ["Jin-a KIM"]), true);
  assert.equal(matchesPlayerQuery("Park Jung-hyun", ["Jeong-hyeon PARK"]), true);
  assert.equal(matchesPlayerQuery("Park Jeong-hyeon", ["Jeong-hyun PARK"]), true);
  assert.equal(matchesPlayerQuery("zzzznotaplayer", ["Semih SAYGINER", "SY Ju"]), false);
  assert.ok(scorePlayerMatch("Quoc Nguyen", { en: "Quoc-Nguyen NGUYEN", ko: "응우옌꾸옥응우옌" }) > 0);
  assert.ok(scorePlayerMatch("Jina Kim", { en: "Jin-a KIM", ko: "김진아" }) > 0);
  assert.ok(scorePlayerMatch("Park Jung-hyun", { en: "Jeong-hyeon PARK", ko: "박정현" }) > 0);
  assert.equal(scorePlayerMatch("zzzznotaplayer", { en: "Semih SAYGINER" }), 0);
});

check("Korea's calendar day changes at 15:00 UTC", () => {
  assert.equal(kstDay(new Date("2026-12-31T14:59:59Z")), "2026-12-31");
  assert.equal(kstDay(new Date("2026-12-31T15:00:00Z")), "2027-01-01");
});

check("date rail splits cross-month weeks at the real month boundary (PBA-10)", () => {
  const groups = groupDaysByWeekAndMonth([
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-06",
    "2026-12-07",
  ]);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].monthKey, "2026-11");
  assert.deepEqual(groups[0].days, ["2026-11-30"]);
  assert.equal(groups[1].monthKey, "2026-12");
  assert.deepEqual(groups[1].days, ["2026-12-01", "2026-12-02", "2026-12-06"]);
  assert.equal(groups[2].monthKey, "2026-12");
  assert.deepEqual(groups[2].days, ["2026-12-07"]);
});

check("news helpers tag LPBA stories accurately, harmonize player spellings, and strip repeated leads (PBA-37, 38, 42)", () => {
  const title =
    '"Challenging for her first professional title!" Kim Jin-a advances to the final after four years and five months—she faces rising contender Park Jeong-hyun, who is aiming for her second victory of the season.';
  const rawBody =
    '<p>"Challenging her first professional title!" Kim Jin-ah advances to the final for the first time in four years and five months...</p><p>In the LPBA semifinal, Kim Jin-ah defeated her opponent to meet Park Jung-hyun in Sunday\'s final.</p>';

  const split = splitNewsHeadline(title, rawBody);
  assert.equal(split.tag.label, "LPBA");
  assert.equal(detectNewsCategory("[Harim Championship] Semifinal recap", "LPBA 여자부 결승").label, "LPBA");
  assert.equal(detectNewsCategory("PBA-LPBA season opener", "PBA-LPBA tour schedule").label, "PBA");

  const harmonized = harmonizeBodyNamesWithHeadline(split.headline, rawBody);
  assert.ok(!harmonized.includes("Kim Jin-ah"));
  assert.ok(!harmonized.includes("Park Jung-hyun"));
  assert.ok(harmonized.includes("Kim Jin-a"));
  assert.ok(harmonized.includes("Park Jeong-hyun"));
  assert.equal(normalizeNewsPlayerNames("Park Jeong-hyeon vs Kim Jin-ah"), "Park Jeong-hyun vs Kim Jin-a");

  const deduped = dedupeLeadingBodyHeadline(harmonized, split.headline);
  assert.ok(!deduped.startsWith('<p>"Challenging her first'));
  assert.ok(deduped.includes("In the LPBA semifinal"));
  assert.equal(
    dedupeSummaryHeadline(
      '"Challenging her first professional title!" Kim Jin-ah advances to the final after four years and five months',
      split.headline,
    ),
    "",
  );
});

check("shootout score label and winner side stay consistent for GP99 deciders", () => {
  const card = parseScorecard(fixture("match-68308.html"));
  const analysed = card.sets.map((s) => analyseSet(s, null));
  const summary = summariseMatch(analysed);
  assert.deepEqual(summary.setsWon, [2, 2]);
  assert.equal(summary.shootoutWinner, 0);
  assert.equal(matchWinnerSide(summary), 0);
  assert.match(matchScoreLabel(analysed, summary), /^2–2 SO/);
});

console.log(`\n${passed}/${passed + failures.length} match checks passed`);
if (failures.length > 0) {
  console.log(`failing: ${failures.join(", ")}`);
  process.exit(1);
}
