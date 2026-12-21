// Executable architectural & boundary invariants.
//
//   npm run test:arch
//
// Enforces the structural, transport, design-token, deployment, and fixture
// contracts that previously lived only as prose across CONTRIBUTING.md,
// DESIGN.md, DEPLOY.md, docs/DATA.md, and tests/fixtures/README.md.

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

let passed = 0;
const failures = [];

function check(name, run) {
  try {
    run();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL  ${name}\n      ${String(error.message).split("\n")[0]}`);
  }
}

function walk(dir, predicate = () => true) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      out.push(...walk(full, predicate));
    } else if (predicate(full)) {
      out.push(full);
    }
  }
  return out;
}

const rel = (abs) => relative(root, abs).replace(/\\/g, "/");
const read = (relPath) => readFileSync(join(root, relPath), "utf8");

const srcFiles = walk(join(root, "src"), (p) => /\.(ts|tsx)$/.test(p));
const scriptFiles = walk(join(root, "scripts"), (p) => /\.(mjs|js|ts)$/.test(p));
const componentFiles = walk(join(root, "src", "components"), (p) => /\.(ts|tsx)$/.test(p));
const uiFiles = walk(join(root, "src", "components", "ui"), (p) => /\.(ts|tsx)$/.test(p));
const parseFiles = [
  ...walk(join(root, "src", "lib", "pba"), (p) => /-parse\.ts$/.test(p)),
  ...walk(join(root, "src", "lib", "umb"), (p) => /-parse\.ts$/.test(p)),
];

function isClientFile(source) {
  return /^\s*["']use client["']\s*;?/m.test(source.slice(0, 200));
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

// 1. Pure parser boundary: *-parse.ts modules must have zero transport/Next/Node runtime imports.
check("pure *-parse.ts modules (PBA & UMB) have zero transport, Next, or Node runtime imports", () => {
  assert.ok(parseFiles.length >= 9, `expected >=9 parser modules, got ${parseFiles.length}`);
  const violations = [];
  for (const file of parseFiles) {
    const src = stripComments(readFileSync(file, "utf8"));
    const imports = [
      ...src.matchAll(/^\s*(?:import|export)\s+(?!type\b)[\s\S]*?\s+from\s+["']([^"']+)["']/gm),
      ...src.matchAll(/^\s*import\s+["']([^"']+)["']/gm),
      ...src.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g),
    ];
    for (const [, specifier] of imports) {
      const allowed = specifier.endsWith("-parse") || specifier.endsWith("-parse.ts");
      if (!allowed) {
        violations.push(`${rel(file)} imports "${specifier}"`);
      }
    }
  }
  assert.deepEqual(violations, [], violations.join("; "));
});

// 2. TLS verification is never disabled anywhere in src/ or scripts/.
check("TLS verification is never disabled (rejectUnauthorized: false / NODE_TLS_REJECT_UNAUTHORIZED)", () => {
  const violations = [];
  for (const file of [...srcFiles, ...scriptFiles]) {
    if (rel(file) === "scripts/test-architecture.mjs") continue;
    const src = stripComments(readFileSync(file, "utf8"));
    if (/rejectUnauthorized\s*:\s*false/.test(src) || /NODE_TLS_REJECT_UNAUTHORIZED/.test(src)) {
      violations.push(rel(file));
    }
  }
  assert.deepEqual(violations, [], `TLS bypass found in: ${violations.join(", ")}`);
});

// 3. Transport security contract in src/lib/pba/http.ts.
check("src/lib/pba/http.ts pins rejectUnauthorized: true and restricts plain HTTP to team.pbatour.org", () => {
  const httpSrc = read("src/lib/pba/http.ts");
  assert.match(httpSrc, /rejectUnauthorized:\s*true/);
  assert.match(httpSrc, /ALLOWED_UPSTREAM_HOSTS/);
  assert.match(httpSrc, /GLOBALSIGN_GCCR46_ALPHASSLCA2025_PEM/);
  assert.match(httpSrc, /parsed\.protocol\s*===\s*["']http:["']\s*&&\s*host\s*===\s*["']team\.pbatour\.org["']/);
});

// 4. No CORS / server-only upstream: client modules must never fetch() upstream hosts directly.
check("client modules never fetch() PBA or UMB upstream hosts directly", () => {
  const violations = [];
  const upstreamHost = /fetch\s*\([^)]*(?:pbatour\.org|cuesco\.net|cueuny\.com|sooplive\.com|sooplive\.co\.kr|umb-carom\.org)/i;
  for (const file of srcFiles) {
    const raw = readFileSync(file, "utf8");
    if (!isClientFile(raw)) continue;
    const src = stripComments(raw);
    if (upstreamHost.test(src)) {
      violations.push(rel(file));
    }
  }
  assert.deepEqual(violations, [], `client upstream fetch in: ${violations.join(", ")}`);
});

// 5. Scoring-terminal English contract: every fetchHtmlFragment call to scoring terminal passes LangCode=en.
check("every fetchHtmlFragment call to scoring terminal passes LangCode=en", () => {
  const pbaFiles = walk(join(root, "src", "lib", "pba"), (p) => /\.ts$/.test(p));
  const violations = [];
  for (const file of pbaFiles) {
    if (rel(file) === "src/lib/pba/http.ts") continue;
    const src = stripComments(readFileSync(file, "utf8"));
    let idx = 0;
    while ((idx = src.indexOf("fetchHtmlFragment(", idx)) !== -1) {
      let depth = 0;
      let end = idx + "fetchHtmlFragment(".length;
      for (let i = idx + "fetchHtmlFragment".length; i < src.length; i += 1) {
        if (src[i] === "(") depth += 1;
        else if (src[i] === ")") {
          depth -= 1;
          if (depth === 0) {
            end = i;
            break;
          }
        }
      }
      const callExpr = src.slice(idx, end + 1);
      if (!/LangCode=en/.test(callExpr)) {
        violations.push(`${rel(file)}: ${callExpr.slice(0, 90)}`);
      }
      idx = end + 1;
    }
  }
  assert.deepEqual(violations, [], violations.join("; "));
});

// 6. Data boundary: components never access raw Korean upstream property keys.
check("src/components/** never accesses raw Korean upstream property keys", () => {
  const violations = [];
  for (const file of componentFiles) {
    const src = stripComments(readFileSync(file, "utf8"));
    if (/\.[가-힣]/.test(src) || /\[\s*["'`][^"'`]*[가-힣][^"'`]*["'`]\s*\]/.test(src)) {
      violations.push(rel(file));
    }
  }
  assert.deepEqual(violations, [], `Korean key access in components: ${violations.join(", ")}`);
});

// 7. Client modules never import server transport/service/DB modules.
check("client modules never import server upstream or DB modules", () => {
  const forbidden =
    /^@\/lib\/(?:neon|feed-cache|replay-store|pba\/(?:http|api|service|live|bracket|scoreboard|matches-on-day|match-search|team-matches|failures|certs|directory|player-store|sports-sync|text-cache|binary-cache|response-codec|seasons|team-service|player-history|circuit-ranks|live-tour|live-team|live-assembly|day-team|day-bracket|day-cache)|umb\/(?:http|service|transport|response-cache|catalog|matches|cuesco|live|schedule|rankings|players|presence|data\/))(?:\.ts|\.json)?$/;
  const violations = [];
  for (const file of srcFiles) {
    const raw = readFileSync(file, "utf8");
    if (!isClientFile(raw)) continue;
    const src = stripComments(raw);
    const imports = [
      ...src.matchAll(/^\s*(?:import|export)\s+(?!type\b)[\s\S]*?\s+from\s+["']([^"']+)["']/gm),
      ...src.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g),
    ];
    for (const [, specifier] of imports) {
      if (forbidden.test(specifier)) {
        violations.push(`${rel(file)} imports "${specifier}"`);
      }
    }
  }
  assert.deepEqual(violations, [], violations.join("; "));
});

// 8. UI primitives stay domain-free: src/components/ui/** never imports @/lib/pba/* or @/lib/umb/*.
check("src/components/ui/** primitives never import @/lib/pba/* or @/lib/umb/*", () => {
  const violations = [];
  for (const file of uiFiles) {
    const src = stripComments(readFileSync(file, "utf8"));
    if (/from\s+["']@\/lib\/(?:pba|umb)\//.test(src)) {
      violations.push(rel(file));
    }
  }
  assert.deepEqual(violations, [], `domain leak in UI primitives: ${violations.join(", ")}`);
});

// 9. Image fallback contract: no raw <img> elements in TSX outside SafeImage.
check("all UI images route through SafeImage (zero raw <img> tags outside safe-image.tsx)", () => {
  const violations = [];
  for (const file of srcFiles) {
    if (!file.endsWith(".tsx") || rel(file) === "src/components/ui/safe-image.tsx") continue;
    const src = stripComments(readFileSync(file, "utf8"));
    if (/<img\b/.test(src)) {
      violations.push(rel(file));
    }
  }
  assert.deepEqual(violations, [], `raw <img> found in: ${violations.join(", ")}`);
});

// 10. Serializable DataTable contract: DataTable stays a client component with no function props in CellValue.
check("DataTable keeps 'use client' and serializable CellValue without function props", () => {
  const dt = read("src/components/ui/data-table.tsx");
  assert.ok(isClientFile(dt), "data-table.tsx must be a client component");
  const cellBlock = dt.match(/export type CellValue\s*=([\s\S]*?)(?=\nexport\s+(?:interface|type|function|const)\b)/);
  assert.ok(cellBlock, "CellValue type not found");
  assert.ok(cellBlock[1].includes('kind: "link"'), "CellValue extraction was truncated");
  assert.equal(/=>|\bFunction\b/.test(cellBlock[1]), false, "CellValue must not carry function props");
});

// 11. Design tokens parity & accessibility rules in globals.css.
check("globals.css keeps light, dark, and prefers-color-scheme:dark CSS token parity + reduced-motion + focus-visible", () => {
  const css = read("src/app/globals.css");
  const extractThemeMap = (block) => {
    const entries = [...block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)]
      .filter((m) => !m[1].startsWith("--radius-"))
      .map((m) => [m[1], m[2].replace(/\s+/g, " ").trim()]);
    entries.sort((a, b) => a[0].localeCompare(b[0]));
    return entries;
  };

  const lightMatch = css.match(/:root,\s*\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/);
  const darkMatch = css.match(/\n\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/);
  const mediaMatch = css.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{([\s\S]*?)\n\s*\}\s*\n\}/);

  assert.ok(lightMatch, "light token block missing");
  assert.ok(darkMatch, "dark token block missing");
  assert.ok(mediaMatch, "prefers-color-scheme: dark token block missing");

  const lightEntries = extractThemeMap(lightMatch[1]);
  const darkEntries = extractThemeMap(darkMatch[1]);
  const mediaEntries = extractThemeMap(mediaMatch[1]);

  assert.deepEqual(
    darkEntries.map(([k]) => k),
    lightEntries.map(([k]) => k),
    "dark theme token keys drift from light theme",
  );
  assert.deepEqual(
    mediaEntries,
    darkEntries,
    "prefers-color-scheme: dark token values drift from [data-theme=dark]",
  );
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /:focus-visible\s*\{/);
});

// 12. Deployment, runtime, caching, and security header invariants.
check("deployment & runtime contracts hold (Singapore, daily index refresh, SSR, sharp, Node >=22.12, live Cache-Control)", () => {
  const vercel = JSON.parse(read("vercel.json"));
  assert.deepEqual(vercel.regions, ["sin1"], "run functions in the Singapore database region");
  assert.ok(vercel.crons.some(job => job.path === "/api/search-index" && job.schedule === "0 20 * * *"));

  const pkg = JSON.parse(read("package.json"));
  assert.ok(pkg.dependencies?.sharp, "sharp must remain a production dependency");
  assert.match(pkg.engines?.node ?? "", /22\.12/, "engines.node must require >=22.12.0");

  const nextCfg = read("next.config.ts");
  assert.equal(/output\s*:\s*["']export["']/.test(nextCfg), false, "static export breaks SSR/TLS/sharp");
  assert.match(nextCfg, /images:\s*\{\s*unoptimized:\s*true\s*\}/, "next.config.ts must disable unused /_next/image optimizer");
  for (const header of [
    "Content-Security-Policy",
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Cross-Origin-Opener-Policy",
    "X-Permitted-Cross-Domain-Policies",
  ]) {
    assert.ok(nextCfg.includes(header), `next.config.ts missing security header ${header}`);
  }

  const translateSrc = read("src/lib/translate.ts");
  assert.match(translateSrc, /ALLOWED_TRANSLATE_HOSTS/, "translate.ts must pin outbound host allowlist");
  assert.match(translateSrc, /rejectUnauthorized:\s*true/, "translate.ts must pin rejectUnauthorized: true");

  const liveRoute = read("src/app/api/live/route.ts");
  assert.match(liveRoute, /s-maxage=/, "/api/live must set CDN s-maxage when reachable");
  assert.match(liveRoute, /no-store/, "/api/live must return no-store when unreachable or fresh");
});

// 13. Fixture coverage: every saved HTML/JSON fixture is exercised by a test script.
check("every fixture in tests/fixtures/ is exercised by scripts/test-*.mjs", () => {
  const fixtures = readdirSync(join(root, "tests", "fixtures")).filter((f) => /\.(html|json)$/.test(f));
  const testCorpus = scriptFiles
    .filter((p) => /test-.*\.mjs$/.test(p))
    .map((p) => readFileSync(p, "utf8"))
    .join("\n");
  const unused = fixtures.filter((f) => !testCorpus.includes(f));
  assert.deepEqual(unused, [], `untested fixtures: ${unused.join(", ")}`);
});

// 14. Repo hygiene: zero .audit/ scratch artifacts tracked in git.
check("zero .audit/ files are tracked in git", () => {
  const trackedAudit = execFileSync("git", ["ls-files", ".audit"], {
    cwd: root,
    encoding: "utf8",
  })
    .split(/\r?\n/)
    .filter(Boolean);
  assert.deepEqual(trackedAudit, [], `tracked .audit files: ${trackedAudit.join(", ")}`);
});

// 15. Doc hygiene: tracked markdown never references removed/non-existent packages or TLS bypasses.
check("tracked markdown files contain no stale package or TLS-bypass claims", () => {
  const trackedMd = execFileSync("git", ["ls-files", "*.md", "**/*.md"], {
    cwd: root,
    encoding: "utf8",
  })
    .split(/\r?\n/)
    .filter(Boolean);
  const banned = [/@number-flow\/react/, /\bmotion\/react\b/, /next\/font\/local/, /rejectUnauthorized:\s*false/];
  const violations = [];
  for (const md of trackedMd) {
    const content = read(md);
    for (const pattern of banned) {
      if (pattern.test(content)) {
        violations.push(`${md} matches ${pattern}`);
      }
    }
  }
  assert.deepEqual(violations, [], violations.join("; "));
});

// 16. Compiler lint guard: tsconfig.lint.json enforces unused locals/params and switch fallthrough.
check("tsconfig.lint.json enforces noUnusedLocals, noUnusedParameters, and noFallthroughCasesInSwitch", () => {
  const lintCfg = JSON.parse(read("tsconfig.lint.json"));
  assert.equal(lintCfg.compilerOptions?.noUnusedLocals, true);
  assert.equal(lintCfg.compilerOptions?.noUnusedParameters, true);
  assert.equal(lintCfg.compilerOptions?.noFallthroughCasesInSwitch, true);
});

// 17. UMB transport security contract in src/lib/umb/ (http.ts or transport.ts).
check("UMB transport pins rejectUnauthorized: true and explicit upstream host allowlist", () => {
  const umbTransportFiles = ["src/lib/umb/http.ts", "src/lib/umb/transport.ts"]
    .filter((p) => {
      try {
        statSync(join(root, p));
        return true;
      } catch {
        return false;
      }
    })
    .map((p) => read(p))
    .join("\n");
  assert.match(umbTransportFiles, /rejectUnauthorized:\s*true/);
  assert.match(umbTransportFiles, /www\.umb-carom\.org/);
  assert.match(umbTransportFiles, /billiards\.sooplive\.com/);
  assert.match(umbTransportFiles, /umb\.cuesco\.net/);
  assert.match(umbTransportFiles, /score\.cuesco\.net/);
  assert.match(umbTransportFiles, /umbeu\.cueuny\.com/);
  assert.match(umbTransportFiles, /UMB_UPSTREAM_CREDENTIALS_DISALLOWED/);
});

// 18. Next.js overview rewrite destinations map to real App Router pages.
check("every overview rewrite destination in next.config.ts maps to an existing page.tsx", () => {
  const nextCfg = read("next.config.ts");
  const expectedDestinations = [
    "players/[memCode]/overview",
    "players/[memCode]/matches/overview",
    "matches/[pstCode]/overview",
    "umb/matches/[matchNo]/overview",
    "teams/overview",
    "teams/players/overview",
    "teams/matches/overview",
    "compare/overview",
    "records/overview",
    "tournaments/overview",
    "news/overview",
    "schedule/[seq]/overview",
    "teams/[code]/overview",
    "teams/matches/[gameNo]/overview/[year]/[roundCode]",
    "schedule/overview",
    "players/overview",
    "players/overview/[league]",
    "rankings/overview",
    "rankings/overview/[league]",
  ];
  assert.match(nextCfg, /async rewrites\s*\(\)/);
  const missing = expectedDestinations.filter((route) => {
    try {
      statSync(join(root, "src", "app", ...route.split("/"), "page.tsx"));
      return false;
    } catch {
      return true;
    }
  });
  assert.deepEqual(missing, [], `missing overview route pages: ${missing.join(", ")}`);
});

console.log(`\n${passed}/${passed + failures.length} architecture checks passed`);
if (failures.length > 0) {
  console.log(`failing: ${failures.join(", ")}`);
  process.exit(1);
}
