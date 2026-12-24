// Drives the running site in a real browser and asserts the interactions that
// matter: table sorting, row navigation, header search, and no horizontal
// overflow at phone width.
//
//   npm run build && npm start     # in one terminal
//   npm run verify                 # in another
//
// Launches its own headless Chrome, so nothing needs to be running beforehand.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.VERIFY_BASE_URL ?? "http://127.0.0.1:3100";
const CDP_PORT = 9222;
const CDP = `http://127.0.0.1:${CDP_PORT}`;

const CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);

const browserPath = CANDIDATES.find((candidate) => existsSync(candidate));
if (!browserPath) {
  console.error("No Chrome or Edge found. Set CHROME_PATH to a Chromium binary.");
  process.exit(1);
}

const reachable = await fetch(`${BASE}/api/search-index`).then(
  (response) => response.ok,
  () => false,
);
if (!reachable) {
  console.error(`No server at ${BASE}. Run "npm run build && npm start" first.`);
  process.exit(1);
}

// A fresh profile per run. A reused one holds a SingletonLock from any previous
// browser that did not shut down cleanly, and a new Chrome can then hand the
// launch to the stale instance, or give up, without ever opening the port. The
// directory is removed on the way out so repeated local runs start clean too.
//
// `tmpdir()` and not `process.env.TEMP`: TEMP and TMPDIR are unset on a GitHub
// ubuntu runner, so TEMP alone resolved every run to the same /tmp path on every
// machine.
const profileDir = mkdtempSync(join(tmpdir(), "pba-verify-"));

const browser = spawn(
  browserPath,
  [
    "--headless=new",
    "--disable-gpu",
    // Not every runner gives /dev/shm its full size, and a browser that runs out
    // of it dies without saying so. Costs nothing where it is not the problem.
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${profileDir}`,
    "about:blank",
  ],
  // Chrome's own output is the only evidence there is when it never opens the
  // port, so it is kept. Ignoring it made an earlier failure here unreadable.
  { stdio: ["ignore", "pipe", "pipe"], detached: false },
);

// Kept in memory, not echoed: on Linux the useful lines are short, but a Windows
// Chrome repeats a dozen updater warnings a second and drowns the check results.
// Everything is still printed if the browser fails to start, which is the only
// time it is read.
const browserOutput = [];
for (const stream of [browser.stdout, browser.stderr]) {
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => browserOutput.push(chunk));
}

let exited = null;
browser.on("exit", (code, signal) => {
  exited = signal ?? code;
});

const stopBrowser = () => {
  try {
    browser.kill();
  } catch {
    /* already gone */
  }
  // Best effort. The kill is asynchronous, so on Windows the profile's files are
  // still held open at this point and the removal fails with EPERM. Clearing it
  // is housekeeping; letting it throw from an exit handler would turn a run whose
  // checks all passed into exit code 1, which is the opposite of what this
  // reports.
  try {
    rmSync(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    /* the OS will get to it */
  }
};
process.on("exit", stopBrowser);

async function waitForCdp() {
  // 60 s, not 10: the second a busy runner takes to start the graphics stack is
  // not a property of the site, and a launch that is merely slow is not a
  // failure. A browser that dies is reported immediately rather than waited out.
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (exited !== null) {
      throw new Error(
        `Chrome exited (${exited}) before opening a debugging port.\n${browserOutput.join("").slice(-4000)}`,
      );
    }
    try {
      const version = await fetch(`${CDP}/json/version`);
      if (version.ok) return version.json();
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(
    `Chrome did not expose a debugging port within 60 s.\n${browserOutput.join("").slice(-4000)}`,
  );
}

await waitForCdp();

const targets = await (await fetch(`${CDP}/json/list`)).json();
const page = targets.find((target) => target.type === "page");
if (!page) throw new Error("No page target");

const ws = new WebSocket(page.webSocketDebuggerUrl);
let nextId = 1;
const pending = new Map();
ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
});
await new Promise((resolve) => ws.addEventListener("open", resolve));

const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

const evaluate = async (expression) => {
  const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.result?.exceptionDetails) throw new Error(JSON.stringify(result.result.exceptionDetails).slice(0, 300));
  return result.result?.result?.value;
};

const navigate = async (path, settle = 3500) => {
  await send("Page.navigate", { url: `${BASE}${path}` });
  await new Promise((resolve) => setTimeout(resolve, settle));
};

/**
 * Poll a page expression until it is truthy, or give up.
 *
 * Every page here reads a live upstream API, so a fixed sleep measures how fast
 * the association's server answered, not whether the page works. A runner in
 * Virginia took longer than 3.5 s to fill the team-league table and the check
 * failed on a page that renders correctly. The assertion is unchanged; only the
 * moment it is read moved.
 */
const waitFor = async (expression, timeout = 25_000) => {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    try {
      last = await evaluate(expression);
    } catch {
      last = null;
    }
    if (last) return last;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return last;
};

const viewport = (width, height, mobile) =>
  send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });

const results = [];
const check = (name, pass, detail) => {
  results.push(pass);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

await send("Page.enable");
await send("Runtime.enable");
await viewport(1440, 1000, false);

await navigate("/players");
check("desktop players has a single visible filter panel", await evaluate(`
  document.querySelectorAll('#player-filters').length === 1 &&
  document.querySelector('#player-filters').clientHeight > 0
`));
// Hold the lazy search scripts while typing from the directory filter.
await send("Fetch.enable", { patterns: [{ resourceType: "Script" }] });
await evaluate(`document.querySelector('input[name="q"]').focus()`);
await send("Input.dispatchKeyEvent", {
  type: "keyDown", key: "k", code: "KeyK", modifiers: 2, windowsVirtualKeyCode: 75,
});
await waitFor(`document.activeElement.closest('[role="dialog"]') !== null`, 3000);
await send("Input.insertText", { text: "kim" });
check("cold search keeps typed text out of the directory filter", await evaluate(`
  document.activeElement.value === "kim" && document.querySelector('input[name="q"]').value === ""
`));
await send("Fetch.disable");
check("search keeps focus and text when the download finishes", await waitFor(`
  document.activeElement.getAttribute("role") === "combobox" && document.activeElement.value === "kim"
`, 8000));
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
check("closing search returns to the original filter", await waitFor(`
  document.activeElement.matches('input[name="q"]') && !document.querySelector('[role="dialog"]')
`, 3000));
await evaluate(`document.querySelector('main a[href*="league=LPBA1"]')?.click()`);
check("cached player directory can navigate to another circuit", await waitFor(`
  location.search.includes("league=LPBA1") &&
  !!document.querySelector('main a[aria-current="page"][href*="league=LPBA1"]')
`));
await navigate("/rankings");
await evaluate(`document.querySelector('main a[href*="league=LPBA1"]')?.click()`);
check("ranking filters reach the LPBA standings", await waitFor(`
  document.querySelector('main h1')?.textContent.includes("LPBA")
`));

await navigate("/rankings");
const before = await waitFor(`
  [...document.querySelectorAll('table.stat-table tbody tr')].slice(0, 3)
    .map(row => row.querySelectorAll('td')[1]?.textContent.trim())
`);
const clicked = await evaluate(`
  (() => {
    const other = document.querySelector('table.stat-table th[aria-sort="none"] button');
    if (!other) return false;
    other.click();
    return other.textContent.trim();
  })()
`);
await new Promise((resolve) => setTimeout(resolve, 700));
const after = await evaluate(`
  [...document.querySelectorAll('table.stat-table tbody tr')].slice(0, 3)
    .map(row => row.querySelectorAll('td')[1]?.textContent.trim())
`);
check(
  "sorting a column reorders the table",
  clicked !== false && JSON.stringify(before) !== JSON.stringify(after),
  `${clicked}: ${before?.[0]} -> ${after?.[0]}`,
);

await navigate("/rankings");
const quocSpace = await evaluate(`
  (() => {
    const input = document.querySelector('main input[type="search"], main input[type="text"], main input:not([type])');
    if (!input) return -1;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Quoc Nguyen');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()
`);
await new Promise((resolve) => setTimeout(resolve, 400));
const quocSpaceRows = await evaluate(`document.querySelectorAll('table.stat-table tbody tr').length`);
await evaluate(`
  (() => {
    const input = document.querySelector('main input[type="search"], main input[type="text"], main input:not([type])');
    if (!input) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Quoc-Nguyen');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()
`);
await new Promise((resolve) => setTimeout(resolve, 400));
const quocHyphenRows = await evaluate(`document.querySelectorAll('table.stat-table tbody tr').length`);
check(
  "rankings search treats spaced and hyphenated names identically (PBA-26)",
  quocSpace === true && quocHyphenRows > 0 && quocHyphenRows < 10 && quocSpaceRows === quocHyphenRows,
  `space=${quocSpaceRows}, hyphen=${quocHyphenRows}`,
);

await navigate("/rankings");
const target = await evaluate(`
  (() => {
    const cell = document.querySelector('table.stat-table tbody tr').querySelectorAll('td')[3];
    const box = cell.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  })()
`);
for (const type of ["mousePressed", "mouseReleased"]) {
  await send("Input.dispatchMouseEvent", { type, x: target.x, y: target.y, button: "left", clickCount: 1 });
}
await new Promise((resolve) => setTimeout(resolve, 3000));
const path = await evaluate("location.pathname");
check("clicking a non-link cell opens the detail page", /^\/players\//.test(path ?? ""), path);

await navigate("/");
check("the cached homepage still requests the live feed", await waitFor(`
  performance.getEntriesByType("resource").some(entry => new URL(entry.name).pathname === "/api/live")
`));
await waitFor(
  `location.pathname === "/" && document.readyState === "complete" && Boolean(document.querySelector('[data-search-trigger="desktop"], button[aria-label="Search players"], input[role="combobox"]'))`,
);
await evaluate(`
  (() => {
    const existing = document.querySelector('input[role="combobox"]');
    if (existing) {
      existing.focus();
      return true;
    }
    const trigger =
      document.querySelector('[data-search-trigger="desktop"]') ||
      document.querySelector('button[aria-label="Search players"]');
    if (trigger) trigger.click();
    return Boolean(trigger);
  })()
`);
await waitFor(`Boolean(document.querySelector('input[role="combobox"]'))`, 8000);
await evaluate(`document.querySelector('input[role="combobox"]')?.focus()`);
await new Promise((resolve) => setTimeout(resolve, 800));
for (const character of "gayoung") {
  await send("Input.dispatchKeyEvent", { type: "char", text: character });
  await new Promise((resolve) => setTimeout(resolve, 60));
}
const options = await waitFor(`
  (() => {
    const items = [...document.querySelectorAll('[role="option"]')]
      .map(o => o.textContent.replace(/\\s+/g, ' ').trim())
      .slice(0, 3);
    return items.length > 0 ? items : null;
  })()
`);
check("header search suggests players", Array.isArray(options) && options.length > 0, options?.[0]);
check("search ignores the hyphen in a name", /Ga-young KIM/i.test(options?.[0] ?? ""), options?.[0]);

await send("Input.dispatchKeyEvent", {
  type: "keyDown",
  key: "Escape",
  code: "Escape",
  windowsVirtualKeyCode: 27,
  nativeVirtualKeyCode: 27,
});
await send("Input.dispatchKeyEvent", {
  type: "keyUp",
  key: "Escape",
  code: "Escape",
  windowsVirtualKeyCode: 27,
  nativeVirtualKeyCode: 27,
});
await new Promise((resolve) => setTimeout(resolve, 350));
const escCheck = await evaluate(`
  (() => ({
    open: Boolean(document.querySelector('[role="dialog"]')),
    restoredToTrigger: document.activeElement?.getAttribute?.('data-search-trigger') === 'desktop',
  }))()
`);
check(
  "Escape closes header search and restores focus to trigger (PBA-39)",
  escCheck.open === false && escCheck.restoredToTrigger === true,
  JSON.stringify(escCheck),
);

await navigate("/teams/players");
const teamLinks = await waitFor(
  `document.querySelectorAll('table.stat-table tbody tr a[href^="/players/"]').length || 0`,
);
check("team league rows link to player profiles", teamLinks > 0, `${teamLinks} links`);

// A match card is the deepest view on the site: sets, then every turn.
await navigate("/matches/98885?tour=271&seq=tour2026051210390860&round=Final", 6000);
const setPanels = await waitFor(`document.querySelectorAll('section[id^="set-"]').length || 0`);
check("a match card renders a panel per set", setPanels >= 5, `${setPanels} sets`);

const turnRows = await waitFor(`
  [...document.querySelectorAll('section[id^="set-"] table tbody')]
    .reduce((total, body) => total + body.querySelectorAll('tr').length, 0)
`);
check("every set publishes its turn-by-turn rows", turnRows > 50, `${turnRows} turns`);

const cardScore = await evaluate(`document.querySelector('dl dd .tnum')?.textContent?.trim()`);
check("the card leads with the sets won", /\d/.test(cardScore ?? ""), cardScore);

// The event page opens on the latest rounds of the draw. The full tree is one
// click away on ?all=1, and that page is the only route into any match card.
await navigate("/schedule/tour2026051210390860", 8000);
const cardLinks = await waitFor(`document.querySelectorAll('a[href^="/matches/"]').length || 0`);
check("an event page links its latest rounds to their cards", cardLinks > 0, `${cardLinks} cards`);
await navigate("/schedule/tour2026051210390860?all=1", 8000);
const allCardLinks = await waitFor(`document.querySelectorAll('a[href^="/matches/"]').length || 0`);
check("the event's full draw links every match card", allCardLinks > 20, `${allCardLinks} cards`);

// A team-league event has no bracket on the scoring terminal: its MATCH_CODE is
// the team-league round code, and the same number on the scoring terminal is a
// finished tour from years ago. The page must show that round's fixtures.
await navigate("/schedule/tour2026061613163363", 8000);
const teamFixtureLinks = await waitFor(
  `document.querySelectorAll('a[href^="/teams/matches/"]').length || 0`,
);
const strayCards = await evaluate(`document.querySelectorAll('a[href^="/matches/"]').length || 0`);
check(
  "a team-league event links its round fixtures, not tour brackets",
  teamFixtureLinks > 0 && strayCards === 0,
  `${teamFixtureLinks} fixtures, ${strayCards} stray cards`,
);

// The period-stats table is the widest stats surface on the site.
await navigate("/records?stat=bankShotRate", 5000);
const periodRows = await waitFor(`
  [...document.querySelectorAll('table')]
    .some(table => table.querySelectorAll('tbody tr').length > 10)
`);
check("the season form table ranks more than ten players", periodRows === true, String(periodRows));
const prefetchedProfiles = await evaluate(`
  performance.getEntriesByType("resource").filter(entry => {
    const url = new URL(entry.name);
    return url.pathname.startsWith("/players/M") && url.searchParams.has("_rsc");
  }).length
`);
check("the records table avoids fetching every visible profile", prefetchedProfiles <= 2, String(prefetchedProfiles));

// The player history table is the natural route into any recorded match.
await navigate("/players/M0017111/matches", 8000);
const historyRows = await waitFor(
  `document.querySelectorAll('table.stat-table a[href^="/matches/"]').length || 0`,
);
check("the player history table links rows into match cards", historyRows > 0, `${historyRows} rows`);

// The fixtures page lands on the round in play with nothing touched.
await navigate("/teams/matches", 8000);
const fixtureCards = await waitFor(
  `document.querySelectorAll('a[href^="/teams/matches/"]').length || 0`,
);
check("the fixtures page lands on the live round with fixtures", fixtureCards > 0, `${fixtureCards} fixtures`);

// A bout page is the team league's deepest view: one panel per set.
await navigate("/teams/matches/38?season=2026&round=93", 8000);
const boutPanels = await waitFor(`document.querySelectorAll('[id^="set-"]').length || 0`);
check("a fixture page renders one panel per bout", boutPanels >= 5, `${boutPanels} bouts`);

await viewport(390, 844, true);
for (const route of [
  "/",
  "/live",
  "/players",
  "/rankings",
  "/schedule",
  "/umb",
  "/compare",
  "/about",
  "/teams",
  "/teams/players",
  "/teams/matches",
  "/teams/matches/38?season=2026&round=93",
  "/players/M0017111",
  "/players/M0017111/matches",
  "/records",
  "/matches/98885",
  "/schedule/tour2026051210390860",
  "/schedule/tour2026061613163363",
]) {
  await navigate(route, 4000);
  if (route === "/players") {
    const closed = await evaluate(`document.getElementById("player-filters")?.clientHeight === 0`);
    await evaluate(`document.querySelector('button[aria-controls="player-filters"]')?.click()`);
    check("mobile player filters expand", closed && await waitFor(`
      document.getElementById("player-filters")?.clientHeight > 0
    `));
  }
  if (route === "/schedule") {
    check("one responsive date rail keeps the selected day visible", await evaluate(`
      (() => {
        const rails = document.querySelectorAll('nav[aria-label="Dates"]');
        const selected = rails[0]?.querySelector('[aria-current="date"]')?.getBoundingClientRect();
        return rails.length === 1 && selected && selected.left >= 0 && selected.right <= innerWidth;
      })()
    `));
  }
  if (route === "/umb") {
    const catalog = `document.querySelector('section[aria-label="UMB tournament catalog"]')`;
    const expand = `[...${catalog}.querySelectorAll("button")].find(b => b.textContent.startsWith("Show all "))`;
    const total = await evaluate(`Number(${catalog}?.querySelector('[aria-label="Filter by status"] button span:last-child')?.textContent) || 0`);
    if (total > 12) {
      const rows = `${catalog}.querySelectorAll('a[href^="/umb/tournaments/"]').length`;
      check("UMB initially renders a short archive", await evaluate(`${rows} === 12`));
      await evaluate(`${expand}?.click()`);
      check("the full UMB archive opens on demand", await waitFor(`${rows} === ${total}`));
    }
  }
  if (route === "/players/M0017111") {
    check("player profile prioritizes the portrait", await waitFor(`
      !!document.querySelector('#overview img[fetchpriority="high"]')
    `));
    await evaluate(`(() => {
      const select = document.querySelector('#season select[aria-label="Season"]');
      if (!select) return;
      select.value = "2025";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
    check("switching seasons updates the player statistics", await waitFor(`
      location.search.includes("season=2025") && document.querySelector('#season h2')?.textContent.includes("2025")
    `));
  }
  const overflow = await evaluate(`
    (() => {
      document.documentElement.style.overflowX = 'visible';
      document.body.style.overflowX = 'visible';
      return {
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      };
    })()
  `);
  check(
    `no horizontal overflow at 390px on ${route}`,
    overflow.scroll <= overflow.client + 1,
    `${overflow.scroll}/${overflow.client}`,
  );
}

await viewport(320, 720, true);
for (const route of ["/", "/rankings", "/schedule", "/umb", "/compare"]) {
  await navigate(route, 3500);
  const overflow = await evaluate(`
    (() => {
      document.documentElement.style.overflowX = 'visible';
      document.body.style.overflowX = 'visible';
      return {
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      };
    })()
  `);
  check(
    `no horizontal overflow at 320px on ${route}`,
    overflow.scroll <= overflow.client + 1,
    `${overflow.scroll}/${overflow.client}`,
  );
}

ws.close();
const failed = results.filter((pass) => !pass).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
stopBrowser();
process.exit(failed === 0 ? 0 : 1);
