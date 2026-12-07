// Rebuilds src/lib/umb/data/players.json — the pre-built UMB player index
// (1,000+ players across all SOOP UMB tournaments since 2022) with verified
// HTTPS portraits, career match stats, and recent tournament IDs.
//
// Run via:
//   node --experimental-strip-types scripts/build-umb-players.mjs

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  normalizeUmbPhotoUrl,
  parseSoopGames,
  parseSoopMatches,
} from "../src/lib/umb/soop-parse.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "src", "lib", "umb", "data", "players.json");

const SOOP_ORIGIN = "https://billiards.sooplive.com";
const CONCURRENCY = 6;
const MAX_RECENT_GAMES = 6;

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
};

async function fetchJson(url, timeoutMs = 15_000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const runners = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(runners);
  return results;
}

const rawGames = await fetchJson(`${SOOP_ORIGIN}/api/games`);
const tournaments = parseSoopGames(rawGames).sort((a, b) => {
  const byDate = b.startDate.localeCompare(a.startDate);
  return byDate !== 0 ? byDate : b.gameNo - a.gameNo;
});

if (tournaments.length === 0) {
  console.error("SOOP /api/games returned zero UMB tournaments; refusing to overwrite players.json");
  process.exit(1);
}

console.log(`Fetching matches for ${tournaments.length} UMB tournaments (concurrency=${CONCURRENCY})...`);

const perTournament = await mapWithConcurrency(tournaments, CONCURRENCY, async (t) => {
  try {
    const raw = await fetchJson(`${SOOP_ORIGIN}/api/game/${t.gameNo}/matches`);
    return { tournament: t, matches: parseSoopMatches(raw) };
  } catch (err) {
    console.warn(`  skip game ${t.gameNo} (${t.titleEn}): ${err.message}`);
    return { tournament: t, matches: [] };
  }
});

// Because `tournaments` is sorted newest-first, first-seen non-empty metadata/photo
// automatically prefers the player's latest portrait and tournament history.
const byPlayerNo = new Map();
let totalMatches = 0;

for (const { tournament, matches } of perTournament) {
  totalMatches += matches.length;
  for (const match of matches) {
    const matchDay = (match.datetime || "").slice(0, 10) || tournament.startDate || "";
    const isFinished = match.status.toUpperCase() === "FINISHED";

    for (const p of match.players) {
      if (p.isTbd || p.playerNo <= 0) continue;
      const photoUrl = normalizeUmbPhotoUrl(p.photoUrl);

      let entry = byPlayerNo.get(p.playerNo);
      if (!entry) {
        entry = {
          playerNo: p.playerNo,
          nameEn: p.nameEn,
          nameKo: p.nameKo,
          nick: p.nick,
          nationality: p.nationality,
          photoUrl,
          matches: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          totalScore: 0,
          totalInnings: 0,
          bestHighRun: 0,
          eventSet: new Set(),
          recentGameNos: [],
          lastMatchDate: matchDay,
        };
        byPlayerNo.set(p.playerNo, entry);
      } else {
        if (!entry.nameEn && p.nameEn) entry.nameEn = p.nameEn;
        if (!entry.nameKo && p.nameKo) entry.nameKo = p.nameKo;
        if (!entry.nick && p.nick) entry.nick = p.nick;
        if (!entry.nationality && p.nationality) entry.nationality = p.nationality;
        if (!entry.photoUrl && photoUrl) entry.photoUrl = photoUrl;
        if (matchDay && matchDay > entry.lastMatchDate) entry.lastMatchDate = matchDay;
      }

      if (!entry.eventSet.has(tournament.gameNo)) {
        entry.eventSet.add(tournament.gameNo);
        if (entry.recentGameNos.length < MAX_RECENT_GAMES) {
          entry.recentGameNos.push(tournament.gameNo);
        }
      }

      if (isFinished) {
        entry.matches += 1;
        if (p.result === "WIN") entry.wins += 1;
        else if (p.result === "LOSE") entry.losses += 1;
        else if (p.result === "DRAW") entry.draws += 1;
        entry.totalScore += p.score;
        entry.totalInnings += p.innings;
        if (p.highRun1 > entry.bestHighRun) entry.bestHighRun = p.highRun1;
      }
    }
  }
}

const players = [...byPlayerNo.values()]
  .map((entry) => ({
    playerNo: entry.playerNo,
    nameEn: entry.nameEn,
    nameKo: entry.nameKo,
    nick: entry.nick,
    nationality: entry.nationality,
    photoUrl: entry.photoUrl,
    matches: entry.matches,
    wins: entry.wins,
    losses: entry.losses,
    draws: entry.draws,
    totalScore: entry.totalScore,
    totalInnings: entry.totalInnings,
    average:
      entry.totalInnings > 0 ? Number((entry.totalScore / entry.totalInnings).toFixed(3)) : null,
    bestHighRun: entry.bestHighRun,
    eventsCount: entry.eventSet.size,
    lastMatchDate: entry.lastMatchDate,
    recentGameNos: entry.recentGameNos,
  }))
  .sort((a, b) => {
    if (b.matches !== a.matches) return b.matches - a.matches;
    const avgDiff = (b.average ?? -1) - (a.average ?? -1);
    if (avgDiff !== 0) return avgDiff;
    return a.playerNo - b.playerNo;
  });

if (players.length < 500) {
  console.error(`Only ${players.length} players collected; refusing to overwrite players.json`);
  process.exit(1);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(players)}\n`, "utf8");

const withPhoto = players.filter((p) => Boolean(p.photoUrl)).length;
console.log(
  `Wrote ${players.length} UMB players (${withPhoto} with HTTPS PFPs, ${totalMatches} matches across ${tournaments.length} tournaments) -> ${OUT}`,
);
