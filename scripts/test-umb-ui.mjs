import assert from "node:assert/strict";
import test from "node:test";
import {
  alignPlayers, findMatchTable, findMatchStream,
} from "../src/components/domain/umb/umb-match-identity.ts";
import {
  initialFeedState, reconcileFeed,
} from "../src/components/domain/umb/umb-live-board-model.ts";
import {
  hasFinalResult, nextMatchSync,
} from "../src/components/domain/umb/umb-live-match-model.ts";
import {
  parseScheduleParams, serializeScheduleParams, resultLabel,
} from "../src/components/domain/umb/umb-schedule-params.ts";
import { drawForGame } from "../src/components/domain/umb/umb-schedule-model.ts";
import { setProgress } from "../src/components/domain/umb/umb-match-presentation.ts";

const seeds = [{ playerNo: 10 }, { playerNo: 20 }];
const active = { matchNo: 42, tableNo: 3, status: "playing", players: [...seeds].reverse() };

test("a reused table or channel cannot override a conflicting positive match number", () => {
  const reused = { ...active, matchNo: 43 };
  assert.equal(findMatchTable([reused], 42, 3, seeds), null);
  assert.equal(findMatchStream([{ ...reused, broadNo: 8, liveId: "abc", official: true }],
    42, 3, "abc", 8), null);
});

test("an exact match outranks table fallback, and swapped scores follow the players", () => {
  const unknown = { ...active, matchNo: null };
  assert.equal(findMatchTable([unknown, active], 42, 3, seeds), active);
  assert.equal(findMatchTable([unknown], 42, 3, seeds), unknown);
  assert.equal(findMatchTable([unknown], 42, 3, [{ playerNo: 0 }]), null);
  assert.deepEqual(alignPlayers(seeds, active.players), seeds);
  assert.deepEqual(alignPlayers(seeds, [{ playerNo: 20 }, { playerNo: null }]),
    [{ playerNo: null }, { playerNo: 20 }]);
});

const initial = {
  reachable: true, fetchedAt: "2026-12-22T00:00:00Z", activeTournament: { gameNo: 7 },
  tables: [active], streams: [{ liveId: "abc" }],
  todayMatches: [{ matchNo: 42 }], scheduleMatches: [{ matchNo: 42 }],
};
const poll = (state, generation, payload, full = false) =>
  reconcileFeed(state, { generation, payload, full });

test("poll omissions preserve the draw, full empty arrays clear it", () => {
  const state = poll(initialFeedState(initial), 1, {});
  assert.deepEqual(state.feed, initial);
  const empty = poll(state, 2, { todayMatches: [], scheduleMatches: [], streams: [], tables: [] }, true);
  for (const key of ["todayMatches", "scheduleMatches", "streams", "tables"]) {
    assert.deepEqual(empty.feed[key], []);
  }
  assert.equal(empty.syncSchedule, false);
});

test("two consecutive empty polls retire active tables and trigger one schedule sync", () => {
  const before = initialFeedState(initial);
  const first = poll(before, 1, { tables: [] });
  assert.deepEqual(poll(before, 1, { tables: [] }), first);
  assert.deepEqual(first.feed.tables, [active]);
  assert.equal(first.syncSchedule, false);
  const second = poll(first, 2, { tables: [] });
  assert.deepEqual(second.feed.tables, []);
  assert.equal(second.syncSchedule, true);
  assert.equal(poll(second, 3, { tables: [] }).syncSchedule, false);
  const back = poll(first, 2, { tables: [active] });
  assert.deepEqual(poll(back, 3, { tables: [] }).feed.tables, [active]);
});

test("stale and duplicate generations cannot undo a newer response", () => {
  const next = poll(initialFeedState(initial), 4, { tables: [{ ...active, matchNo: 50 }] });
  assert.equal(next.syncSchedule, true);
  assert.equal(poll(next, 3, initial, true), next);
  assert.equal(poll(next, 4, initial, true), next);
});

test("a different tournament or no active tournament discards obsolete data immediately", () => {
  for (const activeTournament of [{ gameNo: 8 }, null]) {
    const state = poll(initialFeedState(initial), 1, { activeTournament });
    assert.deepEqual(state.feed.scheduleMatches, []);
    assert.deepEqual(state.feed.todayMatches, []);
    assert.deepEqual(state.feed.tables, []);
    assert.deepEqual(state.feed.streams, []);
    assert.equal(state.syncSchedule, true);
  }
});

test("reconcileFeed ignores older fetchedAt snapshots even at higher client generation", () => {
  const newer = poll(initialFeedState({ ...initial, fetchedAt: "2026-12-21T10:00:00Z" }), 1, {
    fetchedAt: "2026-12-21T10:02:00Z",
    activeTournament: { gameNo: 8 },
    tables: [],
  });
  const staleFull = reconcileFeed(newer, {
    generation: 2,
    full: true,
    payload: {
      reachable: true,
      fetchedAt: "2026-12-21T10:01:00Z",
      activeTournament: { gameNo: 7 },
      tables: [active],
    },
  });
  assert.equal(staleFull.feed.activeTournament?.gameNo, 8);
  assert.deepEqual(staleFull.feed.tables, []);
  assert.equal(staleFull.syncSchedule, false);
});

test("unreachable polls retain last good data without declaring the match over", () => {
  const failed = poll(initialFeedState(initial), 1, { reachable: false, tables: [], activeTournament: null });
  assert.deepEqual(failed.feed, { ...initial, reachable: false });
  assert.equal(failed.syncSchedule, false);
});

test("partial innings and a one-sided draw do not finalize a match", () => {
  const record = { sets: [{ innings: [{}] }], players: seeds };
  assert.equal(hasFinalResult(record.players), false);
  const results = (...labels) => labels.map(result => ({ result }));
  assert.equal(hasFinalResult(results("DRAW", "NONE")), false);
  assert.equal(hasFinalResult(results("DRAW", "DRAW")), true);
  assert.equal(hasFinalResult(results("LOSE", "WIN")), true);
});

test("a still-mounted match retries after disappearance, even after a refresh", () => {
  assert.equal(nextMatchSync(false, null, 40, false), "wait");
  assert.equal(nextMatchSync(true, active, 40, false), "wait");
  assert.equal(nextMatchSync(true, { ...active, players: [{ score: 40 }] }, 40, false), "check");
  assert.equal(nextMatchSync(true, { ...active, status: "scheduled" }, null, false), "check");
  assert.equal(nextMatchSync(true, null, null, false), "check");
  // A stale live response must not revoke an already confirmed result.
  for (const table of [null, active, null]) {
    assert.equal(nextMatchSync(true, table, null, true), "refresh");
  }
});

test("explicit all days survives serialization and reload, auto stays implicit", () => {
  const selection = parseScheduleParams(new URLSearchParams("day=all&country=VN&gameNo=7&view=players"), 1);
  const saved = new URLSearchParams(serializeScheduleParams(selection, 1));
  assert.equal(saved.get("day"), "all");
  assert.deepEqual(parseScheduleParams(saved, 1), selection);
  assert.equal(serializeScheduleParams(parseScheduleParams(new URLSearchParams(), 1), 1), "");
});

test("an unpublished result has no win, draw or loss label", () => {
  assert.deepEqual(["WIN", "DRAW", "LOSE", "NONE"].map(resultLabel), ["W", "D", "L", "—"]);
});

test("each set carries a blank final turn forward without counting an extra turn", () => {
  const turns = [
    { players: [{ addScore: 2, sumScore: 2 }, { addScore: 4, sumScore: 4 }] },
    { players: [{ addScore: 3, sumScore: 5 }, { addScore: 0, sumScore: 0 }] },
  ];
  const side1 = setProgress(turns, 1);
  assert.deepEqual(side1.values, [4, 4]);
  assert.deepEqual(side1.runs, [4, 0]);
  assert.deepEqual(side1.cells, [{ addScore: 4, sumScore: 4 }, null]);
  assert.equal(side1.turns, 1);
  assert.equal(side1.scoring, 1);
  assert.equal(side1.pct, 100);
  assert.equal(side1.score, 4);
  assert.equal(side1.highRun, 4);
  assert.equal(side1.average, 4);

  const side0 = setProgress(turns, 0);
  assert.deepEqual(side0.values, [2, 5]);
  assert.deepEqual(side0.runs, [2, 3]);
  assert.equal(side0.turns, 2);
  assert.equal(side0.score, 5);
  assert.equal(side0.highRun, 3);
  assert.equal(side0.average, 2.5);
  assert.equal(setProgress([{ players: [{ addScore: 1, sumScore: 1 }] }], 0).score, 1);
});

test("tournament, rows and crossover links move as a unit, including an empty draw", () => {
  const draw = { selectedTournament: { gameNo: 7 }, matches: [{ gameNo: 7 }], pbaCodeByPlayerKey: { a: "A" } };
  assert.equal(drawForGame(7, draw), draw);
  assert.equal(drawForGame(8, draw), null);
  assert.equal(drawForGame(8, null), null);
  assert.equal(drawForGame(8, { ...draw, selectedTournament: { gameNo: 8 } }), null);
  const empty = { selectedTournament: { gameNo: 8 }, matches: [], pbaCodeByPlayerKey: {} };
  assert.equal(drawForGame(8, empty), empty);
});
