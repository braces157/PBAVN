import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { Replay } from "./replay";

const directory = join(process.cwd(), "data", "replays");

export function replayPath(code: string) {
  if (!/^\d{1,12}$/.test(code)) return null;
  const file = join(directory, code + ".json.gz");
  return existsSync(file) ? file : null;
}

export async function readReplay(path: string) {
  return gunzipSync(await readFile(path), { maxOutputLength: 8 * 1024 * 1024 });
}

type Summary = { code: string; names: string[]; animated: number; estimated: number; predicted: number; partial: number; linked: number };
const summaries = new Map<string, { modified: number; row: Summary }>();

export async function replayLibrary() {
  const rows: Summary[] = [];
  if (!existsSync(directory)) return rows;
  for (const file of (await readdir(directory)).sort().reverse()) {
    const code = /^(\d{1,12})\.json\.gz$/.exec(file)?.[1];
    if (!code) continue;
    const path = join(directory, file);
    try {
      const modified = (await stat(path)).mtimeMs;
      let entry = summaries.get(code);
      if (entry?.modified !== modified) {
        const data = JSON.parse((await readReplay(path)).toString()) as Replay & { code: string; players: string[] };
        if (data.code !== code || !Array.isArray(data.players) || data.players.length !== 2 ||
            !data.players.every(name => typeof name === "string") || !data.shots.length) continue;
        const row = {
          code, names: data.players, linked: data.shots.length,
          animated: data.shots.filter(s => s.frames).length,
          estimated: data.shots.filter(s => s.estimatedEndFrom !== undefined || s.nearRest).length,
          predicted: data.shots.filter(s => s.predictedFrames).length,
          partial: data.shots.filter(s => s.partialFrames && !s.predictedFrames).length,
        };
        entry = { modified, row };
        summaries.set(code, entry);
      }
      rows.push(entry.row);
    } catch {
      // A broken archive must not hide the other matches.
      continue;
    }
  }
  return rows;
}
