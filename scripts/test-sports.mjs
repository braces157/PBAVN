import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import https from "node:https";
import { createRequire } from "node:module";
import { compileFunction } from "node:vm";
import ts from "typescript";
import { neonConfig } from "@neondatabase/serverless";
import * as neon from "../src/lib/neon.ts";
import { completeHistory, playerStore } from "../src/lib/pba/player-store.ts";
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

test("failed renewals recover through the regular feed without publishing stale data", async () => {
  let writes = 0;
  neonConfig.fetchFunction = async (_, opts) => {
    if (JSON.parse(opts.body).queries) writes++;
    return Response.json({ rows: [], fields: [] });
  };
  for (const [kind, slice, fallback, failure] of [
    ["rankings", { ...scope, season: "2025" }, { MemCode: "P1" }, []],
    ["tournaments", { season: "2025" }, { SEQ: "T1" }, null],
    ["teams", { season: "2025", league: "1", round: "0" }, { 팀코드: "1" }, [{}]],
  ]) {
    const attempts = [];
    const read = () => sportsRows(kind, slice, 900, async fresh => {
      attempts.push(fresh);
      if (!fresh) return [fallback];
      if (failure === null) throw Error("upstream unavailable");
      return failure;
    });
    assert.deepEqual(await Promise.all([read(), read()]), [[fallback], [fallback]]);
    assert.deepEqual(await read(), [fallback]);
    assert.deepEqual(attempts, [true, false, true, false]);
  }
  assert.equal(writes, 0);
});

test("a Neon read failure retains the upstream result", async () => {
  neonConfig.fetchFunction = async () => { throw Error("offline"); };
  const rows = await sportsRows("tournaments", {season:"2026"},1800,async () => [{SEQ:"tour1"}]);
  assert.equal(rows[0].SEQ,"tour1");
});

test("profile reads share a miss, keep seasons isolated and never reuse a partial result", async () => {
  const store = playerStore("profile");
  let calls = 0, writes = 0;
  neonConfig.fetchFunction = async (_, opts) => {
    const { query } = JSON.parse(opts.body);
    if (query.includes("INSERT")) {
      writes++;
      return Response.json({ rows: [["M1"]], fields: [{ name: "code", dataTypeID: 25 }] });
    }
    return Response.json({ rows: [], fields: [] });
  };
  const queue = [];
  const read = (season, ok = true) => store("M1", season, async fresh => {
    return { ok, season, version: ++calls, fresh };
  }, value => value.ok, job => queue.push(job));
  const [a, b] = await Promise.all([read("latest"), read("latest")]);
  assert.deepEqual(a, b);
  assert.equal(a.fresh, false);
  assert.equal(writes, 0);
  await queue.shift()();
  assert.equal((await read("latest")).fresh, true);
  assert.equal((await read("2024", false)).ok, false);
  assert.equal((await read("2024")).version, 4);
  await queue.shift()();
  assert.equal(writes, 2);
});

test("empty histories require a searchable player and a complete upstream response", () => {
  const empty = { searchTerm: "Kim", toursFailed: 0, partial: false, matches: [] };
  assert.equal(completeHistory(empty, "M1"), true);
  for (const patch of [{ searchTerm: null }, { partial: true }, { toursFailed: 1 },
    { matches: [{ sides: [{ memCode: "M2" }] }] }]) {
    assert.equal(completeHistory({ ...empty, ...patch }, "M1"), false);
  }
});

test("stale histories serve immediately, coalesce renewals and survive incomplete upstream data", async () => {
  const store = playerStore("history");
  const tasks = [];
  let writes = 0;
  neonConfig.fetchFunction = async (_, opts) => {
    if (JSON.parse(opts.body).query.includes("INSERT")) {
      writes++;
      return Response.json({ rows: [["M1"]], fields: [{ name: "code", dataTypeID: 25 }] });
    }
    assert.doesNotMatch(JSON.parse(opts.body).query, /fetched_at > now/);
    return Response.json({
      fields: [{ name: "data", dataTypeID: 3802 }, { name: "fetched_at", dataTypeID: 1184 }],
      rows: [['{"v":1}', new Date(Date.now() - 172800000).toISOString().replace("T", " ").replace("Z", "+00")]],
    });
  };
  let calls = 0;
  const read = () => store("M1", "2026:PBA1", async () => ({ v: ++calls === 1 ? 0 : 2 }),
    value => value.v > 0, fn => tasks.push(fn));
  assert.equal((await read()).v, 1);
  assert.equal((await read()).v, 1);
  assert.equal(calls, 0);
  assert.equal(tasks.length, 1);
  await tasks.shift()();
  assert.equal(writes, 0);
  assert.equal((await read()).v, 1);
  await tasks.shift()();
  assert.equal((await read()).v, 2);
  assert.equal(writes, 1);
});

test("profile database failure uses the regular feed without forcing a fresh download", async () => {
  neonConfig.fetchFunction = async () => { throw Error("offline"); };
  const store = playerStore("profile");
  assert.equal(await store("M1", "latest", async fresh => fresh, assert.fail, assert.fail), false);
});

test("scheduled renewal waits for the source, bypasses hot data and shares concurrent work", async () => {
  let loads = 0;
  const store = playerStore("profile");
  neonConfig.fetchFunction = async (_, opts) => Response.json(JSON.parse(opts.body).query.includes("INSERT")
    ? { rows: [["M1"]], fields: [{ name: "code", dataTypeID: 25 }] }
    : { rows: [], fields: [] });
  const read = force => store("M1", "latest", async fresh => ({ fresh, n: ++loads }), () => true, () => {}, force);
  assert.equal((await read(false)).fresh, false);
  const values = await Promise.all([read(true), read(true)]);
  assert.deepEqual(values, [{ fresh: true, n: 2 }, { fresh: true, n: 2 }]);
  assert.deepEqual(await read(false), values[0]);
});

test("a slow snapshot cannot undo a completed forced publication", async () => {
  const store = playerStore("profile");
  const gate = Promise.withResolvers();
  neonConfig.fetchFunction = async (_, opts) => {
    if (JSON.parse(opts.body).query.includes("INSERT")) {
      return Response.json({ rows: [["M1"]], fields: [{ name: "code", dataTypeID: 25 }] });
    }
    await gate.promise;
    return Response.json({
      fields: [{ name: "data", dataTypeID: 3802 }, { name: "fetched_at", dataTypeID: 1184 }],
      rows: [['{"v":1}', new Date(Date.now() - 30000).toISOString().replace("T", " ").replace("Z", "+00")]],
    });
  };
  const read = force => store("M1", "latest", async () => ({ v: 2 }), () => true, assert.fail, force);
  const slow = read(false);
  assert.equal((await read(true)).v, 2);
  gate.resolve();
  assert.equal((await slow).v, 2);
  assert.equal((await read(false)).v, 2);
});

test("forced warming rejects incomplete and unpublished snapshots", async () => {
  const store = playerStore("history");
  neonConfig.fetchFunction = async () => { throw Error("offline"); };
  const run = complete => store("M1", "latest", async () => ({}), () => complete, assert.fail, true);
  await assert.rejects(run(false), /Incomplete/);
  await assert.rejects(run(true));
});

test("superseded player publication does not trip the Neon outage circuit breaker", async () => {
  const store = playerStore("profile");
  let queries = 0;
  neonConfig.fetchFunction = async (_, opts) => {
    queries++;
    const sql = JSON.parse(opts.body).query;
    if (sql.includes("INSERT")) return Response.json({ rows: [], fields: [{ name: "code", dataTypeID: 25 }] });
    return Response.json({ rows: [], fields: [] });
  };
  await assert.rejects(
    store("M1", "latest", async () => ({ v: 1 }), () => true, assert.fail, true),
    /superseded/i,
  );
  const after = queries;
  await store("M2", "latest", async () => ({ v: 2 }), () => true, () => {}, false);
  assert.ok(queries > after);
});

test("a delayed cache-miss load yields to a forced player publication", async () => {
  const store = playerStore("profile");
  const started = Promise.withResolvers();
  const delayed = Promise.withResolvers();
  neonConfig.fetchFunction = async (_, opts) => Response.json(JSON.parse(opts.body).query.includes("INSERT")
    ? { rows: [["M1"]], fields: [{ name: "code", dataTypeID: 25 }] }
    : { rows: [], fields: [] });
  const read = force => store("M1", "latest", async fresh => {
    if (fresh) return { v: 2 };
    started.resolve();
    return delayed.promise;
  }, () => true, assert.fail, force);

  const slow = read(false);
  await started.promise;
  assert.deepEqual(await read(true), { v: 2 });
  delayed.resolve({ v: 1 });
  assert.deepEqual(await slow, { v: 2 });
  assert.deepEqual(await read(false), { v: 2 });
});

const liveFeed = (seconds, matches = []) => ({
  fetchedAt: new Date(seconds * 1000).toISOString(), matches, available: !!matches.length,
  reachable: true, lines: [], source: "test", origin: "tour-terminal",
});

test("live polling rejects stale scores even on a fresh poll or a superseded request", async t => {
  const client = await import("../src/lib/live-client.ts?ordering");
  const idle = client.seedLiveFeed(liveFeed(20));
  const delayed = Promise.withResolvers();
  const started = Promise.withResolvers();
  const replies = [liveFeed(10, [{}]), liveFeed(11, [{}]), delayed.promise, liveFeed(30)];
  t.mock.method(globalThis, "fetch", async () => {
    const next = replies.shift();
    if (next === delayed.promise) started.resolve();
    return Response.json(await next);
  });
  assert.deepEqual(await client.fetchSharedLiveFeed({ force: true }), idle);
  assert.deepEqual(await client.fetchSharedLiveFeed({ fresh: true }), idle);
  const slow = client.fetchSharedLiveFeed({ force: true });
  await started.promise;
  const newer = await client.fetchSharedLiveFeed({ fresh: true });
  delayed.resolve(liveFeed(40, [{}]));
  assert.deepEqual(await slow, newer);
  assert.deepEqual(client.getCachedLiveFeed(), liveFeed(30));
  assert.equal(client.isLiveFeedRefreshing(), false);
});

test("each live failure publishes the same unreachable snapshot to cache and subscribers", async t => {
  const client = await import("../src/lib/live-client.ts?failures");
  const last = client.seedLiveFeed(liveFeed(10, [{ key: "m1" }]));
  const snapshots = [];
  t.after(client.subscribeLiveFeed(feed => snapshots.push([feed, client.getCachedLiveFeed()])));
  const replies = [
    new Response(null, { status: 503 }), null, Response.json({}),
    Response.json({ ...liveFeed(20), reachable: false }), Response.json(liveFeed(30)),
    Response.json({ ...liveFeed(25), reachable: false }),
  ];
  t.mock.method(globalThis, "fetch", async () => {
    const next = replies.shift();
    if (!next) throw Error("offline");
    return next;
  });
  for (let i = 0; i < 4; i++) {
    await client.fetchSharedLiveFeed({ force: true });
    assert.equal(snapshots.length, i + 1);
    const [feed, cached] = snapshots[i];
    assert.deepEqual(feed, { ...last, reachable: false });
    assert.equal(cached, feed);
  }
  await client.fetchSharedLiveFeed({ force: true });
  assert.deepEqual(client.getCachedLiveFeed(), liveFeed(30));
  const seed = client.seedLiveFeed(liveFeed(40));
  assert.equal(snapshots.at(-1)[0], seed);
  assert.equal(client.getCachedLiveFeed(), seed);
  await client.fetchSharedLiveFeed({ fresh: true });
  assert.equal(client.getCachedLiveFeed(), seed);
});

// The app uses Next's extensionless TypeScript imports. Compile just the local
// graph in memory so each case has isolated caches and mock transport boundaries.
function loadPba(name, mocks = {}) {
  const modules = new Map();
  function load(url) {
    if (modules.has(url.href)) return modules.get(url.href);
    const exports = {};
    modules.set(url.href, exports);
    const require = createRequire(url);
    const { outputText } = ts.transpileModule(readFileSync(url, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    });
    compileFunction(outputText, ["exports", "require"], { filename: url.pathname })(exports, spec => {
      if (Object.hasOwn(mocks, spec)) return mocks[spec];
      if (!spec.startsWith(".") || spec.endsWith(".json")) return require(spec);
      return load(new URL(spec.endsWith(".ts") ? spec : spec + ".ts", url));
    });
    return exports;
  }
  return load(new URL(`../src/lib/pba/${name}.ts`, import.meta.url));
}

function fakeTransport(replies) {
  return loadPba("http", {
    "node:https": {
      ...https,
      request(_options, respond) {
        const req = new EventEmitter();
        req.end = async () => {
          const value = await replies.shift();
          const res = Object.assign(new EventEmitter(), { complete: true, statusCode: 200, headers: {} });
          respond(res);
          res.emit("data", Buffer.from(value));
          res.emit("end");
        };
        return req;
      },
    },
  });
}

test("ordinary, fresh, ordinary reads share the newest validated score", async () => {
  const replies = ["1", "2", "broken", "3"];
  const { fetchJson } = fakeTransport(replies);
  const read = revalidate => fetchJson("/score", { revalidate });
  assert.equal(await read(8), 1);
  assert.equal(await read(0), 2);
  assert.equal(await read(8), 2);
  assert.equal(await read(0), null);
  assert.equal(await read(8), 2);
  assert.deepEqual(replies, ["3"]);
});

test("a late ordinary transport response cannot rewind a fresh score", async () => {
  const slow = Promise.withResolvers();
  const { fetchJson } = fakeTransport([slow.promise, "2", "3"]);
  const pending = fetchJson("/score", { revalidate: 8 });
  const fresh = await fetchJson("/score", { revalidate: 0 });
  slow.resolve("1");
  assert.equal(fresh, 2);
  assert.equal(await pending, 2);
  assert.equal(await fetchJson("/score", { revalidate: 8 }), 2);
});

test("service resolves colliding initials by circuit and then player merit", async () => {
  const players = [
    { MemCode: "M1", PlayerNameEN: "Axel-Ben Testman", LeagueCode: "PBA3", Win: 10 },
    { MemCode: "M2", PlayerNameEN: "Adam Bo Testman", LeagueCode: "PBA1" },
    { MemCode: "M3", PlayerNameEN: "Aaron Bu Testman", LeagueCode: "PBA1", Prize: 1000 },
  ];
  const { resolveMatchPlayerCodes } = loadPba("service", {
    "./api": { getPlayerDirectory: async () => players },
  });
  assert.deepEqual(await resolveMatchPlayerCodes(["AB Testman", "Axel-Ben Testman"]), ["M3", "M1"]);
});

test("a fresh poll links the broadcast and uses the card's player code from one board read", async () => {
  const watchUrl = "https://youtu.be/example";
  let reads = 0;
  const http = {
    fetchTeamFragment: async () => "",
    fetchHtmlFragment: async (path, options) => {
      assert.match(path, /live_info\.asp\?TourCode=273&LangCode=en/);
      assert.equal(options.revalidate, 0);
      reads++;
      return `<div class="set_game"><a href="${watchUrl}">Stream</a>
        <a onclick="setview(99495)">scores</a><ul class="score_01">
        <li><a onclick="comPlayerInfoTour('en','PBA1','M9001','HB Moon')"></a></li>
        <li><a onclick="comPlayerInfoTour('en','PBA1','M9002','Other')"></a></li>
        </ul></div>`;
    },
  };
  const scoreboard = loadPba("scoreboard", { "./http": http });
  scoreboard.getScorecard = async () => ({
    sets: [{ setNo: 1, gameType: "GP15", players: [{ name: "HB Moon", points: 2 }, { name: "Other", points: 3 }] }],
  });
  const { getLiveFeed } = loadPba("live", {
    "./http": http, "./scoreboard": scoreboard,
    "./api": {
      getPlayerDirectory: async () => [{ MemCode: "M123", PlayerNameEN: "HB Moon", NationCode: "US" }],
      getPlayer: async () => null,
    },
  });
  const { matches: [match] } = await getLiveFeed("273", { fresh: true });
  assert.equal(match.watchUrl, watchUrl);
  assert.equal(match.sides[0].memCode, "M9001");
  assert.equal(match.sides[0].nation, undefined);
  assert.equal(reads, 1);
});

const historicalDay = "2024-06-12";
const historicalEvent = { id: "21", season: "2024", start: new Date(2024, 5, 12), league: "PBA2" };

test("event and day boards include both languages through page 13 of a 512-player draw", async () => {
  const page = async path => {
    const search = new URL(path, "https://app.pbatour.org").searchParams;
    if (search.get("iBLCode") !== "512") return "[]";
    const offset = 20 * (Number(search.get("iPage")) - 1);
    assert.ok(offset < 256);
    return JSON.stringify(Array.from({ length: Math.min(20, 256 - offset) }, (_, i) => {
      const id = String(offset + i + 1);
      return {
        pstCode: id, matchNo: id, bracketSize: 512, day: historicalDay,
        at: historicalDay + " 10:00", sides: [{ name: "Home " + id, won: true }, { name: "Away " + id }],
      };
    }));
  };
  const mocks = {
    "./http": { fetchDatedHtmlFragment: page, fetchHtmlFragment: page },
    "./api": { getTournamentDetail: async () => ({ MATCH_CODE: "123" }) },
    "./sports-store": { sportsRows: (_kind, _scope, _ttl, load) => load(true) },
    "./bracket-parse": { ...loadPba("bracket-parse"), parseBracketRows: JSON.parse, mergeDatedBracketRows: en => en },
    "./bracket-dated-parse": { parseDatedBracketRows: JSON.parse },
  };
  const event = await loadPba("bracket", mocks).getEventMatches("123", { settled: true });
  const board = await loadPba("matches-on-day", mocks).getDayBoard(historicalDay, [historicalEvent]);
  assert.deepEqual([event.length, board.matches.length], [256, 256]);
  assert.equal(board.partial, false);
  assert.equal(board.matches.find(m => m.pstCode === "256").home, "Home 256");
});

// Exercise the real sports store, including its display fallback on write failure.
async function runSync(failure) {
  const published = new Set();
  const key = (query, scope) => query.match(/public\.pbavn_\w+/)[0] + JSON.stringify(scope, Object.keys(scope).sort());
  const field = (name, value) => ({ rows: [[String(value)]], fields: [{ name, dataTypeID: 23 }] });
  const empty = { rows: [], fields: [] };
  let failedWrite = false;
  neonConfig.fetchFunction = async (_, opts) => {
    const { query, queries } = JSON.parse(opts.body);
    if (query?.includes("pbavn_sports_sync")) return Response.json(field("id", 1));
    if (!queries) return Response.json(empty);
    if (queries[0].query.includes("pg_advisory_xact_lock")) {
      const insert = queries[2];
      if (failure === "ranking write" && insert.query.includes("pbavn_rankings")) {
        failedWrite = true;
        throw Error("publication failed");
      }
      published.add(key(insert.query, JSON.parse(insert.params[0])));
      return Response.json({ results: [empty, empty, field("position", 1)] });
    }
    return Response.json({ results: queries.map(({ query, params }) => {
      const scopes = JSON.parse(params[0]);
      return field("total", scopes.filter(scope => published.has(key(query, scope))).length);
    }) });
  };
  const { syncSports } = loadPba("sports-sync", {
    "../neon": neon, "../neon.ts": neon, "./neon.ts": neon,
    "./calendar": {
      previousActiveDay: () => historicalDay,
      eventsOnDay: (_day, events) => events,
      calendarEvents: () => [{ ...historicalEvent, league: "TLG" }],
    },
    "./http": {
      qs: () => "",
      fetchTeamFragment: async () => failure === "terminal" ? null : "no fixtures",
      fetchJson: async path => {
        if (path.endsWith("/detail")) return failure === "partial day" ? null : { data: { MATCH_CODE: "2" } };
        if (path === "/teamLeague/ajax/season") return { list: [{ 시즌코드: "2024", 리그코드: 1 }] };
        if (path.endsWith("/gameList")) return { list: [{ 라운드코드: 2, 라운드: 2 }] };
        if (path.endsWith("/seasonTeam")) return { list: [{ 팀코드: "T1" }] };
        if (path.endsWith("/season")) return { list: [{ SeasonCode: "2024" }] };
        if (path.includes("/ranking_")) return { list: [{ MemCode: "M1" }] };
        return { list: [{ SEQ: "21" }] };
      },
    },
  });
  const result = await syncSports();
  assert.equal(failedWrite, failure === "ranking write");
  return result.status;
}

for (const failure of ["terminal", "partial day", "ranking write"]) {
  test(`sports sync requests retry after a failed ${failure}`, async () => {
    assert.equal(await runSync(failure), "retry");
  });
}

test("sports sync accepts a reachable empty fixture list and published rankings", async () => {
  assert.equal(await runSync(), "completed");
});

test("match search keeps the full ASCII short name and falls back to the English surname", () => {
  const { searchNameOf } = loadPba("match-search", { "./http": { fetchHtmlFragment: async () => "" } });
  assert.equal(searchNameOf("Ga-young KIM", "GY  Kim"), "GY Kim");
  assert.equal(searchNameOf("Quoc-nguyen NGUYEN", "Q. Nguyen"), "Q. Nguyen");
  assert.equal(searchNameOf("Ga-young KIM", "김가영"), "KIM");
  assert.equal(searchNameOf("Ga-young KIM", null), "KIM");
  assert.equal(searchNameOf("김가영", ""), null);
});
