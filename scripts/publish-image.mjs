import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { put } from "@vercel/blob";
import sharp from "sharp";

const [src, width, file] = process.argv.slice(2);
if (!/^\/(?:players|(?:resources\/upload\/)?(?:tournament|sponsor|team))\/[\w./-]+$/.test(src)
  || !["64","128","256","384","512","768","1200","1600"].includes(width) || !file) {
  throw Error("Expected a public image path, snapped width and local WebP rendition");
}
const bytes = await readFile(file);
const meta = await sharp(bytes).metadata();
if (meta.format !== "webp" || meta.width > Number(width) || bytes.length > 2_000_000) throw Error("Invalid rendition");
const hash = data => createHash("sha256").update(data).digest("hex");
const digest = hash(bytes);
const path = "images/v2/" + digest + ".webp";
const url = "https://xvkasqho3x0ay6es.public.blob.vercel-storage.com/" + path;
const existing = await fetch(url, { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(10000) });
if (existing.status === 404) {
  await put(path, bytes, { access: "public", addRandomSuffix: false, allowOverwrite: false,
    contentType: "image/webp", cacheControlMaxAge: 31536000 });
}
const result = await fetch(url, {
  redirect: "error", signal: AbortSignal.timeout(10000),
});
if (!result.ok || hash(Buffer.from(await result.arrayBuffer())) !== digest) throw Error("Blob verification failed");
const manifest = new URL("../data/images.json", import.meta.url);
const images = JSON.parse(await readFile(manifest, "utf8"));
images[hash(src + "@" + width)] = digest;
await writeFile(manifest, JSON.stringify(images, null, 2) + "\n");
