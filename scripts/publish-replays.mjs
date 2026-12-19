import { createHash } from "node:crypto";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { put, head, BlobNotFoundError } from "@vercel/blob";
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.NEON_LINK);
const folder = "data/replays/";
const manifest = folder + "index.json";
const entries = JSON.parse(await readFile(manifest, "utf8"));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
for (const file of await readdir(folder)) {
  const code = /^(\d{1,12})\.json\.gz$/.exec(file)?.[1];
  if (!code) continue;
  const bytes = await readFile(folder + file);
  const data = JSON.parse(await promisify(gunzip)(bytes, { maxOutputLength: 8 * 1024 * 1024 }));
  const tourCode = data.tourCode ?? entries[code]?.tourCode ?? process.argv[2];
  const tourTitle = data.tourTitle ?? entries[code]?.tourTitle ?? process.argv[3];
  if (!/^\d{1,6}$/.test(tourCode) || !tourTitle?.trim() || data.code !== code ||
      !Array.isArray(data.players) || data.players.length !== 2 || !data.players.every(n => typeof n === "string") ||
      !Array.isArray(data.shots) || !data.shots.length) throw Error("Invalid replay or missing tournament for " + code);
  const hash = digest(bytes);
  const path = "replays/" + code + "-" + hash + ".json.gz";
  const blob = await head(path).catch(error => {
    if (!(error instanceof BlobNotFoundError)) throw error;
    return put(path, bytes, { access: "public", addRandomSuffix: false, contentType: "application/gzip" });
  });
  const res = await fetch(blob.url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok || digest(Buffer.from(await res.arrayBuffer())) !== hash) throw Error("Upload verification failed " + code);
  const summary = {
    code, tourCode: String(tourCode), tourTitle, names: data.players, linked: data.shots.length,
    animated: data.shots.filter(s => s.frames).length,
    estimated: data.shots.filter(s => s.estimatedEndFrom !== undefined || s.nearRest).length,
    predicted: data.shots.filter(s => s.predictedFrames).length,
    partial: data.shots.filter(s => s.partialFrames && !s.predictedFrames).length,
    url: blob.url, digest: hash,
  };
  await sql`INSERT INTO public.pbavn_replays(code,tour_code,tour_title,blob_url,digest,summary)
    VALUES (${code},${tourCode},${tourTitle},${blob.url},${hash},${JSON.stringify(summary)}::jsonb)
    ON CONFLICT (code) DO UPDATE SET tour_code=excluded.tour_code,tour_title=excluded.tour_title,
      blob_url=excluded.blob_url,digest=excluded.digest,summary=excluded.summary,published_at=now()
    WHERE pbavn_replays.summary IS DISTINCT FROM excluded.summary`;
  entries[code] = summary;
  console.log("Verified", code, summary.linked, "shots");
}
await writeFile(manifest, JSON.stringify(entries, null, 2) + "\n");
