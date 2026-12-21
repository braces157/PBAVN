import assert from "node:assert/strict";
import test from "node:test";
import { reconcileFixtures, filterFixtures, groupFixtures, followsFixture } from "../src/components/domain/home-fixture-model.ts";
import { matchesPlayer } from "../src/components/domain/player-identity-match.ts";
import { needsFreshDetail, upcomingQueue } from "../src/components/domain/arena-model.ts";
import { formatCountdown } from "../src/components/domain/featured-model.ts";
import { groupTodayMatches, countryCounts } from "../src/components/domain/today-match-model.ts";

const row = (key, changes = {}) => ({
  key, state: "next", pstCode: "", circuit: "PBA", circuitLabel: "PBA", round: "SF",
  home: "Kim", away: "Lee", homeMemCode: "K", awayMemCode: "L",
  homeScore: null, awayScore: null, href: "/schedule", ...changes,
});
const card = (key, changes = {}) => ({
  key, pstCode: key, circuit: "PBA", roundLabel: "Semi-final", latestSetNo: 3,
  sides: [{ name: "Lee", memCode: "L", points: 8 }, { name: "Kim", memCode: "K", points: 3 }],
  ...changes,
});

test("same names with conflicting match codes neither reconcile nor disappear behind the hero", () => {
  const other = row("other", { state: "live", pstCode: "B" });
  const { rows, heroKeys } = reconcileFixtures([other], [card("A")], false);
  assert.equal(rows.length, 2);
  assert.equal(rows.find(r => r.key === "other"), other);
  const options = { heroKeys, circuit: "ALL", nation: "ALL", liveOnly: false, followedPlayers: [] };
  assert.deepEqual(filterFixtures(rows, options).filteredFixtures, [other]);
  assert.deepEqual(filterFixtures(rows, { ...options, liveOnly: true }).filteredFixtures, rows);
  assert.deepEqual(filterFixtures(rows, { ...options, circuit: "PBA" }).filteredFixtures, rows);
});

test("exact codes take precedence and reversed sides keep the right scores", () => {
  const { rows, heroKeys } = reconcileFixtures([row("uncoded"), row("exact", { pstCode: "A" })], [card("A")], true);
  assert.deepEqual(rows.map(r => [r.key, r.state]), [["exact", "live"], ["uncoded", "next"]]);
  assert.deepEqual([rows[0].homeLivePoints, rows[0].awayLivePoints], [3, 8]);
  assert.deepEqual([...heroKeys], ["exact"]);
});

test("only one compatible, unfinished pair may match a card without a common code", () => {
  const { rows, heroKeys } = reconcileFixtures([row("one")], [card("A")], true);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].pstCode, "A");
  assert.equal(heroKeys.has("one"), true);
  for (const changes of [{ state: "final" }, { circuit: "LPBA" }, { round: "QF" }, { homeMemCode: "X" }]) {
    const other = row("other", changes);
    const result = reconcileFixtures([other], [card("A")], true);
    assert.equal(result.rows.length, 2);
    assert.equal(result.heroKeys.has("other"), false);
  }
});

test("ambiguous schedule rows or live cards never cause a pair-based merge", () => {
  for (const [fixtures, cards] of [
    [[row("a"), row("b")], [card("A")]],
    [[row("a")], [card("A"), card("B")]],
  ]) {
    const { rows, heroKeys } = reconcileFixtures(fixtures, cards, true);
    assert.deepEqual(rows.filter(r => !heroKeys.has(r.key)), fixtures);
    assert.equal(rows.length, fixtures.length + cards.length);
  }
});

test("fixture groups normalize stages, prioritize finals and retain row order and points format", () => {
  const groups = groupFixtures([row("1"), row("2", { round: "Q" }), row("3", { round: "Final" }),
    row("4", { round: "Semi-final", isPointsFormat: true })]);
  assert.deepEqual(groups.map(g => g.roundLabel), ["Final", "Semi-final", "Qualifying"]);
  assert.deepEqual(groups[1].rows.map(r => r.key), ["1", "4"]);
  assert.ok(groups[1].isPointsFormat && groups[2].isQualifying);
});

test("watchlist codes override both normalized names and initials, including in fixture filters", () => {
  const player = { code: "K", name: "Jí-Won Kim" };
  assert.ok(matchesPlayer(player, { name: "Other", memCode: "K" }));
  for (const name of ["Ji-Won Kim", " jw  KIM "]) {
    assert.equal(matchesPlayer(player, { name, memCode: "X" }), false);
    assert.ok(matchesPlayer(player, { name, memCode: null }));
    assert.equal(followsFixture(row("a", { away: name, homeMemCode: null }), [player]), false);
    assert.ok(followsFixture(row("a", { away: name, awayMemCode: null, homeMemCode: null }), [player]));
  }
});

test("the following count and rows agree when a live card supplies a missing code", () => {
  const { rows, heroKeys } = reconcileFixtures([
    row("known", { homeMemCode: null }), row("other", { homeMemCode: "X", pstCode: "X" }),
  ], [card("A")], true);
  const view = filterFixtures(rows, {
    heroKeys, circuit: "FOLLOWING", nation: "ALL", liveOnly: false,
    followedPlayers: [{ code: "X", name: "Kim" }],
  });
  assert.equal(view.circuitCounts.FOLLOWING, 1);
  assert.deepEqual(view.filteredFixtures.map(r => r.key), ["other"]);
});

test("placeholder pairs and identical names without clear sides cannot identify fixtures", () => {
  for (const name of ["—", "TBD", "Kim"]) {
    const fixture = row("pair", { home: name, away: name, homeMemCode: null, awayMemCode: null });
    const live = card("A", { sides: [{ name }, { name }] });
    assert.equal(reconcileFixtures([fixture], [live], true).rows.length, 2);
  }
});

test("retry and manual refresh ticks are consumed once, including across polls and table switches", () => {
  let previous = { freshTick: 0, retryTick: 0 };
  const decisions = [[0,0], [0,1], [0,1], [0,1], [1,1], [1,1], [1,2]].map(([freshTick, retryTick]) => {
    const next = { freshTick, retryTick };
    const fresh = needsFreshDetail(previous, next);
    previous = next;
    return fresh;
  });
  assert.deepEqual(decisions, [false, true, false, false, true, false, true]);
});

test("KST countdown covers midnight, hour and delay boundaries", () => {
  const midnight = new Date("2026-12-21T15:00:00Z");
  assert.equal(formatCountdown("01:01", midnight), "Starts in 1h 1m");
  assert.equal(formatCountdown("01:00", midnight), "Starts in 1h");
  assert.equal(formatCountdown("0:59", midnight), "Starts in 59m");
  assert.equal(formatCountdown("00:00", midnight), "Starting now");
  assert.equal(formatCountdown("00:00", new Date("2026-12-21T15:14:59Z")), "Starting now");
  assert.equal(formatCountdown("00:00", new Date("2026-12-21T15:15:00Z")), "Delayed");
  for (const value of ["", "TBA", "24:00", "12:60"]) assert.equal(formatCountdown(value, midnight), null);
});

test("today groups preserve event and match order, counting country aliases once per match", () => {
  const matches = [row("a", { eventId: "2", homeNation: "VNM", awayNation: "VIE" }),
    row("b", { eventId: "1", homeNation: "KR" }), row("c", { eventId: "2" }), row("d")];
  const groups = groupTodayMatches(matches, [{ id: "1" }, { id: "2" }]);
  assert.deepEqual(groups.map(g => [g.key, g.matches.map(m => m.key)]),
    [["2", ["a", "c"]], ["1", ["b"]], ["other", ["d"]]]);
  assert.deepEqual(countryCounts(matches), [["VN", 1], ["KR", 1]]);
});

test("stale upcoming snapshots exclude active and previously seen matches and other dates", () => {
  const today = "2026-12-22";
  const item = (href, iso = today, extra = {}) => ({
    day: "today",
    iso,
    clock: "13:00",
    href,
    sides: card("a").sides,
    ...extra,
  });
  const matches = [
    item("/matches/A"),
    item("/matches/B?live=1"),
    item("/matches/L", today, { state: "live" }),
    item("/matches/C", today, { state: "next" }),
    item("/matches/D", "2026-12-23"),
  ];
  const queue = upcomingQueue(matches, today, [card("A")]);
  assert.deepEqual(queue.map(m => m.href), ["/matches/C"]);
});

test("uncoded queue rows drop known live pairs while retaining namesakes with different codes", () => {
  const today = "2026-12-22";
  const live = card("A");
  const item = { day: "today", iso: today, href: "/fixtures", sides: [...live.sides].reverse() };
  const namesake = { ...item, href: "/fixtures?match=2", sides: [{ name: "Kim", memCode: "X" }, live.sides[0]] };
  const alias = { ...item, sides: [{ name: "K. Kim", memCode: "K" }, live.sides[0]] };
  assert.deepEqual(upcomingQueue([item, alias, namesake], today, [live]).map(m => m.href), [namesake.href]);
});
