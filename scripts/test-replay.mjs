import assert from "node:assert/strict";
import { test } from "node:test";
import { checkedReplay, isSetWinner, replayCoverage } from "../src/lib/replay.ts";
import { findReplay, readReplay, replayLibrary, replayPath } from "../src/lib/replay-store.ts";
import { smoothReplay } from "../src/lib/replay-motion.ts";

const trajectory = xs => xs.map((x, i) => [i * 67, x, 100, 400, 250, 750, 350]);

test("display smoothing steadies alternating steps and leaves the source clock intact", () => {
  const frames = trajectory(Array.from({ length: 21 }, (_, i) => 50 + 12 * i + 5 * (i % 2)));
  const source = structuredClone(frames);
  const display = smoothReplay(frames);
  assert.deepEqual(frames, source);
  assert.deepEqual(display.map(f => f[0]), source.map(f => f[0]));
  assert.deepEqual(display[0], source[0]);
  assert.deepEqual(display.at(-1), source.at(-1));
  assert.deepEqual(smoothReplay(frames), display);
  for (let i = 5; i < 16; i++) assert.ok(Math.abs(display[i][1] - display[i-1][1] - 12) < 0.1);
  const uneven = trajectory([0, 20, 39, 40, 70, 90]).map(f => [f[1] * 3, ...f.slice(1)]);
  assert.deepEqual(smoothReplay(uneven), uneven);
});

test("idle jitter stops without moving a cue strike, rebound, or prediction boundary", () => {
  const frames = trajectory([100,101,99,100,101,100,68,44,11,36,70,89,113,133,150,150,151,149,150]);
  const display = smoothReplay(frames, frames[11][0]);
  assert.ok(display.slice(0, 6).every(f => f[1] === 100));
  assert.ok(display.slice(-5).every(f => f[1] === 150));
  assert.deepEqual(display[8], frames[8]);
  assert.deepEqual(display[11], frames[11]);
  const glancing = trajectory([20, 16, 12, 11, 14, 18]).map((f, i) => [f[0], f[1], 70 + 30*i, ...f.slice(3)]);
  assert.deepEqual(smoothReplay(glancing)[3], glancing[3]);
});

test("protect contacts between samples and remove only confirmed jumps from rest", () => {
  const crossing = trajectory([95, 130, 160, 240, 270, 310]);
  for (const row of crossing) row.splice(3, 2, 200, 122);
  assert.deepEqual(smoothReplay(crossing).slice(2, 4), crossing.slice(2, 4));
  const flash = trajectory([...Array(10).fill(90), 230, 370, 230, ...Array(6).fill(90)]);
  assert.ok(smoothReplay(flash).every(f => f[1] === 90));
  assert.equal(smoothReplay(flash, flash[11][0])[11][1], 370);
  flash[9].splice(3, 2, 112, 100);
  assert.equal(smoothReplay(flash)[11][1], 370);
});

test("a slow roll away from the rail does not zigzag with the detected centre", () => {
  const frames = trajectory([177, 174, 172, 169, 172, 168, 164, 165, 165, 161, 157, 158, 159, 154, 150])
    .map((f, i) => [f[0], f[1], 470 - 3*i, ...f.slice(3)]);
  const display = smoothReplay(frames);
  assert.ok(display.every((f, i) => !i || f[1] <= display[i - 1][1]));
  assert.deepEqual(display.map(f => f[2]), frames.map(f => f[2]));
});

const turn = { inning: 1, total: 2, onePoint: 0, twoPoint: 1 };
const set = { setNo: 1, winner: 0, gameType: "GP15", hasTurns: true, sides: [
  { name: "A", points: 2, turns: [turn] },
  { name: "B", points: 0, turns: [] },
] };
const shot = { video: "_reW6L5x2jk", time: 75, set: 1, inning: 1, player: 0, shot: 1,
  run: 1, twos: 1, total: 2, before: [0, 0], after: [2, 0] };
const data = { code: "99885", players: ["A", "B"], totals: [[2, 0]], shots: [shot] };
const check = (item) => checkedReplay({ ...data, shots: [item] }, data.code, [set]);

test("an inning needs every scoring shot and miss from both players", () => {
  const sides = [
    { index: 0, won: true, innings: 1, turns: [turn] },
    { index: 1, won: false, innings: 1, turns: [{ ...turn, twoPoint: 0 }] },
  ];
  const card = [{ ...set, innings: 1, sides }];
  const scored = { ...shot, frames: [[0]] };
  const miss = { ...scored, player: 1 };
  assert.equal(replayCoverage([scored, scored], card).complete, 0);
  assert.equal(replayCoverage([scored, { ...miss, frames: undefined }], card).complete, 0);
  assert.deepEqual(replayCoverage([miss, scored], card), {
    complete: 1, innings: 1, animated: 2, attempts: 2, playableInnings: 1, playableShots: 2,
  });
  const winner = { ...shot, partialFrames: [[0]] };
  assert.deepEqual(replayCoverage([miss, winner, winner], card), {
    complete: 0, innings: 1, animated: 1, attempts: 2, playableInnings: 1, playableShots: 2,
  });
  assert.equal(replayCoverage([winner, { ...miss, frames: undefined }], card).playableInnings, 0);
});

test("a set winner must score the winning points on the last scoring shot", () => {
  const card = { ...set, sides: [{ ...set.sides[0], innings: 1 }, set.sides[1]] };
  assert.equal(isSetWinner(shot, card), true);
  for (const change of [{ set: 2 }, { inning: 2 }, { run: 2 }, { player: 1 }, { after: [1, 0] }, { before: [2, 0] }]) {
    assert.equal(isSetWinner({ ...shot, ...change }, card), false);
  }
});

test("video-only links require the current official turn", () => {
  assert.deepEqual(check(shot).shots, [shot]);
  assert.equal(check({ ...shot, inning: 2 }), null);
  assert.equal(check({ ...shot, twos: 0 }), null);
  assert.equal(check({ ...shot, after: [1, 0] }), null);
  assert.equal(checkedReplay(data, "99925", [set]), null);
  assert.equal(checkedReplay(data, data.code, [{ ...set, hasTurns: false }]), null);
  assert.equal(checkedReplay({ ...data, players: ["B","A"] }, data.code, [set]), null);
});
test("invalid source, traversal, gaps and time reversals fail closed", () => {
  assert.equal(replayPath("../99885"), null);
  assert.equal(check({ ...shot, video: "javascript:" }), null);
  const frames = Array.from({ length: 80 }, (_, i) => [67*i, 50, 50, 200+i, 300, 500, 200]);
  assert.equal(check({ ...shot, frames }).shots.length, 1);
  assert.equal(check({ ...shot, frames, estimatedEndFrom: frames[65][0] }).shots.length, 1);
  assert.equal(check({ ...shot, frames, estimatedEndFrom: 4333 }), null);
  assert.equal(check({ ...shot, frames, estimatedEndFrom: frames[36][0] }).shots.length, 1);
  assert.equal(check({ ...shot, frames, estimatedEndFrom: frames[34][0] }), null);
  assert.equal(check({ ...shot, frames, estimatedEndFrom: frames.at(-1)[0] }), null);
  assert.equal(check({ ...shot, partialFrames: frames, estimatedEndFrom: frames[65][0] }), null);
  assert.equal(check({ ...shot, partialFrames: frames }).shots.length, 1);
  const nextLayout = [40, 150, 360, 410, 750, 320];
  assert.equal(check({ ...shot, partialFrames: frames, nextLayout }).shots.length, 1);
  assert.equal(check({ ...shot, frames, nextLayout }), null);
  assert.equal(check({ ...shot, partialFrames: frames, nextLayout: nextLayout.slice(1) }), null);
  assert.equal(check({ ...shot, partialFrames: frames, nextLayout: [30,501,...nextLayout.slice(2)] }), null);
  assert.equal(check({ ...shot, frames, nearRest: true }).shots.length, 1);
  assert.equal(check({ ...shot, partialFrames: frames, nearRest: true }), null);
  assert.equal(check({ ...shot, frames, partialFrames: frames }), null);
  frames[2][1] = -1;
  assert.equal(check({ ...shot, partialFrames: frames }), null);
  assert.equal(check({ ...shot, frames }), null);
  frames[2][1] = 50;
  frames[2][0] = 0;
  assert.equal(check({ ...shot, frames }), null);
});
test("predictions continue a partial replay and land on the observed layout", () => {
  const partialFrames = Array.from({ length: 40 }, (_, i) => [67*i, 50, 50, 200+i, 300, 500, 200]);
  const nextLayout = [50, 50, 241, 300, 500, 200];
  const predictedFrames = [[2680, ...nextLayout]];
  const item = { ...shot, partialFrames, nextLayout, predictedFrames };
  assert.deepEqual(check(item).shots, [item]);
  assert.equal(check({ ...item, nextLayout: undefined }), null);
  assert.equal(check({ ...item, partialFrames: undefined, frames: partialFrames }), null);
  assert.equal(check({ ...item, predictedFrames: [] }), null);
  assert.equal(check({ ...item, predictedFrames: [[2613, ...nextLayout]] }), null);
  assert.equal(check({ ...item, predictedFrames: [[3000, ...nextLayout]] }), null);
  assert.equal(check({ ...item, predictedFrames: [[2680, ...partialFrames.at(-1).slice(1)]] }), null);
});

test("shootout links are only shown for GP99 matches", () => {
  const shootout = { video: "Izan-1do2Tk", time: 0 };
  const card = { ...data, shootout };
  assert.equal(checkedReplay(card, data.code, [set]).shootout, undefined);
  assert.deepEqual(checkedReplay(card, data.code, [set, { gameType: "GP99" }]).shootout, shootout);
});

test("opponent score must match the current turn order when breaker is known", () => {
  const twoInningSet = {
    setNo: 1,
    winner: 0,
    gameType: "GP15",
    hasTurns: true,
    sides: [
      {
        name: "A",
        broke: true,
        points: 2,
        turns: [
          { inning: 1, total: 0, onePoint: 0, twoPoint: 0 },
          { inning: 2, total: 2, onePoint: 0, twoPoint: 1 },
        ],
      },
      {
        name: "B",
        broke: false,
        points: 1,
        turns: [
          { inning: 1, total: 1, onePoint: 1, twoPoint: 0 },
        ],
      },
    ],
  };
  const base = { ...data, totals: [[2, 1]] };
  const aInning2 = { ...shot, inning: 2, before: [0, 1], after: [2, 1] };
  assert.equal(checkedReplay({ ...base, shots: [aInning2] }, data.code, [twoInningSet]).shots.length, 1);
  assert.equal(checkedReplay({ ...base, shots: [{ ...aInning2, before: [0, 0], after: [2, 0] }] }, data.code, [twoInningSet]), null);
  const bInning1 = { ...shot, player: 1, inning: 1, twos: 0, total: 1, before: [0, 0], after: [0, 1] };
  assert.equal(checkedReplay({ ...base, shots: [bInning1] }, data.code, [twoInningSet]).shots.length, 1);
  assert.equal(checkedReplay({ ...base, shots: [{ ...bInning1, before: [1, 0], after: [1, 1] }] }, data.code, [twoInningSet]), null);
});

test("replay catalog works without Neon and rejects modified blob bytes", async () => {
  const previous = process.env.PBA_OFFLINE;
  process.env.PBA_OFFLINE = "1";
  const original = globalThis.fetch;
  try {
    const rows = await replayLibrary();
    assert.ok(rows.length >= 5);
    for (const row of rows) {
      assert.match(row.tourCode, /^\d+$/);
      assert.ok(row.tourTitle && row.names.length === 2 && row.linked > 0);
      assert.equal(replayPath(row.code), row.url);
      assert.equal((await findReplay(row.code)).digest, row.digest);
    }
    assert.equal(await findReplay("../99885"), null);
    globalThis.fetch = async () => new Response("tampered");
    await assert.rejects(readReplay(rows[0]), /Corrupt replay/);
  } finally {
    globalThis.fetch = original;
    if (previous === undefined) delete process.env.PBA_OFFLINE;
    else process.env.PBA_OFFLINE = previous;
  }
});

test("catalog outages preserve known replays and retry unknown codes after backoff", async t => {
  const { neonConfig } = await import("@neondatabase/serverless");
  const { findReplay } = await import("../src/lib/replay-store.ts?outage");
  const original = neonConfig.fetchFunction;
  const env = process.env;
  process.env = { ...env, NEON_LINK: "postgresql://mock:mock@ep-test.us-east-2.aws.neon.tech/mock", PBA_OFFLINE: "0" };
  t.after(() => { neonConfig.fetchFunction = original; process.env = env; });
  let calls = 0;
  const now = Date.now();
  const clock = t.mock.method(Date, "now", () => now);
  neonConfig.fetchFunction = async () => {
    if (++calls === 1) throw Error("offline");
    return Response.json({ rows: [], fields: [] });
  };
  await assert.rejects(findReplay("111111", true), /unavailable/);
  assert.equal((await findReplay("99885", true)).code, "99885");
  assert.equal(await findReplay("111111"), null);
  assert.equal(calls, 1);
  clock.mock.mockImplementation(() => now + 31000);
  assert.equal(await findReplay("111111", true), null);
  assert.equal(calls, 2);
});
