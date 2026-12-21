import assert from "node:assert/strict";
import test from "node:test";
import {
  filterRows, readTableState, rowDisplay, sortRows, tableUrl, toggleSort,
} from "../src/components/ui/table-model.ts";
import {
  initialBracketView, sectionColumn, traceSection, visibleRounds,
} from "../src/components/domain/bracket-view-model.ts";
import {
  clampInning, getInningShotDetail, progressionModel,
} from "../src/components/domain/match/progression-model.ts";
import {
  loadSearchIndex, searchPlayers, searchUmbPlayers,
} from "../src/components/ui/search-index-client.ts";

const score = { id: "score", numeric: true };
const rows = [
  { key: "a", cells: { score: "100%" }, sortValues: { score: 0 }, nationCode: "kr" },
  { key: "b", cells: { score: "1%" }, sortValues: { score: 10 }, searchText: "Đặng", nationCode: "vn" },
  { key: "c", cells: { score: "5%" }, sortValues: { score: 10 }, dividerBefore: { label: "Cut" } },
];
const payload = { rows, columns: [score, { id: "name" }], ranks: { c: 15 } };
const state = { query: "", nation: "", sort: null };

test("table sorting uses numeric overrides including zero, preserves ties and leaves the input intact", () => {
  const desc = toggleSort(null, score);
  assert.deepEqual(sortRows(rows, desc).map(r => r.key), ["b", "c", "a"]);
  assert.deepEqual(sortRows(rows, toggleSort(desc, score)).map(r => r.key), ["a", "b", "c"]);
  assert.deepEqual(rows.map(r => r.key), ["a", "b", "c"]);
  assert.deepEqual(filterRows(rows, "dang", "VN"), [rows[1]]);
});

test("cutlines require unfiltered default order and ranks can survive reordering", () => {
  const row = rows[2];
  assert.deepEqual(rowDisplay(row, 0, payload, state), { rankNumber: 15, divider: row.dividerBefore });
  for (const change of [{ query: "Kim" }, { nation: "KR" }]) {
    assert.deepEqual(rowDisplay(row, 0, payload, { ...state, ...change }), { rankNumber: 15, divider: undefined });
  }
  const sorted = { ...state, sort: toggleSort(null, score) };
  assert.deepEqual(rowDisplay(row, 0, payload, sorted), { rankNumber: 1, divider: undefined });
  assert.equal(rowDisplay(row, 0, { ...payload, preserveRanks: true }, sorted).rankNumber, 15);
  assert.equal(rowDisplay(row, 0, { ...payload, initialSort: sorted.sort }, sorted).divider, row.dividerBefore);
});

test("table URL state round-trips, validates columns, and preserves unrelated params and fragments", () => {
  const url = new URL("https://example.org/rankings?season=24&nation=vn&sort=score&dir=bad#list");
  const parsed = readTableState(url.search, payload);
  assert.deepEqual(parsed, { query: "", nation: "VN", sort: { id: "score", direction: "desc" } });
  const next = { ...parsed, query: "김 & Lee" };
  const saved = new URL(tableUrl(url, next), url);
  assert.deepEqual(readTableState(saved.search, payload), next);
  const seeded = { ...payload, initialSort: parsed.sort };
  assert.deepEqual(readTableState("?sort=unknown", seeded).sort, parsed.sort);
  assert.equal(tableUrl(saved, { ...state, sort: parsed.sort }, seeded.initialSort), "/rankings?season=24#list");
});

const nodes = n => Array.from({ length: n }, (_, slot) => ({ slot, match: null, sides: [] }));
const quarter = { id: "q3", startSlot: 32, slotCount: 16, rounds: [128, 64, 32] };
const draw = {
  drawSize: 128, rounds: [256, 128, 64, 32],
  sections: [quarter, { id: "finals", rounds: [16, 8, 4, 2] }],
  byRound: { 256: [{ match: {} }], 128: nodes(64), 64: nodes(32), 32: nodes(16) },
  progress: [{ bracketSize: 256, playedCount: 1 }, { bracketSize: 128, playedCount: 0 }],
};

test("bracket columns halve the slot range and double spacing even in compact mode", () => {
  assert.deepEqual(sectionColumn(draw, quarter, 0).nodes, draw.byRound[128].slice(32, 48));
  assert.deepEqual(sectionColumn(draw, quarter, 2, true), { nodes: draw.byRound[32].slice(8, 12), slotPx: 352 });
  assert.equal(sectionColumn(draw, quarter, 1).slotPx, 228);
});

test("played preliminaries open in list mode and empty rounds stay out of all matches", () => {
  assert.deepEqual(initialBracketView(draw, false), { viewMode: "list", listRound: 256 });
  assert.deepEqual(initialBracketView(draw, true), { viewMode: "list", listRound: "all" });
  assert.deepEqual(visibleRounds(draw, "all"), [256]);
  assert.deepEqual(visibleRounds(draw, 128), [128]);
  const started = { ...draw, progress: [...draw.progress, { bracketSize: 64, playedCount: 1 }] };
  assert.equal(initialBracketView(started, false).viewMode, "tree");
});

test("tracing prefers finals only when the draw has that section and the player reached it", () => {
  const hit = { sectionId: "q3", nodeIds: ["128-32", "16-4"] };
  assert.equal(traceSection(draw, hit), "finals");
  assert.equal(traceSection({ ...draw, sections: [quarter] }, hit), "q3");
  assert.equal(traceSection(draw, { sectionId: "round:256", nodeIds: ["256-0"] }), "round:256");
});

test("progression steps hold the previous value until the inning and allow target overshoot", () => {
  const values = [2, 4];
  const model = progressionModel([{ name: "A", values }], 3, 1);
  assert.equal(model.totalInnings, 2);
  assert.equal(model.ceiling, 4);
  assert.equal(model.showDistinctTarget, true);
  assert.equal(model.stepPath(values), "M 8.0 150.0 L 298.0 150.0 L 298.0 82.0 L 588.0 82.0 L 588.0 14.0");
  assert.equal(model.stepPath([]), "");
});

test("one- and two-point shot counts agree with the run, even for uneven series", () => {
  const line = { name: "A", values: [2, 7], twoPoints: [0, 2] };
  assert.deepEqual(getInningShotDetail(line, 1), { prev: 2, val: 7, run: 5, ones: 1, banks: 2, shots: [1, 2, 2] });
  assert.equal(getInningShotDetail(line, 3).run, 0);
  assert.equal(progressionModel([line], 7, 2).hasBankShots, true);
});

test("inspection clamps to a shorter set and empty series have no chart", () => {
  assert.equal(clampInning(11, 3), 3);
  assert.equal(clampInning(1, 0), null);
  assert.equal(clampInning(null, 3), null);
  assert.equal(progressionModel([], null, 0), null);
  assert.equal(progressionModel([{ name: "A", values: [] }], 10, 7), null);
});

test("shared search applies circuit and rank boosts, limits, Hangul and Latin thresholds", () => {
  const player = { e: "Kim", k: "김", l: "PBA1" };
  const index = [{ ...player, c: "A", l: "PBA3" }, { ...player, c: "B", r: 12 }, { ...player, c: "C", r: 1 }];
  assert.deepEqual(searchPlayers(index, "k"), []);
  assert.deepEqual(searchPlayers(index, "김", 2).map(p => p.c), ["C", "B"]);
  assert.deepEqual(searchPlayers(index, "KIM").map(p => p.c), ["C", "B", "A"]);
  const umb = { nameEn: "Kim", nameKo: "김", nick: "", matches: 2 };
  const players = [{ ...umb, id: 1 }, { ...umb, id: 2, matches: 20 }];
  assert.deepEqual(searchUmbPlayers(players, "kim", 1), [players[1]]);
});

test("search consumers share one request and a transient failure can be retried", async t => {
  const index = { rows: [{ c: "A" }], umbPlayers: [{ id: 1 }] };
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => ++calls === 1 ? new Response(null, { status: 503 }) : Response.json(index));
  await assert.rejects(loadSearchIndex(), /unavailable/);
  const pending = loadSearchIndex();
  assert.equal(loadSearchIndex(), pending);
  assert.deepEqual(await pending, { rows: index.rows, umbRows: index.umbPlayers });
  assert.equal(calls, 2);
});
