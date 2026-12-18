import { neon, neonConfig } from "@neondatabase/serverless";
import { fetch } from "undici";

// Next's patched fetch treats uncached SQL as dynamic rendering during ISR.
// Keep database traffic independent of the page's cache policy.
neonConfig.fetchFunction = fetch;

export function database(timeoutMs: number) {
  const url = process.env.NEON_LINK;
  if (!url) throw new Error("Neon is not configured");
  return neon(url, {
    fetchOptions: { redirect: "error", signal: AbortSignal.timeout(timeoutMs) },
  });
}
