import assert from "node:assert/strict";
import test from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { collectDirectory, readDirectory, syncDirectory } from "../src/lib/pba/directory.ts";

const player = MemCode => ({ MemCode, PlayerNameEN: "Player " + MemCode });
const page = (...codes) => ({ list: codes.map(player), total: 3 });
process.env.NEON_LINK = "postgresql://mock:mock@ep-test.us-east-2.aws.neon.tech/mock";

test("directory queries work when the page renderer rejects uncached fetch", async t => {
  const original = getGlobalDispatcher();
  const mock = new MockAgent();
  mock.disableNetConnect();
  setGlobalDispatcher(mock);
  t.after(async () => {
    setGlobalDispatcher(original);
    await mock.close();
  });
  t.mock.method(globalThis, "fetch", () => { throw Error("DYNAMIC_SERVER_USAGE"); });
  mock.get("https://api.us-east-2.aws.neon.tech")
    .intercept({ method: "POST", path: "/sql" })
    .reply(200, {
      fields: [{ name: "tcnt", dataTypeID: 23 }, { name: "MemCode", dataTypeID: 25 }],
      rows: [["1", "A"]],
    });
  assert.equal((await readDirectory())[0].MemCode, "A");
});

test("directory loads every page in order, including a short final page", async () => {
  const requested = [];
  const rows = await collectDirectory(async n => {
    requested.push(n);
    return n === 1 ? page("A", "B") : page("C");
  });
  assert.deepEqual(requested, [1, 2]);
  assert.deepEqual(rows.map(p => p.MemCode), ["A", "B", "C"]);
});

test("rejects partial, repeated, inconsistent and invalid directory pages", async () => {
  for (const last of [page(), page("A"), page(""), page("C","D"), { ...page("C"), total: 4 }]) {
    await assert.rejects(collectDirectory(async n => n === 1 ? page("A","B") : last));
  }
  await assert.rejects(collectDirectory(async () => ({ total: 0, list: [] })));
  await assert.rejects(collectDirectory(async () => ({ total: 1, list: [{ MemCode: "A" }] })));
});

test("a skipped or failed sync cannot publish a partial roster", async t => {
  const original = neonConfig.fetchFunction;
  t.after(() => { neonConfig.fetchFunction = original; });
  const reply = (name, values) => Response.json({
    fields: [{ name, dataTypeID: 23 }],
    rows: values.map(value => [String(value)]),
  });
  let calls = 0;
  neonConfig.fetchFunction = async () => {
    calls++;
    return reply("id", calls === 1 ? [] : [1]);
  };
  assert.equal(await syncDirectory(() => assert.fail("another worker owns the sync")), false);
  await assert.rejects(syncDirectory(async n => n === 1 ? page("A", "B") : page()), /Incomplete/);
  assert.equal(calls, 2, "neither attempt should reach the publish query");

  neonConfig.fetchFunction = async () => reply("tcnt", [3, 3]);
  await assert.rejects(readDirectory(), /incomplete/);
});
