import assert from "node:assert/strict";
import test from "node:test";
import { scalar, readQuery } from "../src/app/_lib/query.ts";
import { resolvePlayerSort } from "../src/app/teams/players/player-sort.ts";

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
