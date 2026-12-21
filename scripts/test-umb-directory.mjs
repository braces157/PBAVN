import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

// Resolve the app alias used by umb-format when running outside Next.js.
const formatUrl = new URL("../src/lib/format.ts", import.meta.url);
register("data:text/javascript," + encodeURIComponent(`
  export function resolve(specifier, context, next) {
    return next(specifier === "@/lib/format" ? ${JSON.stringify(formatUrl.href)} : specifier, context);
  }
`));

const {
  decodeDirectoryPlayer,
  directoryOptions,
  directoryResults,
  paginate,
  parseUrlParams,
} = await import("../src/components/domain/umb/umb-directory-model.ts");
const {
  buildStages,
  groupStageMatches,
  tournamentOptions,
  tournamentResults,
} = await import("../src/components/domain/umb/umb-tournament-model.ts");

const tuple = [17, "Trần Quyết", "쩐", "VIE", "cf:17.jpg", 30, 20, 8, 2, 1.4, 12, 6, 3, 500, "A17"];
const player = decodeDirectoryPlayer(tuple);
const defaults = { country: "ALL", query: "", pbaOnly: false, sortKey: "rank", sortDir: "asc" };
const ids = (players, filters) =>
  directoryResults(players, { ...defaults, ...filters }).map((p) => p.playerNo);

test("directory tuples decode every field including a packed photo and missing stats", () => {
  assert.deepEqual(player, {
    playerNo: 17, nameEn: "Trần Quyết", nameKo: "쩐", nationality: "VIE",
    photoUrl: "https://d10vbuomtgnp40.cloudfront.net/players/17.jpg",
    matches: 30, wins: 20, losses: 8, draws: 2, average: 1.4, bestHighRun: 12,
    eventsCount: 6, worldRank: 3, worldPoints: 500, pbaMemCode: "A17",
  });
  const missing = decodeDirectoryPlayer([1, "", "", "", null, 0, 0, 0, 0, null, 0, 0, null, null, null]);
  for (const key of ["photoUrl", "average", "worldRank", "worldPoints", "pbaMemCode"]) {
    assert.equal(missing[key], null);
  }
});

test("directory URL filters normalize country, query, sort defaults and crossover", () => {
  assert.deepEqual(parseUrlParams(new URLSearchParams("country=vie&q=+Tran+&sort=AVG&crossover=true")), {
    country: "VN", query: "Tran", sortKey: "avg", sortDir: "desc", pbaOnly: true,
  });
  assert.deepEqual(parseUrlParams(new URLSearchParams("country=invalid&sort=other")), defaults);
});

test("directory counts and filters combine country aliases, crossover and folded search tokens", () => {
  const players = [
    player,
    { ...player, playerNo: 21, nationality: "VN", pbaMemCode: null },
    { ...player, playerNo: 32, nationality: "KOR", nameEn: "Kim", nameKo: "김" },
  ];
  const { allCountries, crossoverCount } = directoryOptions(players);
  assert.deepEqual(allCountries, [["VN", 2], ["KR", 1]]);
  assert.equal(crossoverCount, 2);
  assert.deepEqual(ids(players, { country: "VN", query: "quyet VIETNAM tran", pbaOnly: true }), [17]);
  assert.deepEqual(ids(players, { query: "쩐 21" }), [21]);
  assert.deepEqual(ids(players, { country: "VN", query: "Kim" }), []);
});

test("pagination clamps both bounds, including empty and partial pages", () => {
  const rows = Array.from({ length: 121 }, (_, index) => index);
  assert.deepEqual(paginate([], 3, 60), { page: 1, pageCount: 1, start: 0, visible: [] });
  assert.deepEqual(paginate(rows, 8, 60), { page: 3, pageCount: 3, start: 120, visible: [120] });
  assert.deepEqual(paginate(rows, 0, 60).visible, rows.slice(0, 60));
  assert.equal(paginate(rows.slice(0, 100), 1, 100).pageCount, 1);
});

const stats = [
  { ...player, playerNo: 1, average: null, worldRank: null },
  { ...player, playerNo: 2, average: 0.5, worldRank: 8 },
  { ...player, playerNo: 3, average: 1.5, worldRank: 2 },
  { ...player, playerNo: 4, average: 0, worldRank: 9 },
];

test("average sorting keeps zero and places missing averages last in both directions", () => {
  assert.deepEqual(ids(stats, { sortKey: "avg", sortDir: "desc" }), [3, 2, 4, 1]);
  assert.deepEqual(ids(stats, { sortKey: "avg", sortDir: "asc" }), [4, 2, 3, 1]);
});

test("rank sorting puts unranked players last in both directions", () => {
  assert.deepEqual(ids(stats, { sortDir: "asc" }), [3, 2, 4, 1]);
  assert.deepEqual(ids(stats, { sortDir: "desc" }), [4, 2, 3, 1]);
});

test("ties use average for rank, then matches, display name and a stable player number", () => {
  const tied = [
    { ...player, playerNo: 8, nameEn: "Ben" },
    { ...player, playerNo: 6, nameEn: "Ben" },
    { ...player, playerNo: 5, nameEn: "Ana" },
    { ...player, playerNo: 4, matches: 35 },
    { ...player, playerNo: 2, average: 2 },
    { ...player, playerNo: 9, average: null },
  ];
  assert.deepEqual(ids(tied, {}), [2, 4, 5, 6, 8, 9]);
  assert.equal(ids(tied, { sortDir: "desc" }).at(-1), 9);
  for (const sortKey of ["rank", "avg", "wins", "matches", "hr"]) {
    for (const sortDir of ["asc", "desc"]) {
      const filters = { sortKey, sortDir };
      assert.deepEqual(ids(tied, filters), ids([...tied].reverse(), filters));
    }
  }
});

const match = (matchNo, stageName, overrides = {}) => ({
  matchNo, stageName, stageType: "", groupName: "", tableNo: 1,
  kickoffIso: "2026-01-01T09:00:00Z", replayNo: 0, highlightNo: 0,
  players: [player], ...overrides,
});
const all = { selectedStage: "ALL", country: "ALL", query: "", vodOnly: false };

test("stage aliases merge in final-first order, with chronological, table and match tie-breaks", () => {
  const stages = buildStages([
    match(1, "Q"), match(2, "R32"), match(3, "SF", { tableNo: 2 }),
    match(5, "FINAL-4"), match(4, "SF"), match(6, "Final"),
    match(7, "SF", { kickoffIso: "2026-01-01T08:00:00Z" }),
  ]);
  assert.deepEqual(stages.map((s) => s.key), ["FINAL", "SF", "L32", "QUAL"]);
  assert.deepEqual(stages[1].matches.map((m) => m.matchNo), [7, 4, 5, 3]);
});

test("only multi-group L32 and earlier rounds split into numerically ordered groups", () => {
  const [stage] = buildStages(["10", " 2 ", "", "2"].map((groupName, i) => match(i, "L32", { groupName })));
  const groups = groupStageMatches(stage);
  assert.deepEqual(groups.map((g) => g.label), ["Group 2", "Group 10", "Group Other"]);
  assert.deepEqual(groups[0].matches.map((m) => m.matchNo), [1, 3]);
  assert.deepEqual(groupStageMatches({ ...stage, order: 4 }), [{ label: null, matches: stage.matches }]);
  assert.equal(groupStageMatches({ ...stage, matches: groups[0].matches })[0].label, null);
});

test("country and VOD counts count each match once, ignore TBD and combine with search and stage", () => {
  const korean = { ...player, playerNo: 2, nationality: "KOR", nameEn: "Kim" };
  const matches = [
    match(1, "SF", { players: [player, { ...player, nationality: "VN" }], replayNo: 1, highlightNo: 2 }),
    match(2, "Q", { players: [korean, player], highlightNo: 3 }),
    match(3, "Q", { players: [korean, { ...player, isTbd: true }], replayNo: 4 }),
    match(4, "Q", { players: [korean, player] }),
  ];
  const { countryCounts, vodCount } = tournamentOptions(matches);
  assert.deepEqual([...countryCounts], [["VN", 3], ["KR", 3]]);
  assert.equal(vodCount, 3);
  const result = tournamentResults(buildStages(matches), {
    selectedStage: "QUAL", country: "VN", query: "Kim tran", vodOnly: true,
  });
  assert.equal(result.totalShown, 1);
  assert.deepEqual(result.renderedStages.map((s) => s.matches.map((m) => m.matchNo)), [[2]]);
});

test("only the collapsed unfiltered view caps at 48, even mid-stage, without changing counts", () => {
  const matches = Array.from({ length: 51 }, (_, i) => match(i, i ? "Q" : "F", { replayNo: 1 }));
  const stages = buildStages(matches);
  const capped = tournamentResults(stages, { ...all, query: "  " });
  assert.equal(capped.totalShown, 51);
  assert.equal(capped.renderedCount, 48);
  assert.deepEqual(capped.renderedStages.map((s) => s.matches.length), [1, 47]);
  assert.equal(capped.renderedStages[1].matches.at(-1).matchNo, 47);
  assert.equal(tournamentResults(stages, all, true).renderedCount, 51);
  for (const filter of [{ country: "VN" }, { query: "tran" }, { vodOnly: true }, { selectedStage: "QUAL" }]) {
    const result = tournamentResults(stages, { ...all, ...filter });
    assert.equal(result.renderedCount, filter.selectedStage ? 50 : 51);
  }
  assert.equal(tournamentResults(buildStages(matches.slice(0, 48)), all).renderedCount, 48);
});
