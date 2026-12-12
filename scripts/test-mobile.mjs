// Contract checks against a running Next.js instance. Use public, completed fixtures to exercise both scoring feeds.
import { strict as assert } from "node:assert";
const base = process.env.PBA_TEST_ORIGIN || "http://127.0.0.1:3100";
const get = async (path, status = 200) => {
  const res = await fetch(base + "/api/mobile/" + path, { signal:AbortSignal.timeout(60_000) });
  assert.equal(res.status,status,path);
  const data = await res.json();
  if (status !== 200) return data;
  assert.ok(data.title && Array.isArray(data.sections),path);
  for (const group of data.sections) {
    assert.ok(group.title && group.rows.length,path);
    for (const row of group.rows) {
      assert.equal(typeof row.title, "string", path);
      if (row.sides) assert.equal(row.sides.length, 2, path);
    }
  }
  console.log(path, data.sections.reduce((n,s) => n+s.rows.length,0), "rows");
  return data;
};
await get("unknown",404);
await get("compare?a=M0017113&b=M0017113",400);
await get("score",400);
const calendar = await get("calendar?league=LPBA1&season=2026");
assert.ok(calendar.sections.some(group => group.rows.some(row => row.to === "event?id=tour2026051309394944")));
const about = await get("about?view=sources");
assert.ok(about.sections.length >= 3);
if (process.env.PBA_OFFLINE !== "1") {
  for (const path of ["rankings?league=LPBA1","teams","records?view=honour","athlete?id=M0017113",
    "world-player?id=299","compare?a=M0017113&b=M0017111","news","calendar?league=UMB"]) {
    assert.ok((await get(path)).sections.length,path);
  }
  const event = await get("event?id=tour2026051309394944");
  const final = event.sections.find(s => s.title === "Final")?.rows[0];
  assert.equal(final?.to,"score?id=99929");
  const result = await get(final.to);
  assert.deepEqual(result.hero.map(p => p.score),["4","2"]);
  assert.ok(result.sections.some(s => s.kind === "innings"));
  const world = await get("world-score?id=24003&game=221");
  assert.deepEqual(world.hero.map(p => p.score),["50","47"]);
  assert.ok(world.sections.some(s => s.kind === "innings"));
  const fixtures = await get("teams?season=2026&round=94&view=fixtures");
  const detail = await get(fixtures.sections[0].rows[0].to);
  assert.ok(detail.sections.some(s => s.title === "Games"));
}
console.log("Mobile contract checks passed.");
