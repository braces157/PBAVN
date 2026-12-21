import { promisify } from "node:util";
import { brotliDecompress, gunzip, inflate } from "node:zlib";

const gunzipAsync = promisify(gunzip);
const inflateAsync = promisify(inflate);
const brotliAsync = promisify(brotliDecompress);

export async function decodeBody(
  body: Buffer,
  encoding: string | undefined,
  maxBytes: number,
): Promise<Buffer> {
  if (body.length === 0 || !encoding) return body;
  const enc = encoding.toLowerCase();
  let decoded: Buffer;
  if (enc.includes("gzip")) decoded = await gunzipAsync(body, { maxOutputLength: maxBytes });
  else if (enc.includes("br")) decoded = await brotliAsync(body, { maxOutputLength: maxBytes });
  else if (enc.includes("deflate")) decoded = await inflateAsync(body, { maxOutputLength: maxBytes });
  else decoded = body;
  if (decoded.length > maxBytes) {
    throw new Error("PBA_UPSTREAM_TOO_LARGE");
  }
  return decoded;
}

/** Sniff magic bytes to confirm the payload is a real raster image (never HTML/SVG). */
export function detectRasterMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return "image/gif";
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}
