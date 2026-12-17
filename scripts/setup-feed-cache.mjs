import { neon } from "@neondatabase/serverless";

if (!process.env.NEON_LINK) throw new Error("Set NEON_LINK before running db:setup.");

try {
  const sql = neon(process.env.NEON_LINK);
  await sql.transaction([
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_feed_cache (
      cache_key text PRIMARY KEY,
      source text NOT NULL,
      payload text NOT NULL,
      fetched_at timestamptz NOT NULL,
      expires_at timestamptz NOT NULL
    )`,
    sql`CREATE INDEX IF NOT EXISTS pbavn_feed_expiry ON public.pbavn_feed_cache (expires_at)`,
  ]);
  console.log("Neon feed cache ready.");
} catch (error) {
  console.error("Neon setup failed.", error.code ?? error.name);
  process.exitCode = 1;
}
