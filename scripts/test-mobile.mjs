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
  assert.equal(final?.to,"score?id=99929&a=M0022049&b=M0024073");
  const result = await get(final.to);
  assert.deepEqual(result.hero.map(p => p.score),["4","2"]);
  assert.deepEqual(result.hero.map(p => p.player),["pba:M0022049","pba:M0024073"]);
  assert.ok(result.sections.some(s => s.kind === "innings"));
  const set = await get(result.sections[0].rows[0].to);
  assert.ok(set.sections.some(s => s.title === "Set 1 · Innings"));
  const schedule = await get("world-schedule?id=221&country=VIE");
  assert.equal(schedule.sections[0].title,"Final");
  assert.ok(schedule.sections.length && schedule.sections.every(s => s.rows.every(r=>r.sides.some(p=>p.nation==="VIE"))));
  const teamDay = await get("schedule?day=2026-11-06&league=TLG");
  assert.ok(teamDay.sections.flatMap(s=>s.rows).some(r=>r.to?.includes("round=94")));
  const day = await get("schedule?day=2026-12-12");
  const winner = day.sections.flatMap(s=>s.rows).find(r=>r.result?.href==="/matches/99929");
  assert.equal(winner.result.circuit,"LPBA1");
  assert.equal(winner.sides[0].score,"4");
  assert.ok(winner.sides[0].average>0);
  const world = await get("world-score?id=24003&game=221");
  assert.deepEqual(world.hero.map(p => p.score),["50","47"]);
  assert.ok(world.sections.some(s => s.kind === "innings"));
  const fixtures = await get("teams?season=2026&round=94&view=fixtures");
  const times = fixtures.sections[0].rows.map(r => r.at);
  assert.deepEqual(times,[...times].sort());
  const detail = await get(fixtures.sections[0].rows[0].to);
  assert.ok(detail.sections.some(s => s.title === "Games"));
  assert.ok(detail.sections.find(s=>s.title.endsWith("Players")).rows.some(r=>r.player));
  const history = await get("athlete?id=M0022049&season=2026&view=history");
  assert.ok(history.sections[0].rows.some(r=>r.to?.startsWith("score?id=99929")));
  const athlete = await get("athlete?id=M0017113&season=2026");
  const stops = athlete.sections.find(s=>s.title==="Tour results");
  assert.ok(stops?.rows.length && stops.rows.every(r => r.subtitle !== "0 W · 0 L"));
  const article = await get("article?id=pres202612101625490");
  assert.match(article.image,/^\/api\/photo\?src=.*&w=1200$/);
  assert.ok(!article.image.includes("&amp;"));
}
console.log("Mobile contract checks passed.");
