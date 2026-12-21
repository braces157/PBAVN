import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

// Intercept node:https, next/cache, and extensionless TS imports inside src/lib/.
const fakeHttpsSource = `
import { EventEmitter } from "node:events";
export class Agent { constructor() {} }
export function request(options, onResponse) {
  const req = new EventEmitter();
  req.write = () => {};
  req.destroy = (err) => { req.emit("error", err); };
  req.end = () => {
    const handler = globalThis.__onTranslateRequest;
    if (handler) handler(options, req, onResponse);
  };
  return req;
}
`;

const hook = `
const fakeHttpsUrl = "data:text/javascript," + encodeURIComponent(${JSON.stringify(fakeHttpsSource)});
const fakeCacheUrl = "data:text/javascript,export const unstable_cache = (fn) => fn;";
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "node:https") {
    return { url: fakeHttpsUrl, shortCircuit: true };
  }
  if (specifier === "next/cache") {
    return { url: fakeCacheUrl, shortCircuit: true };
  }
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (specifier.startsWith(".") && !/\\.[a-z]+$/i.test(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    throw err;
  }
}
`;

register("data:text/javascript," + encodeURIComponent(hook));

function makeResponse(status, body) {
  const res = {
    statusCode: status,
    complete: true,
    handlers: new Map(),
    on(event, fn) {
      this.handlers.set(event, fn);
      return this;
    },
    destroy() {},
  };
  queueMicrotask(() => {
    res.handlers.get("data")?.(Buffer.from(body, "utf8"));
    res.handlers.get("end")?.();
  });
  return res;
}

const { translateKoToEn, translateArticleFull, translateHtmlKoToEn, translatePlainTitles } = await import("../src/lib/translate.ts");

function withFakeClock(t) {
  const realNow = Date.now;
  const realSetTimeout = globalThis.setTimeout;
  const realClearTimeout = globalThis.clearTimeout;
  let now = 1_000_000;
  const timeouts = [];
  Date.now = () => now;
  globalThis.setTimeout = (fn, ms = 0, ...args) => {
    const handle = { fn, ms, args, cleared: false };
    timeouts.push(handle);
    return handle;
  };
  globalThis.clearTimeout = (handle) => {
    if (handle && typeof handle === "object") handle.cleared = true;
  };
  t.after(() => {
    Date.now = realNow;
    globalThis.setTimeout = realSetTimeout;
    globalThis.clearTimeout = realClearTimeout;
  });
  return {
    advance(ms) { now += ms; },
    lastTimeout() { return timeouts.at(-1); },
    resetTimeouts() { timeouts.length = 0; },
    get now() { return now; },
  };
}

test("free-provider chain clamps each request timeout to SINGLE_BUDGET_MS", async (t) => {
  const clock = withFakeClock(t);
  const start = clock.now;
  const calls = [];
  globalThis.__onTranslateRequest = (options) => {
    const timer = clock.lastTimeout();
    calls.push({ host: options.hostname, timeoutMs: timer.ms });
    // Simulate near-full 5.9s stalls on the first two free providers, then full hang on the third.
    queueMicrotask(() => {
      const elapsed = calls.length <= 2 ? Math.min(5900, timer.ms) : timer.ms;
      clock.advance(elapsed);
      timer.fn(...timer.args);
    });
  };
  delete process.env.GOOGLE_TRANSLATE_API_KEY;
  delete process.env.DEEPL_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const input = "당구 테스트 문장입니다";
  const out = await translateKoToEn(input);
  assert.equal(out, input);
  assert.deepEqual(calls.map((c) => c.host), [
    "translate.googleapis.com",
    "simplytranslate.org",
    "api.mymemory.translated.net",
  ]);
  assert.equal(calls[0].timeoutMs, 6000);
  assert.equal(calls[1].timeoutMs, 6000);
  assert.equal(calls[2].timeoutMs, 200);
  assert.equal(clock.now - start, 12000);
});

test("two tail-budget timeouts do not trip cooldown on myMemory", async (t) => {
  const clock = withFakeClock(t);
  clock.advance(180_000);
  const myMemoryTimeouts = [];
  let attempt = 0;
  globalThis.__onTranslateRequest = (options, _req, onResponse) => {
    const timer = clock.lastTimeout();
    if (options.hostname === "api.mymemory.translated.net") {
      myMemoryTimeouts.push(timer.ms);
      queueMicrotask(() => {
        clock.advance(timer.ms);
        timer.fn(...timer.args);
      });
      return;
    }
    if (options.hostname === "translate.googleapis.com") {
      // Spend 5900ms on gtx on the first two runs so myMemory gets a 200ms tail budget.
      if (attempt < 2) {
        queueMicrotask(() => {
          clock.advance(5900);
          onResponse(makeResponse(404, "not found"));
        });
      } else {
        onResponse(makeResponse(404, "not found"));
      }
      return;
    }
    if (options.hostname === "simplytranslate.org") {
      if (attempt < 2) {
        queueMicrotask(() => {
          clock.advance(5900);
          onResponse(makeResponse(404, "not found"));
        });
      } else {
        onResponse(makeResponse(404, "not found"));
      }
      return;
    }
  };

  for (let i = 0; i < 3; i++) {
    attempt = i;
    await translateKoToEn(`꼬리 예산 테스트 ${i}`);
  }
  assert.deepEqual(myMemoryTimeouts, [200, 200, 6000]);
});

test("repeated 5xx cools down provider; success resets streak", async (t) => {
  const clock = withFakeClock(t);
  // Advance past any cooldown from the previous test and clear gtx's prior failure streak with one success.
  clock.advance(180_000);
  const seen = [];
  let gtxStatus = 200;
  globalThis.__onTranslateRequest = (options, _req, onResponse) => {
    seen.push(options.hostname);
    if (options.hostname === "translate.googleapis.com") {
      if (gtxStatus === 200) {
        onResponse(makeResponse(200, JSON.stringify([[["Reset ok"]]])));
      } else {
        onResponse(makeResponse(gtxStatus, "unavailable"));
      }
      return;
    }
    if (options.hostname === "simplytranslate.org") {
      onResponse(makeResponse(200, JSON.stringify({ translated_text: "Hello billiards" })));
      return;
    }
    onResponse(makeResponse(503, "unavailable"));
  };

  assert.equal(await translateKoToEn("초기화 문장 테스트"), "Reset ok");
  assert.deepEqual(seen, ["translate.googleapis.com"]);

  gtxStatus = 503;
  seen.length = 0;
  assert.equal(await translateKoToEn("첫번째 문장 테스트"), "Hello billiards");
  assert.deepEqual(seen, ["translate.googleapis.com", "simplytranslate.org"]);

  seen.length = 0;
  assert.equal(await translateKoToEn("두번째 문장 테스트"), "Hello billiards");
  assert.deepEqual(seen, ["translate.googleapis.com", "simplytranslate.org"]);

  // Third request skips gtx because 2 consecutive 503s tripped the 30s cooldown.
  seen.length = 0;
  assert.equal(await translateKoToEn("세번째 문장 테스트"), "Hello billiards");
  assert.deepEqual(seen, ["simplytranslate.org"]);
});

test("paid provider path stops once SINGLE_BUDGET_MS is exhausted", async (t) => {
  const clock = withFakeClock(t);
  clock.advance(180_000);
  const start = clock.now;
  const calls = [];
  process.env.GOOGLE_TRANSLATE_API_KEY = "fake-google-key";
  process.env.DEEPL_API_KEY = "fake-deepl-key:fx";
  process.env.GEMINI_API_KEY = "fake-gemini-key";
  t.after(() => {
    delete process.env.GOOGLE_TRANSLATE_API_KEY;
    delete process.env.DEEPL_API_KEY;
    delete process.env.GEMINI_API_KEY;
  });

  globalThis.__onTranslateRequest = (options) => {
    const timer = clock.lastTimeout();
    calls.push({ host: options.hostname, timeoutMs: timer.ms });
    queueMicrotask(() => {
      clock.advance(timer.ms);
      timer.fn(...timer.args);
    });
  };

  const input = "유료 번역기 예산 테스트";
  assert.equal(await translateKoToEn(input), input);
  // Google (6000ms) + DeepL (6000ms) consume the full 12s budget; Gemini and free providers are skipped.
  assert.deepEqual(calls.map((c) => c.host), [
    "translation.googleapis.com",
    "api-free.deepl.com",
  ]);
  assert.equal(clock.now - start, 12000);
});

test("article cleanup is idempotent and changes only text nodes", async () => {
  const tag = '<img alt="a > Srong Pheavy" src="https://example.org/Hwons.jpg">';
  const article = { title: "Srong Pheavy" };
  const result = await translateArticleFull(article, tag + "<p>Srong Pheavy · Hwons · Hanacard</p>");
  assert.equal(result.article.title, "Sruong Pheavy");
  assert.equal(result.body, tag + "<p>Sruong Pheavy · Huons · Hana Card</p>");
  assert.deepEqual(await translateArticleFull(result.article, result.body), result);
});

test("concurrent HTML translations share a request and escape only provider text", async (t) => {
  const hosts = [];
  process.env.GOOGLE_TRANSLATE_API_KEY = "fake-google-key";
  t.after(() => {
    delete process.env.GOOGLE_TRANSLATE_API_KEY;
    delete globalThis.__onTranslateRequest;
  });
  globalThis.__onTranslateRequest = (options, _req, onResponse) => {
    hosts.push(options.hostname);
    const translatedText = "A &amp; B &lt;C&gt;";
    onResponse(makeResponse(200, JSON.stringify({ data: { translations: [{ translatedText }] } })));
  };

  const tag = '<p title="한국어 > Hwons">';
  const html = tag + " 첫 경기 </p><b>첫 경기</b>";
  const expected = tag + " A &amp; B &lt;C&gt; </p><b>A &amp; B &lt;C&gt;</b>";
  assert.deepEqual(await Promise.all([translateHtmlKoToEn(html), translateHtmlKoToEn(html)]), [expected, expected]);
  assert.equal(await translateHtmlKoToEn(html), expected);
  assert.deepEqual(await translatePlainTitles(["첫 경기", "Hwons"]), ["A & B <C>", "Huons"]);
  assert.deepEqual(hosts, ["translation.googleapis.com"]);
});
