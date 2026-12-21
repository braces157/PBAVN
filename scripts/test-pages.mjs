import assert from "node:assert/strict";
import test from "node:test";
import { scalar, readQuery } from "../src/app/_lib/query.ts";
import { resolvePlayerSort } from "../src/app/teams/players/player-sort.ts";
import { groupHistory } from "../src/app/players/[memCode]/matches/history-model.ts";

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
  const match = (tourCode, round, won) => ({ tourCode, round, sides: [{ memCode: "A", won }] });
  const history = [match("1", "Final", false), match("1", "Semi-final", true), match("2", "Final", true)];
  const all = groupHistory(history, "A", "all");
  const wins = groupHistory(history, "A", "win");
  assert.deepEqual(wins.groups.map((g) => g.stage), all.groups.map((g) => g.stage));
  assert.deepEqual(wins.groups[0].stage, { label: "Runner-up", isChampion: false });
  assert.deepEqual(wins.groups[0].matches, [history[1]]);
  assert.equal(wins.groups[1].stage.isChampion, true);
  const losses = groupHistory(history, "A", "loss");
  assert.equal(losses.allGroupsCount, 2);
  assert.equal(losses.groups.length, 1);
  assert.equal(losses.visibleCount, 1);
});
