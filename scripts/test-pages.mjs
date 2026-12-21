import assert from "node:assert/strict";
import test from "node:test";
import { scalar, readQuery } from "../src/app/_lib/query.ts";
import { resolvePlayerSort } from "../src/app/teams/players/player-sort.ts";
import { groupHistory, summarizeHistoryRecord } from "../src/app/players/[memCode]/matches/history-model.ts";
import { liveCircuit, teamFixtureClock } from "../src/app/_home/home-format.ts";
import { resolveTeamSeason, resolveTeamSelection, seasonOptions, roundOptions } from "../src/app/_lib/team-selection.ts";
import { shortPrize, compactPrize } from "../src/app/_lib/prize.ts";

test("scalar query fields use the first supplied value, preserving empty strings", async () => {
  assert.equal(scalar(undefined), undefined);
  assert.equal(scalar("  A  "), "  A  ");
  assert.equal(scalar(["", "second"]), "");
  assert.equal(scalar([]), undefined);
  const query = await readQuery(Promise.resolve({ q: [" first ", "second"], nation: ["kr", "us"] }));
  assert.equal(query.q.trim(), "first");
  assert.equal(query.nation.toUpperCase(), "KR");
  assert.equal(query.page, undefined);
});

test("team player sorting only accepts declared accessors", () => {
  for (const key of ["__proto__", "constructor", "toString", "valueOf", "unknown", undefined]) {
    assert.equal(resolvePlayerSort(key).sortKey, "average");
    assert.equal(resolvePlayerSort(key).accessor({ average: 1.25 }), 1.25);
  }
  assert.equal(resolvePlayerSort("matches").accessor({ sets: 9 }), 9);
});

test("tournament finishes include matches hidden by the result filter", () => {
  const match = (tourCode, round, won) => ({
    tourCode,
    round,
    sides: [{ memCode: "A", won }, { memCode: "B", won: !won }],
  });
  const history = [match("1", "Final", false), match("1", "Semi-final", true), match("2", "Final", true)];
  const all = groupHistory(history, "A", "all");
  const wins = groupHistory(history, "A", "win");
  assert.deepEqual(wins.groups.map((g) => g.stage), all.groups.map((g) => g.stage));
  assert.deepEqual(wins.groups[0].stage, { label: "Runner-up", isChampion: false });
  assert.deepEqual(wins.groups[0].matches, [history[1]]);
  const oldestFirst = groupHistory([history[1], history[0]], "A", "win");
  assert.deepEqual(oldestFirst.groups[0].stage, wins.groups[0].stage);
  assert.equal(wins.groups[1].stage.isChampion, true);
  const losses = groupHistory(history, "A", "loss");
  assert.equal(losses.allGroupsCount, 2);
  assert.equal(losses.groups.length, 1);
  assert.equal(losses.visibleCount, 1);
});

test("live cards prefer day-board enrichment, then the feed circuit, then the target", () => {
  for (const target of [9, 11, 25]) {
    const match = { latestSet: { target }, circuit: "LPBA1" };
    assert.equal(liveCircuit(match), "LPBA");
    assert.equal(liveCircuit(match, "PBA1"), "PBA");
    assert.equal(liveCircuit({ ...match, circuit: "PBA1" }), "PBA");
    assert.equal(liveCircuit({ latestSet: { target } }), "LPBA");
  }
  assert.equal(liveCircuit({ latestSet: { target: 15 } }), "PBA");
  assert.equal(liveCircuit({ competition: "League" }, "PBA1"), "TEAM");
});

test("only played team fixtures show FT", () => {
  assert.equal(teamFixtureClock({ played: false, playedAt: null }), "TBA");
  assert.equal(teamFixtureClock({ played: false, playedAt: "2026-12-21 16:00" }), "16:00");
  assert.equal(teamFixtureClock({ played: true, playedAt: null }), "FT");
});

test("team season and round selection preserve feed defaults and fixture scope", () => {
  const seasons = [{ 시즌코드: "26", 시즌명: "2026" }, { 시즌코드: "25", 시즌명: "2025" }];
  assert.equal(resolveTeamSeason(seasons, "25"), seasons[1]);
  assert.equal(resolveTeamSeason(seasons, "missing"), seasons[0]);
  assert.equal(resolveTeamSeason([], "25"), null);
  assert.deepEqual(seasonOptions(seasons)[0], { value: "26", label: "2026" });

  const playoff = { 라운드코드: 200, 라운드: 2, 포스트여부: "Y" };
  const live = { 라운드코드: "100", 라운드: 1, 진행상황: "진행중" };
  const rounds = [playoff, live];
  assert.equal(resolveTeamSelection(rounds, "200", "fixtures").round, playoff);
  assert.equal(resolveTeamSelection(rounds, "0", "fixtures").round, live);
  assert.equal(resolveTeamSelection(rounds, "unknown", "standings").round, live);
  assert.equal(resolveTeamSelection([playoff], undefined, "fixtures").roundCode, "200");
  assert.equal(resolveTeamSelection([], undefined, "fixtures").round, null);
  assert.deepEqual(resolveTeamSelection(rounds, "0", "standings"), { round: null, roundCode: "0", isOverall: true });
  assert.deepEqual(roundOptions(rounds, "standings").map((r) => r.label), ["Overall", "R1", "PO R2"]);
  assert.deepEqual(roundOptions(rounds, "fixtures").map((r) => r.value), ["100", "200"]);
  assert.equal(rounds[0], playoff);
});

test("schedule and tournament prizes share amounts and preserve separate fallbacks", () => {
  for (const [value, expected] of [
    ["Final winner: 100 million", "1st ₩100M"],
    [" 1200 MILLION won ", "₩1.2B"],
    ["1.25 billion", "₩1.25B"],
    ["2.5억 원", "₩250M"],
    ["11억", "₩1.1B"],
    ["Unannounced", "Unannounced"],
  ]) {
    assert.equal(shortPrize(value), expected);
    assert.equal(compactPrize(value), expected);
  }
  for (const missing of [" ", "—"]) {
    assert.equal(shortPrize(missing), "—");
    assert.equal(compactPrize(missing), null);
  }
  const long = "abcdefghijklmnopqrstuvw";
  assert.equal(shortPrize(long), "abcdefghijklmnopqr…");
  assert.equal(compactPrize(long), "abcdefghijklmnopqrst…");
  assert.equal(compactPrize(long.slice(0, 21)), long.slice(0, 21));
});

test("undecided history matches are excluded from win/loss filters and record counts", () => {
  const undecided = {
    tourCode: "276",
    tourTitle: "Tour",
    pstCode: "99673",
    matchNo: "1",
    round: "Round of 64",
    scheduledAt: null,
    isPointsFormat: true,
    sides: [
      { name: "Player A", memCode: "M1", sets: 25, average: 1.2, highRun: 5, won: false },
      { name: "Player B", memCode: "M2", sets: 14, average: 0.7, highRun: 3, won: false },
    ],
  };
  assert.equal(groupHistory([undecided], "M1", "win").visibleCount, 0);
  assert.equal(groupHistory([undecided], "M1", "loss").visibleCount, 0);
  assert.equal(groupHistory([undecided], "M1", "all").visibleCount, 1);
  assert.deepEqual(summarizeHistoryRecord([undecided], "M1"), {
    wins: 0,
    losses: 0,
    decided: 0,
    winRate: 0,
  });
});

test("undecided finals stay labeled Final and undecided 2-2 ties are not shootouts", () => {
  const mk = (round, s1, s2, w1, w2) => ({
    tourCode: "276",
    tourTitle: "Tour",
    pstCode: `${round}-${s1}-${w1}`,
    matchNo: "1",
    round,
    scheduledAt: null,
    isPointsFormat: false,
    sides: [
      { name: "Player A", memCode: "M1", sets: s1, average: 1.2, highRun: 5, won: w1 },
      { name: "Player B", memCode: "M2", sets: s2, average: 1.1, highRun: 4, won: w2 },
    ],
  });
  const undecidedFinal = mk("Final", 2, 2, false, false);
  const decidedShootout = mk("Semi-final", 2, 2, true, false);
  const grouped = groupHistory([undecidedFinal, decidedShootout], "M1", "so");
  assert.equal(grouped.groups[0].stage.label, "Final");
  assert.equal(grouped.groups[0].stage.isChampion, false);
  assert.deepEqual(grouped.groups[0].matches, [decidedShootout]);
});
