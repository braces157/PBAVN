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
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_directory_sync (
      id integer PRIMARY KEY CHECK (id = 1),
      lease uuid,
      retry_at timestamptz NOT NULL DEFAULT now(),
      published uuid,
      published_at timestamptz,
      player_count integer NOT NULL DEFAULT 0
    )`,
    sql`INSERT INTO public.pbavn_directory_sync(id) VALUES (1) ON CONFLICT DO NOTHING`,
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_players (
      code text PRIMARY KEY,
      name_en text, name_ko text, short_en text, short_ko text,
      nation text, league text, gender text, photo text, photo_large text,
      position integer NOT NULL, generation uuid NOT NULL
    )`,
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_player_stats (
      code text PRIMARY KEY REFERENCES public.pbavn_players(code),
      average numeric, high_run integer, bank_shot_rate numeric,
      wins integer, losses integer, draws integer,
      prize bigint, prize_rank integer, points numeric, points_rank integer
    )`,
  ]);
  console.log("Neon feed cache and player directory ready.");
} catch (error) {
  console.error("Neon setup failed.", error.code ?? error.name);
  process.exitCode = 1;
}
