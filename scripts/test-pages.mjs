import assert from "node:assert/strict";
import test from "node:test";
import { scalar, readQuery } from "../src/app/_lib/query.ts";
import { resolvePlayerSort } from "../src/app/teams/players/player-sort.ts";
import { groupHistory, summarizeHistoryRecord } from "../src/app/players/[memCode]/matches/history-model.ts";
import { liveCircuit, teamFixtureClock } from "../src/app/_home/home-format.ts";
import { knownVenue } from "../src/lib/venue.ts";
import { matchHighlights, shortMatchDate } from "../src/lib/match-highlights.ts";
import { ballsOf, hasPublishedBalls, matchBalls } from "../src/lib/ball.ts";
import { parseSets } from "../src/lib/pba/scoreboard-parse.ts";
import { publicPathname } from "../src/components/site/nav-path.ts";
import { anchorDays } from "../src/components/domain/home-fixture-model.ts";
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

test("menu paths ignore the prerender destination of rewritten routes", () => {
  assert.equal(publicPathname("/index"), "/");
  assert.equal(publicPathname("/schedule/overview"), "/schedule");
  assert.equal(publicPathname("/tournaments/overview"), "/tournaments");
  assert.equal(publicPathname("/rankings/overview/PBA1-point"), "/rankings");
  assert.equal(publicPathname("/schedule/tour123/overview"), "/schedule/tour123");
  assert.equal(publicPathname("/players/M0017160"), "/players/M0017160");
});

test("cached home days are relabeled against the current day", () => {
  const slice = (key, iso, rows) => ({ key, iso, rows, label: key, shortLabel: key, partial: false });
  const days = [
    slice("yesterday", "2026-12-22", ["a"]),
    slice("today", "2026-12-23", ["b"]),
    slice("tomorrow", "2026-12-24", ["c"]),
  ];
  assert.equal(anchorDays(days, "2026-12-23"), days);
  const next = anchorDays(days, "2026-12-24");
  assert.deepEqual(next.map((d) => [d.key, d.iso, d.rows, d.partial]), [
    ["yesterday", "2026-12-23", ["b"], false],
    ["today", "2026-12-24", ["c"], false],
    ["tomorrow", "2026-12-25", [], true],
  ]);
  assert.equal(next[0].label, "Yesterday · 23 Dec");
});

test("placeholder venues are treated as unknown", () => {
  for (const value of [null, "", " ", "—", "Venue to be announced"]) assert.equal(knownVenue(value), null);
  assert.equal(knownVenue(" Goyang Kintex PBA Stadium "), "Goyang Kintex PBA Stadium");
});

test("match highlights name the best run, closest set and quickest set", () => {
  const side = (index, name, points, runs) => ({
    index, name, points, highRun: Math.max(...runs),
    turns: runs.map((scored, i) => ({ inning: i + 1, scored })),
  });
  const set = (setNo, a, b, winner, gameType = "GP15") => ({
    setNo, gameType, winner, innings: Math.max(a.turns.length, b.turns.length), sides: [a, b],
  });
  const sets = [
    set(1, side(0, "A", 15, [5, 4, 6]), side(1, "B", 2, [2, 0, 0]), 0),
    set(2, side(0, "A", 13, [0, 13]), side(1, "B", 15, [15, 0]), 1),
    set(3, side(0, "A", 1, [1]), side(1, "B", 0, [0]), 0, "GP99"),
  ];
  assert.deepEqual(matchHighlights(sets).map(({ value, setNo }) => [value, setNo]), [
    ["15 points", 2], ["13–15", 2], ["2 innings", 2],
  ]);
  assert.deepEqual(matchHighlights([]), []);
  assert.equal(shortMatchDate("12-09"), "9 Dec");
  assert.equal(shortMatchDate("n/a"), "n/a");
  assert.equal(shortMatchDate(null), null);
});

test("cue balls come from the set sheet and an impossible pair is not trusted", () => {
  const row = (name, ball) => `<li><span class="t_name">${name}</span><span class="t_set">15P / 9</span><span class="t_ball"><img src="/mob/images/ico_${ball}.png" class="ball" /></span></li>`;
  const [set] = parseSets(`<div class="set_box"><ul>${row("A", "yellow")}${row("B", "white")}</ul></div>`);
  assert.deepEqual(set.players.map((p) => p.ball), ["yellow", "white"]);
  assert.deepEqual(ballsOf(set.players), ["yellow", "white"]);

  const same = [{ ball: "yellow" }, { ball: "yellow" }];
  assert.equal(hasPublishedBalls(same), false);
  assert.deepEqual(ballsOf(same), ["white", "yellow"]);
  // A live set can arrive with one side; both seats still need a colour.
  assert.deepEqual(ballsOf(set.players.slice(0, 1)), ["white", "yellow"]);

  const a = { sides: [{ ball: "yellow" }, { ball: "white" }] };
  const b = { sides: [{ ball: "white" }, { ball: "yellow" }] };
  assert.deepEqual(matchBalls([{ sides: same }, a]), { balls: ["yellow", "white"], published: true });
  assert.equal(matchBalls([a, b]).published, false);
  assert.deepEqual(matchBalls([]), { balls: ["white", "yellow"], published: false });
});
