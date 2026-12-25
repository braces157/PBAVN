import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import ts from "typescript";
import * as security from "../src/lib/security.ts";
import * as failures from "../src/lib/pba/failures.ts";
import * as remoteImages from "../src/lib/remote-images.ts";
import * as responseCodec from "../src/lib/pba/response-codec.ts";
import * as umbMatchStatus from "../src/lib/umb/match-status.ts";
import { sanitizeCmsHtml } from "../src/lib/sanitize.ts";
import { eventArtUrl } from "../src/lib/event-art.ts";
import {
  clockLabel,
  daysUntil,
  parseIsoDay,
  safeHttpUrl,
  youtubeEmbed,
  youtubeWatchUrl,
} from "../src/lib/format.ts";
import { setsWon } from "../src/lib/match.ts";
import { detectNewsCategory } from "../src/lib/news.ts";
import { persistTheme, readPreferredTheme, readSavedTheme } from "../src/lib/theme.ts";
import { getCachedLiveFeed, seedLiveFeed } from "../src/lib/live-client.ts";
import {
  FRESH_COOLDOWN_LIMIT,
  allowFreshBypass,
  createConcurrencyGate,
  hasSafeQueryShape,
  isValidMemCode,
  isValidPstCode,
  isValidSeqId,
  resetFreshBypassCooldowns,
} from "../src/lib/security.ts";

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

check("sanitizeCmsHtml strips nested script reconstruction", () => {
  const out = sanitizeCmsHtml("<scr<script>ipt>alert(1)</scr</script>ipt><p>Safe</p>");
  assert.equal(out.toLowerCase().includes("<script"), false);
  assert.equal(out.includes("Safe"), true);
});

check("sanitizeCmsHtml strips svg, slash-separated event handlers, and javascript URIs", () => {
  const out = sanitizeCmsHtml(
    `<svg onload="alert(1)"><foreignObject><script>1</script></foreignObject></svg>` +
      `<img/onerror=alert(1) src="https://pbatour.org/resources/upload/board/press/202611/a.jpg">` +
      `<a href=javascript:alert(1)>bad</a>`,
  );
  assert.equal(/<svg/i.test(out), false);
  assert.equal(/onerror/i.test(out), false);
  assert.equal(/javascript:/i.test(out), false);
  assert.equal(out.includes("/api/photo?src=%2Fboard%2Fpress%2F202611%2Fa.jpg"), true);
  // Idempotence: sanitizing twice must never prepend pbatour.org onto /api/photo
  const twice = sanitizeCmsHtml(out);
  assert.equal(twice.includes("pbatour.org/api/photo"), false);
  assert.equal(twice.includes("/api/photo?src=%2Fboard%2Fpress%2F202611%2Fa.jpg"), true);
});

check("youtubeWatchUrl blocks javascript: and spoofed hostnames", () => {
  assert.equal(youtubeWatchUrl("javascript:alert(1)//youtu.be/abcdef12345"), null);
  assert.equal(youtubeWatchUrl("https://evil.example/?x=youtu.be/abcdef12345"), null);
  assert.equal(youtubeEmbed("https://evil.example/youtube.com/watch?v=abcdef12345"), null);
  assert.equal(
    youtubeWatchUrl("https://youtu.be/dQw4w9WgXcQ?t=10"),
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  );
  assert.equal(
    youtubeWatchUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123"),
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  );
});

check("safeHttpUrl rejects non-http protocols", () => {
  assert.equal(safeHttpUrl("javascript:alert(1)"), null);
  assert.equal(safeHttpUrl("data:text/html,<script>1</script>"), null);
  assert.equal(safeHttpUrl("https://www.pbatour.org/en/index"), "https://www.pbatour.org/en/index");
});

check("parseIsoDay rejects rolled-over calendar dates", () => {
  assert.equal(parseIsoDay("2026-02-31"), null);
  assert.equal(parseIsoDay("2026-99-99"), null);
  assert.notEqual(parseIsoDay("2026-11-19"), null);
});

check("daysUntil anchors to KST midnight even during 00:00-08:59 KST (prev UTC day)", () => {
  // 2026-11-18T17:00:00Z is 2026-11-19 02:00:00 KST.
  const utcEveningKstMorning = new Date("2026-11-18T17:00:00Z");
  assert.equal(daysUntil("2026-11-19", utcEveningKstMorning), 0);
  assert.equal(daysUntil("2026-11-20", utcEveningKstMorning), 1);
  assert.equal(daysUntil("2026-11-18", utcEveningKstMorning), -1);
});

check("clockLabel extracts HH:MM even when seconds are present", () => {
  assert.equal(clockLabel("2026-11-19 18:30:45"), "18:30");
  assert.equal(clockLabel("2026-11-19 9:05"), "09:05");
});

check("setsWon keeps zero for a swept player", () => {
  const sweepBySecond = [1, 2, 3].map((setNo) => ({
    setNo,
    pcgmCode: String(setNo),
    gameType: "15",
    playedOn: null,
    players: [
      { name: "A", points: 10, innings: 8, average: 1.25, highRun: 3, won: false },
      { name: "B", points: 15, innings: 8, average: 1.875, highRun: 5, won: true },
    ],
  }));
  assert.deepEqual(setsWon(sweepBySecond), [0, 3]);
});

check("detectNewsCategory does not misclassify 'teammate' as Team League", () => {
  assert.equal(detectNewsCategory("LPBA champion thanks teammate after victory").label, "LPBA");
  assert.equal(detectNewsCategory("PBA Team League Round 3 opens in Goyang").label, "Team League");
});

check("image proxy rewrites skip single-dot and parent traversal segments", () => {
  const dotImg = `<img src="https://pbatour.org/resources/upload/board/./press/a.jpg" alt="">`;
  const dotDotImg = `<img src="https://pbatour.org/resources/upload/board/../secret/a.jpg" alt="">`;
  assert.equal(sanitizeCmsHtml(dotImg).includes("/api/photo"), false);
  assert.equal(sanitizeCmsHtml(dotDotImg).includes("/api/photo"), false);

  assert.equal(
    eventArtUrl("https://pbatour.org/resources/upload/board/press/a.jpg", 768),
    "/api/photo?src=%2Fboard%2Fpress%2Fa.jpg&w=768",
  );
  assert.equal(
    eventArtUrl("https://pbatour.org/resources/upload/board/./press/a.jpg", 768),
    "https://pbatour.org/resources/upload/board/./press/a.jpg",
  );
  assert.equal(
    eventArtUrl("https://pbatour.org/resources/upload/board/../secret/a.jpg", 768),
    "https://pbatour.org/resources/upload/board/../secret/a.jpg",
  );
});

check("theme persistence survives blocked localStorage via cookie fallback under dark OS", () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevLocation = globalThis.location;
  let cookieJar = "";

  const throwingStorage = {
    getItem() {
      throw new Error("SecurityError");
    },
    setItem() {
      throw new Error("SecurityError");
    },
  };

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: throwingStorage,
      sessionStorage: throwingStorage,
      matchMedia: () => ({ matches: true }),
    },
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      get cookie() {
        return cookieJar;
      },
      set cookie(next) {
        const pair = String(next).split(";")[0];
        cookieJar = pair;
      },
    },
  });
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { protocol: "https:" },
  });

  try {
    assert.equal(readSavedTheme(), null);
    assert.equal(readPreferredTheme(), "dark");
    persistTheme("light");
    assert.equal(readSavedTheme(), "light");
    assert.equal(readPreferredTheme(), "light");
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else Object.defineProperty(globalThis, "window", { configurable: true, value: prevWindow });
    if (prevDocument === undefined) delete globalThis.document;
    else Object.defineProperty(globalThis, "document", { configurable: true, value: prevDocument });
    if (prevLocation === undefined) delete globalThis.location;
    else Object.defineProperty(globalThis, "location", { configurable: true, value: prevLocation });
  }
});

check("shared live client store keeps newer feed over older SSR initial payload", () => {
  const newer = {
    available: true,
    matches: [],
    reachable: true,
    lines: [],
    fetchedAt: "2026-11-29T14:20:00.000Z",
    source: "test",
    origin: "tour-terminal",
  };
  const older = {
    ...newer,
    fetchedAt: "2026-11-29T14:19:00.000Z",
    origin: "none",
  };

  assert.equal(seedLiveFeed(newer).fetchedAt, newer.fetchedAt);
  assert.equal(seedLiveFeed(older).fetchedAt, newer.fetchedAt);
  assert.equal(getCachedLiveFeed()?.fetchedAt, newer.fetchedAt);
});

check("route parameter validators reject traversal, injection, and oversized IDs", () => {
  assert.equal(isValidMemCode("M0016784"), true);
  assert.equal(isValidMemCode("../etc/passwd"), false);
  assert.equal(isValidMemCode("M0016784<script>"), false);
  assert.equal(isValidMemCode("0016784"), false);

  assert.equal(isValidPstCode("1805"), true);
  assert.equal(isValidPstCode("HACKED"), false);
  assert.equal(isValidPstCode("1234567890123"), false);

  assert.equal(isValidSeqId("tour2024090209323474"), true);
  assert.equal(isValidSeqId("wp-login.php"), false);
  assert.equal(isValidSeqId("../secret"), false);
  assert.equal(isValidSeqId("a".repeat(61)), false);
});

check("hasSafeQueryShape rejects excessive parameter counts and oversized values", () => {
  assert.equal(hasSafeQueryShape(new URLSearchParams("a=1&b=2"), { maxEntries: 2 }), true);
  assert.equal(hasSafeQueryShape(new URLSearchParams("a=1&b=2&c=3"), { maxEntries: 2 }), false);
  assert.equal(
    hasSafeQueryShape(new URLSearchParams(`src=${"a".repeat(300)}`), { maxValueLength: 240 }),
    false,
  );
  assert.equal(
    hasSafeQueryShape(new URLSearchParams(`${"k".repeat(40)}=1`), { maxKeyLength: 32 }),
    false,
  );
});

check("allowFreshBypass throttles rapid cache-busting floods per key", () => {
  resetFreshBypassCooldowns();
  assert.equal(allowFreshBypass("live:all", 3_000, 1_000), true);
  assert.equal(allowFreshBypass("live:all", 3_000, 2_500), false);
  assert.equal(allowFreshBypass("live:other", 3_000, 2_500), true);
  assert.equal(allowFreshBypass("live:all", 3_000, 4_000), true);
  resetFreshBypassCooldowns();
});

check("allowFreshBypass never evicts unexpired cooldown entries under capacity churn", () => {
  resetFreshBypassCooldowns();
  assert.equal(allowFreshBypass("detail:1805", 5_000, 1_000), true);
  for (let i = 1; i < FRESH_COOLDOWN_LIMIT; i += 1) {
    assert.equal(allowFreshBypass(`detail:fill-${i}`, 5_000, 1_000), true);
  }
  // Table is full of active entries: new admissions must be denied and original entry retained.
  assert.equal(allowFreshBypass("detail:overflow", 5_000, 2_000), false);
  assert.equal(allowFreshBypass("detail:1805", 5_000, 2_000), false);
  // Once entries expire, admissions succeed again.
  assert.equal(allowFreshBypass("detail:1805", 5_000, 6_001), true);
  resetFreshBypassCooldowns();
});

check("createConcurrencyGate caps parallel renders and releases idempotently", () => {
  const gate = createConcurrencyGate(2);
  const r1 = gate.tryAcquire();
  const r2 = gate.tryAcquire();
  assert.ok(r1);
  assert.ok(r2);
  assert.equal(gate.tryAcquire(), null);
  assert.equal(gate.activeCount(), 2);
  r1();
  r1(); // idempotent double-release must not underflow
  assert.equal(gate.activeCount(), 1);
  const r3 = gate.tryAcquire();
  assert.ok(r3);
  r2();
  r3();
  assert.equal(gate.activeCount(), 0);
});

check("image resizing accepts only the UMB partner artwork folders", () => {
  const allowed = [
    "https://d10vbuomtgnp40.cloudfront.net/players/abc123/portrait.png",
    "https://d10vbuomtgnp40.cloudfront.net/website/Zz9/Player%20Name_%C3%A9.jpg",
    "https://live.kozoom.com/livescore/images/flags/event-logo.webp",
    "https://sports.img.sooplive.co.kr/billiards/game/221.gif",
  ];
  const refused = [
    "http://d10vbuomtgnp40.cloudfront.net/players/abc/a.png",
    "https://d10vbuomtgnp40.cloudfront.net.evil.test/players/abc/a.png",
    "https://d10vbuomtgnp40.cloudfront.net@evil.test/players/abc/a.png",
    "https://d10vbuomtgnp40.cloudfront.net:8443/players/abc/a.png",
    "https://d10vbuomtgnp40.cloudfront.net/private/abc/a.png",
    "https://d10vbuomtgnp40.cloudfront.net/players/abc/../../a.png",
    "https://live.kozoom.com/livescore/images/%2e%2e/a.png",
    "https://live.kozoom.com/livescore/images/a.png?next=https://evil.test",
    "https://sports.img.sooplive.com/billiards/game/logo.svg",
    "https://evil.test/billiards/game/logo.png",
    "https://d10vbuomtgnp40.cloudfront.net/players/abc/" + "a".repeat(200) + ".png",
  ];
  for (const url of allowed) assert.equal(remoteImages.isResizableRemoteImage(url), true, url);
  for (const url of refused) assert.equal(remoteImages.isResizableRemoteImage(url), false, url);
});

// Execute the real handlers and colocated helpers without a Next server or network.
// Each test gets fresh module caches. Unstubbed upstream imports fail immediately.
function loadRoute(path, mocks, globals = {}) {
  const imports = {
    "next/server": { NextResponse: Response },
    "@/lib/security": security,
    "@/lib/pba/failures": failures,
    "@/lib/remote-images": remoteImages,
    "@/lib/pba/response-codec": responseCodec,
    ...mocks,
  };
  const modules = new Map();
  function load(url) {
    if (modules.has(url.href)) return modules.get(url.href);
    const exports = {};
    modules.set(url.href, exports);
    const { outputText } = ts.transpileModule(readFileSync(url, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    function require(id) {
      if (Object.hasOwn(imports, id)) return imports[id];
      assert.ok(id.startsWith("./"), "Missing stub for " + id);
      return load(new URL(id + ".ts", url));
    }
    compileFunction(outputText, ["exports", "require", ...Object.keys(globals)], {
      filename: url.pathname,
    })(exports, require, ...Object.values(globals));
    return exports;
  }
  return load(new URL("../src/app/api/" + path + "/route.ts", import.meta.url)).GET;
}

async function routeCheck(name, fn) {
  resetFreshBypassCooldowns();
  await fn();
  passed += 1;
  console.log("PASS  " + name);
}

const request = (query = "", headers) => new Request("https://test.invalid/?" + query, { headers });
const context = (params) => ({ params: Promise.resolve(params) });
const cache = (response) => response.headers.get("cache-control");

await routeCheck("live detail rejects malformed sets and never caches failed reads", async () => {
  let reads = 0;
  let failed = "";
  const get = loadRoute("live/detail", {
    "@/lib/pba/scoreboard": {
      IN_PLAY: 8,
      async getScorecard() {
        reads++;
        if (failed === "card") failures.recordFailure("card");
        return { sets: [{ setNo: 1, pcgmCode: "7" }, { setNo: 2, pcgmCode: "8" }] };
      },
      async getSetInnings() {
        if (failed === "innings") failures.recordFailure("innings");
        return { rows: [] };
      },
    },
    "@/lib/match": { analyseSet: () => null, compareTotals: () => [] },
  });
  for (const set of ["", "0", "-1", "2x", "100", "1&set=2"]) {
    assert.equal((await get(request("pstCode=42&set=" + set))).status, 400);
  }
  assert.equal(reads, 0);
  for (failed of ["card", "innings"]) {
    assert.equal(cache(await get(request("pstCode=42"))), "no-store");
  }
  failed = "";
  const response = await get(request("pstCode=42&set=1"));
  assert.match(cache(response), /s-maxage=8\b/);
  assert.equal((await response.json()).displaySetNo, 1);
  assert.equal(cache(await get(request("pstCode=42&fresh=1"))), "no-store");
});

await routeCheck("team innings accepts only a single bounded tgCode", async () => {
  let reads = 0;
  const get = loadRoute("team-innings", {
    "@/lib/pba/team-matches": { getBoutInnings: () => { reads++; return { rows: [{}] }; } },
  });
  for (const query of ["", "tgCode=1x", "tgCode=1234567890123", "tgCode=1&tgCode=2", "tgCode=1&x=" + "a".repeat(300)]) {
    assert.equal((await get(request(query))).status, 400);
  }
  assert.equal(reads, 0);
  assert.match(cache(await get(request("tgCode=123456789012"))), /s-maxage=3600\b/);
});

await routeCheck("replays validate before lookup and match wildcard or weak variant ETags", async () => {
  let lookups = 0;
  let reads = 0;
  const get = loadRoute("replays/[pstCode]", {
    "@/lib/replay": { vodIndex: () => ({}) },
    "@/lib/replay-store": {
      findReplay(code) { lookups++; return code === "42" ? { code, digest: "abc" } : null; },
      async readReplay() { reads++; return Buffer.from("{}"); },
    },
  });
  for (const pstCode of [" 42", "42x", "../42", "1234567890123"]) {
    assert.equal((await get(request(), context({ pstCode }))).status, 400);
  }
  assert.equal(lookups, 0);
  const conditional = (tag) => request("compact=1", { "If-None-Match": tag });
  assert.equal((await get(conditional("*"), context({ pstCode: "7" }))).status, 404);
  for (const tag of ["*", '"old", W/"abc-compact"']) {
    const response = await get(conditional(tag), context({ pstCode: "42" }));
    assert.equal(response.status, 304);
    assert.equal(response.headers.get("etag"), '"abc-compact"');
    assert.equal(response.body, null);
  }
  assert.equal(reads, 0);
  assert.equal((await get(conditional('"abc-full"'), context({ pstCode: "42" }))).status, 200);
  assert.equal(reads, 1);
});

await routeCheck("mobile validates shared IDs, comparisons, query shape and positive UMB IDs", async () => {
  const page = async () => ({ sections: [] });
  const get = loadRoute("mobile/[topic]", Object.fromEntries(
    ["standings", "athletes", "tournaments", "teams", "score", "media"].map((name) =>
      ["@/lib/mobile/" + name, new Proxy({}, { get: () => page })]),
  ));
  for (const topic of ["world-score", "world-event", "world-player", "world-schedule"]) {
    for (const id of ["0", "0000", "1x", "12345678901"]) {
      assert.equal((await get(request("id=" + id), context({ topic }))).status, 400);
    }
    assert.equal((await get(request("id=1"), context({ topic }))).status, 200);
  }
  for (const [topic, query] of [
    ["score", "id=42&game=0"], ["athlete", "id=42"], ["article", "id=../x"],
    ["fixture", "id=abc"], ["compare", "a=M1&b=M1"], ["compare", "a=M1&b=B2"],
    ["about", "k=" + "a".repeat(101)], ["about", "a=1&".repeat(15)],
  ]) {
    assert.equal((await get(request(query), context({ topic }))).status, 400);
  }
  assert.equal((await get(request(), context({ topic: "world-schedule" }))).status, 200);
});

await routeCheck("UMB records need a terminal result for archive caching, even with innings", async () => {
  const calls = [];
  const record = { sets: [{ innings: [{}] }], players: [{ result: "NONE" }, { result: "NONE" }] };
  const get = loadRoute("umb/match/[matchNo]", {
    "@/lib/umb/match-status": umbMatchStatus,
    "@/lib/umb/service": {
      getUmbMatchRecord(no, options) {
        calls.push(options);
        return { reachable: true, record };
      },
    },
  });
  const match = context({ matchNo: "42" });
  assert.equal((await get(request(), context({ matchNo: "0" }))).status, 400);
  const live = await get(request(), match);
  assert.equal(cache(live), "no-store");
  assert.equal(calls[0].shortCache, true);
  record.players = [{ result: "DRAW" }, { result: "NONE" }];
  assert.equal(cache(await get(request(), match)), "no-store");
  for (const players of [
    [{ result: "WIN" }, { result: "LOSE" }],
    [{ result: "DRAW" }, { result: "DRAW" }],
  ]) {
    record.players = players;
    assert.match(cache(await get(request(), match)), /s-maxage=1800\b/);
  }
  for (const fresh of [true, false]) {
    assert.equal(cache(await get(request("fresh=1"), match)), "no-store");
    assert.deepEqual(calls.at(-1), { fresh, shortCache: true });
  }
});

await routeCheck("UMB games require positive IDs, explicit FINISHED and throttled catalog refresh", async () => {
  let tournament = null;
  const calls = [];
  const get = loadRoute("umb/games", {
    "@/lib/umb/service": {
      getUmbTournamentMatches() { calls.push("game"); return { reachable: true, tournament }; },
      getUmbTournaments(options) { calls.push(options); return { reachable: true, tournaments: [] }; },
    },
  });
  for (const id of ["0", "000", "-1", "", "12x", "123456789"]) {
    assert.equal((await get(request("gameNo=" + id))).status, 400);
  }
  assert.deepEqual(calls, []);
  for (const status of [null, "PLAYING", "UPCOMING", "UNKNOWN"]) {
    tournament = status && { status };
    assert.equal(cache(await get(request("gameNo=1"))), "no-store");
  }
  tournament = { status: "FINISHED" };
  assert.match(cache(await get(request("gameNo=1"))), /s-maxage=300\b/);
  assert.equal(cache(await get(request("gameNo=1&fresh=1"))), "no-store");
  for (const fresh of [true, false]) {
    const response = await get(request("fresh=1&status=" + (fresh ? "PLAYING" : "FINISHED")));
    assert.equal(cache(response), "no-store");
    assert.deepEqual(calls.at(-1), { fresh });
  }
  assert.match(cache(await get(request())), /s-maxage=120\b/);
});

await routeCheck("upcoming keeps complete boards on partial or rejected refreshes", async () => {
  let now = 0;
  let partialDay = "tomorrow";
  let reads = 0;
  const tasks = [];
  const get = loadRoute("upcoming", {
    "@/lib/format": { kstDay: () => "today", shiftIsoDay: () => "tomorrow" },
    "@/lib/background": { keepAlive: (task) => tasks.push(task.catch(() => null)) },
    "@/lib/pba/matches-on-day": {
      async getDayBoard(day) {
        reads++;
        if (partialDay === "error") throw new Error("board unavailable");
        const match = { state: "next", home: "A", away: "B", round: "Final" };
        return { partial: day === partialDay, matches: day === partialDay ? [] : [match] };
      },
    },
  }, { Date: { now: () => now } });
  const cold = await get();
  assert.equal(cache(cold), "no-store");
  assert.equal((await cold.json()).matches.length, 1);
  partialDay = null;
  const [first, joined] = await Promise.all([get(), get()]);
  assert.equal(reads, 4);
  assert.match(cache(first), /s-maxage=120\b/);
  const complete = await first.text();
  assert.equal(JSON.parse(complete).matches.length, 2);
  assert.equal(await joined.text(), complete);
  now += 121_000;
  for (partialDay of ["today", "tomorrow", "error", null]) {
    assert.equal(await (await get()).text(), complete);
    assert.equal(tasks.length, 1);
    await tasks.pop();
  }
  assert.equal(await (await get()).text(), complete);
  assert.equal(tasks.length, 0);
});

await routeCheck("upcoming never publishes a superseded generation or a prior KST day", async () => {
  let day = "A";
  const loads = [];
  const get = loadRoute("upcoming", {
    "@/lib/background": {},
    "@/lib/format": { kstDay: () => day, shiftIsoDay: (today) => today + "1" },
    "@/lib/pba/matches-on-day": {
      getDayBoard(iso) {
        if (iso.endsWith("1")) return { matches: [], partial: false };
        const load = Promise.withResolvers();
        loads.push((round) => load.resolve({ partial: false, matches: [{ state: "live", round }] }));
        return load.promise;
      },
    },
  });
  const old = get();
  day = "B";
  const rollover = get();
  day = "A";
  const latest = get();
  loads[2]("new");
  const current = await (await latest).text();
  loads[0]("old");
  assert.equal(cache(await old), "no-store");
  loads[1]("wrong day");
  assert.equal(cache(await rollover), "no-store");
  const hit = get();
  assert.equal(loads.length, 3);
  assert.equal(await (await hit).text(), current);
  day = "C";
  const midnight = get();
  day = "D";
  loads[3]("before midnight");
  assert.equal(cache(await midnight), "no-store");
});

await routeCheck("search rejects incomplete directories inside persistent cache and retries after fallback", async () => {
  const env = { PBA_OFFLINE: "1" };
  const player = { MemCode: "M1", PlayerNameEN: "Ranked", LeagueCode: "PBA1" };
  let mode = "empty";
  let attempts = 0;
  const published = [];
  const get = loadRoute("search-index", {
    "@/lib/background": { keepAlive: () => {} },
    "next/cache": {
      unstable_cache(load, keys, options) {
        assert.equal(options.revalidate, 3600);
        return async () => {
          attempts++;
          const rows = await load();
          published.push(rows);
          return rows;
        };
      },
    },
    "@/lib/pba/api": {
      refreshDirectoryAfterResponse() {},
      async getPlayerDirectory() {
        if (mode === "empty") return [];
        if (mode === "invalid") return [player, {}];
        if (mode === "failed") failures.recordFailure("player directory");
        if (mode === "thrown") throw new Error("unavailable");
        return [player];
      },
      getRanking: async () => [{ MemCode: "M1", Rank: 7 }],
    },
    "@/lib/pba/service": { getCurrentSeason: async () => ({ SeasonCode: "2026" }) },
    "@/lib/pba/sports-sync": { refreshSportsAfterResponse() {} },
    "@/lib/pba/data/player-codes.json": { default: { Local: "M2" } },
    "@/lib/pba/data/player-names.json": { default: { Local: "Local" } },
    "@/lib/umb/player-index": { getUmbPlayerIndex: () => [] },
    "@/lib/umb/player-bridge": {},
  }, { process: { env } });
  assert.match(cache(await get()), /s-maxage=30\b/);
  assert.equal(attempts, 0);
  env.PBA_OFFLINE = "0";
  for (mode of ["empty", "invalid", "failed", "thrown"]) {
    const fallback = await get();
    assert.match(cache(fallback), /s-maxage=30\b/);
    assert.equal((await fallback.json()).rows[0].c, "M2");
    assert.deepEqual(published, []);
  }
  mode = "ok";
  const response = await get();
  assert.match(cache(response), /s-maxage=3600\b/);
  const body = await response.json();
  assert.equal(body.rows[0].r, 7);
  assert.deepEqual(published, [body.rows]);
  assert.deepEqual(await (await get()).json(), body);
  assert.equal(attempts, 5);
});

await routeCheck("photo rejects oversized mirror streams before digest and falls back to raster fetch", async () => {
  const limit = 15 * 1024 * 1024;
  const sha = (value) => createHash("sha256").update(value).digest("hex");
  const key = sha("/board/press/test.jpg@128");
  const webp = Buffer.alloc(limit);
  webp.write("RIFF1234WEBP");
  const digest = sha(webp);
  for (const mode of ["declared", "chunked", "underreported", "corrupt", "exact"]) {
    let pulls = 0;
    let cancelled = false;
    let fallbacks = 0;
    let fetches = 0;
    const get = loadRoute("photo", {
      "node:crypto": { createHash },
      "../../../../data/images.json": { default: { [key]: digest } },
      "@/lib/background": {},
      "@/lib/pba/http": {
        peekBinaryCache: () => null,
        fetchBinaryResult: async () => { fallbacks++; return { status: "transient" }; },
      },
    }, {
      process: { env: {} },
      fetch: async () => {
        fetches++;
        const headers = { "Content-Type": "image/webp" };
        if (mode === "declared") headers["Content-Length"] = String(limit + 1);
        if (mode === "underreported") headers["Content-Length"] = "12";
        const body = new ReadableStream({
          pull(controller) {
            pulls++;
            if (pulls === 1) controller.enqueue(mode === "corrupt" ? webp.subarray(0, 12) : webp);
            else if (pulls === 2 && mode !== "exact" && mode !== "corrupt") controller.enqueue(new Uint8Array(1));
            else controller.close();
          },
          cancel() { cancelled = true; },
        }, { highWaterMark: 0 });
        return new Response(body, { headers });
      },
    });
    assert.equal((await get(request("src=/board/../test.jpg"))).status, 400);
    const photo = () => get(request("src=/board/press/test.jpg&w=100"));
    const response = await photo();
    if (mode === "exact") {
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "image/webp");
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      assert.equal((await photo()).status, 200);
      assert.equal(fallbacks, 0);
    } else {
      assert.equal(response.status, 503);
      assert.equal(cache(response), "no-store");
      assert.equal(fallbacks, 1);
      if (mode !== "corrupt") {
        assert.equal(cancelled, true);
        assert.equal(pulls, mode === "declared" ? 0 : 2);
      }
    }
    assert.equal(fetches, 1);
  }
});

await routeCheck("photo coalesces widths, prefers large portraits and caches only definite misses", async () => {
  let now = 0;
  const calls = [];
  let status = "transient";
  const get = loadRoute("photo", {
    "node:crypto": { createHash },
    "../../../../data/images.json": { default: {} },
    "@/lib/background": {},
    "@/lib/pba/http": {
      peekBinaryCache: () => null,
      async fetchBinaryResult(url) { calls.push(url); return { status }; },
    },
  }, { Date: { now: () => now } });
  const photo = (width) => get(request("src=/players/p/small/name_S_12.jpg&w=" + width));
  const results = await Promise.all([photo(257), photo(384)]);
  assert.deepEqual(results.map((r) => r.status), [503, 503]);
  assert.equal(calls[0], "https://pbatour.org/resources/upload/players/p/big/name_B_12.jpg");
  assert.equal(calls.length, new Set(calls).size);
  const attempts = calls.length;
  status = "missing";
  assert.equal((await photo(384)).status, 404);
  assert.equal(calls.length, attempts * 2);
  assert.equal((await photo(384)).status, 404);
  assert.equal(calls.length, attempts * 2);
  now += 301_000;
  assert.equal((await photo(384)).status, 404);
  assert.equal(calls.length, attempts * 3);
});

await routeCheck("photo resizes allowed partner art and never decodes anything but raster bytes", async () => {
  const fetched = [];
  let decoded = 0;
  let reply = () => new Response("<svg xmlns='http://www.w3.org/2000/svg'/>", { headers: { "Content-Type": "image/png" } });
  const get = loadRoute("photo", {
    "node:crypto": { createHash },
    "../../../../data/images.json": { default: {} },
    "@/lib/background": {},
    "@/lib/pba/http": { peekBinaryCache: () => null, fetchBinaryResult: async () => { throw new Error("pbatour fetch"); } },
    sharp: { default: () => { decoded++; throw new Error("decoder reached"); } },
  }, {
    process: { env: {} },
    fetch: async (url, init) => {
      fetched.push([url, init.redirect]);
      return reply();
    },
  });
  const photo = (src) => get(request("w=64&src=" + encodeURIComponent(src)));
  assert.equal((await photo("https://evil.test/billiards/game/logo.png")).status, 400);
  assert.equal(fetched.length, 0);

  const art = "https://sports.img.sooplive.com/billiards/game/logo.png";
  assert.equal((await photo(art)).status, 404);
  assert.deepEqual(fetched, [[art, "error"]]);
  assert.equal(decoded, 0);

  reply = () => new Response(null, { status: 502 });
  const other = await photo("https://sports.img.sooplive.com/billiards/game/other.png");
  assert.equal(other.status, 503);
  assert.equal(cache(other), "no-store");
});

await routeCheck("mobile worldScore requires both sides finalized before dropping live refresh", async () => {
  let players = [{ result: "DRAW", score: 10 }, { result: "NONE", score: 10 }];
  const mocks = {
    "@/lib/umb/match-status": umbMatchStatus,
    "@/lib/pba/scoreboard": {},
    "@/lib/match": {},
    "@/lib/pba/service": {},
    "@/lib/pba/live": {},
    "@/components/domain/umb/umb-format": {
      isMatchFinished: () => false,
      isMatchLive: () => false,
      soopStreamUrl: () => null,
      soopVodUrl: () => null,
    },
    "@/lib/umb/service": {
      getUmbMatchRecord: async () => ({
        reachable: true,
        record: { gameTitle: "Cup", players, sets: [{ setNo: 1, innings: [{ inning: 1, players: [] }] }] },
      }),
    },
    "./presentation": {
      avg: () => "—",
      comp: (label, left, right) => ({ label, left, right }),
      filter: () => ({}),
      join: (...parts) => parts.filter(Boolean).join(" · "),
      link: () => "/",
      opt: (value, label) => ({ value, label }),
      pba: () => undefined,
      pick: (options) => options[0],
      str: (value) => String(value ?? ""),
      umb: () => undefined,
    },
  };
  const { outputText } = ts.transpileModule(
    readFileSync(new URL("../src/lib/mobile/score.ts", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } },
  );
  const exports = {};
  compileFunction(outputText, ["exports", "require"], { filename: "mobile-score.ts" })(
    exports,
    (spec) => {
      if (Object.hasOwn(mocks, spec)) return mocks[spec];
      throw new Error("Unexpected import " + spec);
    },
  );
  const partialDraw = await exports.worldScore({ id: "42" });
  assert.equal(partialDraw.refresh, 15);
  players = [{ result: "DRAW", score: 10 }, { result: "DRAW", score: 10 }];
  const finalDraw = await exports.worldScore({ id: "42" });
  assert.equal(finalDraw.refresh, undefined);
});

console.log(`\n${passed}/${passed} security & regression checks passed`);
