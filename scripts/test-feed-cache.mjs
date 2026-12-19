import assert from "node:assert/strict";
import { test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { loadFeed, loadTextFeed, useNeonFeed } from "../src/lib/feed-cache.ts";

// No live credentials or database required in CI.
process.env.NEON_LINK = "postgresql://mock:mock@ep-test.us-east-2.aws.neon.tech/mock";
delete process.env.PBA_OFFLINE;

const rows = new Map();
let calls = 0;
neonConfig.fetchFunction = async (_url, options) => {
  calls++;
  const { query, params } = JSON.parse(options.body);
  const [key, source, payload, fetchedAt, expiresAt] = params;
  const previous = rows.get(key);
  assert.match(key, /^[a-f0-9]{64}$/);
  if (query.includes("INSERT INTO")) {
    if (!previous || previous.fetchedAt < fetchedAt) rows.set(key, { source, payload, fetchedAt, expiresAt });
    return Response.json({ fields: [], rows: [] });
  }
  return Response.json({
    fields: [{ name: "payload", dataTypeID: 25 }, { name: "fetched_at", dataTypeID: 1184 }],
    rows: previous && Date.parse(previous.expiresAt) > Date.now()
      ? [[previous.payload, previous.fetchedAt.replace("T", " ").replace("Z", "+00")]] : [],
  });
};

test("only configured, non-live feeds use Neon", () => {
  assert.equal(useNeonFeed(300), true);
  for (const seconds of [0, 10, 15, 30, 60, 120]) assert.equal(useNeonFeed(seconds), false);
  process.env.PBA_OFFLINE = "1";
  assert.equal(useNeonFeed(900), false);
  delete process.env.PBA_OFFLINE;
  process.env.NEXT_PHASE = "phase-production-build";
  assert.equal(useNeonFeed(900), false);
  delete process.env.NEXT_PHASE;
  const saved = process.env.NEON_LINK;
  delete process.env.NEON_LINK;
  assert.equal(useNeonFeed(900), false);
  process.env.NEON_LINK = saved;
});

test("a second read preserves the original age, isolates sources and refreshes expired data", async () => {
  let reads = 0;
  const load = async () => ({ names: ["Việt Nam"], seq: ++reads });
  const first = await loadFeed("pba", "rank\0a", 900, load);
  assert.equal(rows.size, 1);
  const row = [...rows.values()][0];
  row.fetchedAt = new Date(first.fetchedAt - 10000).toISOString();
  const hit = await loadFeed("pba", "rank\0a", 900, load);
  assert.deepEqual(hit.value, first.value);
  assert.equal(hit.fetchedAt, first.fetchedAt - 10000);
  assert.equal((await loadFeed("umb", "rank\0a", 900, load)).value.seq, 2);
  row.expiresAt = new Date(0).toISOString();
  assert.equal((await loadFeed("pba", "rank\0a", 900, load)).value.seq, 3);
});

test("malformed data never persists, a retry succeeds and live reads bypass Neon", async () => {
  const before = rows.size;
  const read = load => loadTextFeed("pba", "retry", 300, "json", load);
  await assert.rejects(read(async () => "<html>error</html>"), SyntaxError);
  assert.equal(rows.size, before);
  assert.deepEqual((await read(async () => "[1]")).parsed, [1]);
  assert.deepEqual((await read(async () => assert.fail("cache miss"))).parsed, [1]);
  assert.equal(rows.size, before + 1);
  const beforeLive = calls;
  assert.deepEqual((await loadTextFeed("pba", "retry", 10, "json", async () => "[2]")).parsed, [2]);
  assert.equal((await loadTextFeed(null, "retry", 900, "optional-json", async () => "")).parsed, undefined);
  assert.equal(calls, beforeLive);
});

test("a slow earlier request cannot overwrite a later refresh", async () => {
  const started = Promise.withResolvers();
  const slow = Promise.withResolvers();
  const first = loadFeed("umb", "overlap", 900, () => {
    started.resolve();
    return slow.promise;
  });
  await started.promise;
  await new Promise(resolve => setTimeout(resolve, 5));
  await loadFeed("umb", "overlap", 900, async () => "new");
  slow.resolve("old");
  await first;
  const cached = await loadFeed("umb", "overlap", 900, async () => assert.fail("cache miss"));
  assert.equal(cached.value, "new");
});

test("the same stored feed honors shorter caller TTLs and preserves the original age", async () => {
  const read = (seconds, load) => loadFeed("pba", "ttl-shared", seconds, load);
  await read(1800, async () => 1);
  const row = [...rows.values()].at(-1);
  row.fetchedAt = new Date(Date.now() - 600000).toISOString();
  assert.equal((await read(900, assert.fail)).value, 1);
  assert.equal((await read(300, async () => 2)).value, 2);
  assert.equal((await read(1800, assert.fail)).value, 2);
});

test("a failed deferred write leaves Neon reads available", async () => {
  const original = neonConfig.fetchFunction;
  const tasks = [];
  const feed = await loadFeed("pba", "deferred", 900, async () => "ok", job => tasks.push(job));
  assert.equal(feed.value, "ok");
  assert.equal(tasks.length, 1);
  neonConfig.fetchFunction = async () => { throw Error("write timeout"); };
  try { await tasks[0](); } finally { neonConfig.fetchFunction = original; }
  assert.equal(useNeonFeed(900), true);
  assert.equal((await loadFeed("umb", "overlap", 900, assert.fail)).value, "new");
});

test("database outage falls back once and avoids repeated attempts during cooldown", async () => {
  const started = Promise.withResolvers();
  const source = Promise.withResolvers();
  const pending = loadFeed("umb", "slow-source", 900, () => {
    started.resolve();
    return source.promise;
  });
  await started.promise;

  const before = calls;
  neonConfig.fetchFunction = async () => { calls++; throw Error("unavailable"); };
  let reads = 0;
  const result = await loadFeed("pba", "outage", 300, async () => ++reads);
  assert.equal(result.value, 1);
  assert.equal(calls, before + 1);
  assert.equal(useNeonFeed(300), false);

  source.resolve("fresh data");
  assert.equal((await pending).value, "fresh data");
  assert.equal(calls, before + 1, "a pending refresh must skip its write during cooldown");
});

test("retention drains multiple batches and signals remaining backlog", async t => {
  const { pruneFeeds } = await import("../src/lib/feed-cache.ts");
  const original = neonConfig.fetchFunction;
  t.after(() => { neonConfig.fetchFunction = original; });
  let counts = [500, 3];
  neonConfig.fetchFunction = async (_, opts) => JSON.parse(opts.body).query.includes("SELECT EXISTS")
    ? Response.json({ fields: [{ name: "backlog", dataTypeID: 16 }], rows: [["t"]] })
    : Response.json({ fields: [{ name: "total", dataTypeID: 23 }], rows: [[String(counts.shift() ?? 500)]] });
  assert.deepEqual(await pruneFeeds(), { status: "completed", deleted: 503 });
  assert.deepEqual(await pruneFeeds(), { status: "retry", deleted: 3000 });
});
