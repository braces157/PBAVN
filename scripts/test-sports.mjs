import { test } from "node:test";
import assert from "node:assert/strict";
import { neonConfig } from "@neondatabase/serverless";
import { sportsRows } from "../src/lib/pba/sports-store.ts";

process.env.NEON_LINK = "postgresql://mock:mock@ep-test.us-east-2.aws.neon.tech/mock";
delete process.env.PBA_OFFLINE;
const originalFetch = neonConfig.fetchFunction;
test.afterEach(() => { neonConfig.fetchFunction = originalFetch; });
const scope = { season: "2026", league: "PBA1", metric: "prize" };

test("overlapping standings requests load once and isolate leagues", async () => {
  let sources = 0, writes = 0;
  neonConfig.fetchFunction = async (_, opts) => {
    const { queries } = JSON.parse(opts.body);
    if (queries) {
      writes++;
      return Response.json({ results: queries.map((_, i) => i === 2
        ? { rows: [["1"]], fields: [{ name: "position", dataTypeID: 23 }] }
        : { rows: [], fields: [] }) });
    }
    return Response.json({ rows: [], fields: [] });
  };
  const load = async () => [{ MemCode: "P" + ++sources, Rank: 1 }];
  const read = () => sportsRows("rankings", scope, 900, load);
  const [a, b] = await Promise.all([read(), read()]);
  assert.deepEqual(a, b);
  await sportsRows("rankings", {metric:"prize", league:"PBA1", season:"2026"},900,load);
  assert.equal(sources,1);
  await sportsRows("rankings", {...scope,league:"LPBA1"},900,load);
  assert.equal(sources,2);
  assert.equal(writes,2);
});

test("incomplete, live and empty results never replace a completed day", async () => {
  let writes = 0;
  neonConfig.fetchFunction = async (_, opts) => {
    if (JSON.parse(opts.body).queries) writes++;
    return Response.json({ rows: [], fields: [] });
  };
  const day = { day: "2026-12-12", event: "tour1" };
  const read = load => sportsRows("matches", day, 86400, load);
  await assert.rejects(read(async () => { throw Error("incomplete"); }), /incomplete/);
  assert.deepEqual(await read(async () => []), []);
  const live = { key: "a", state: "live", home: "A", away: "B" };
  assert.deepEqual(await read(async () => [live]), [live]);
  assert.equal(writes, 0);
});

test("fresh historical results bypass the source and live requests bypass Neon", async () => {
  const match = { key: "m1", state: "final", home: "A", away: "B" };
  let calls = 0;
  neonConfig.fetchFunction = async () => {
    calls++;
    return Response.json({
      fields: [{ name: "data", dataTypeID: 3802 }, { name: "fetched_at", dataTypeID: 1184 }],
      rows: [[JSON.stringify(match), new Date().toISOString().replace("T", " ").replace("Z", "+00")]],
    });
  };
  const day = { day: "2026-12-12", event: "tour2" };
  const rows = await sportsRows("matches", day, 86400, async () => assert.fail("unexpected feed request"));
  assert.deepEqual(rows, [match]);
  assert.deepEqual(await sportsRows("matches", day, 60, async () => []), []);
  assert.equal(calls, 1);
});

test("a Neon read failure retains the upstream result", async () => {
  neonConfig.fetchFunction = async () => { throw Error("offline"); };
  const rows = await sportsRows("tournaments", {season:"2026"},1800,async () => [{SEQ:"tour1"}]);
  assert.equal(rows[0].SEQ,"tour1");
});
