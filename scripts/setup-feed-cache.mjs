import { neon } from "@neondatabase/serverless";

if (!process.env.NEON_LINK) throw new Error("Set NEON_LINK before running db:setup.");

try {
  const sql = neon(process.env.NEON_LINK);
  await sql.transaction([
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_replays (
      code text PRIMARY KEY, tour_code text NOT NULL, tour_title text NOT NULL,
      blob_url text NOT NULL, digest text NOT NULL, summary jsonb NOT NULL,
      published_at timestamptz NOT NULL DEFAULT now()
    )`,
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
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_player_profiles (
      code text NOT NULL, season_key text NOT NULL, data jsonb NOT NULL,
      season text GENERATED ALWAYS AS (data->>'seasonCode') STORED NOT NULL,
      fetched_at timestamptz NOT NULL,
      PRIMARY KEY (code, season_key)
    )`,
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_player_histories (
      code text NOT NULL, season_key text NOT NULL, data jsonb NOT NULL,
      match_count integer GENERATED ALWAYS AS (jsonb_array_length(data->'matches')) STORED NOT NULL,
      fetched_at timestamptz NOT NULL,
      PRIMARY KEY (code, season_key)
    )`,
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_tournaments (
      scope jsonb NOT NULL, position integer NOT NULL, fetched_at timestamptz NOT NULL, data jsonb NOT NULL,
      season text GENERATED ALWAYS AS (scope->>'season') STORED,
      event_id text GENERATED ALWAYS AS (data->>'SEQ') STORED NOT NULL,
      league text GENERATED ALWAYS AS (data->>'LEAGUE_GUBUN') STORED,
      title text GENERATED ALWAYS AS (coalesce(nullif(data->>'TITLE_EN',''), data->>'TITLE')) STORED,
      match_code text GENERATED ALWAYS AS (data->>'MATCH_CODE') STORED,
      PRIMARY KEY (scope, position)
    )`,
    sql`CREATE INDEX IF NOT EXISTS pbavn_tournaments_event ON public.pbavn_tournaments (event_id)`,
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_rankings (
      scope jsonb NOT NULL, position integer NOT NULL, fetched_at timestamptz NOT NULL, data jsonb NOT NULL,
      season text GENERATED ALWAYS AS (scope->>'season') STORED,
      league text GENERATED ALWAYS AS (scope->>'league') STORED,
      metric text GENERATED ALWAYS AS (scope->>'metric') STORED,
      player_code text GENERATED ALWAYS AS (data->>'MemCode') STORED NOT NULL,
      rank integer GENERATED ALWAYS AS ((data->>'Rank')::integer) STORED,
      prize numeric GENERATED ALWAYS AS ((data->>'Prize')::numeric) STORED,
      points numeric GENERATED ALWAYS AS ((data->>'RankingPoint')::numeric) STORED,
      PRIMARY KEY (scope, position)
    )`,
    sql`CREATE INDEX IF NOT EXISTS pbavn_rankings_player ON public.pbavn_rankings (player_code, season)`,
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_team_stats (
      scope jsonb NOT NULL, position integer NOT NULL, fetched_at timestamptz NOT NULL, data jsonb NOT NULL,
      season text GENERATED ALWAYS AS (scope->>'season') STORED,
      league text GENERATED ALWAYS AS (scope->>'league') STORED,
      round_code text GENERATED ALWAYS AS (scope->>'round') STORED,
      team_code text GENERATED ALWAYS AS (data->>'팀코드') STORED NOT NULL,
      name text GENERATED ALWAYS AS (data->>'이름') STORED,
      rank integer GENERATED ALWAYS AS ((data->>'순위')::integer) STORED,
      wins integer GENERATED ALWAYS AS ((data->>'승리수')::integer) STORED,
      losses integer GENERATED ALWAYS AS ((data->>'패배수')::integer) STORED,
      points numeric GENERATED ALWAYS AS ((data->>'승점')::numeric) STORED,
      PRIMARY KEY (scope, position)
    )`,
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_matches (
      scope jsonb NOT NULL, position integer NOT NULL, fetched_at timestamptz NOT NULL, data jsonb NOT NULL,
      day text GENERATED ALWAYS AS (scope->>'day') STORED,
      event_id text GENERATED ALWAYS AS (scope->>'event') STORED,
      match_key text GENERATED ALWAYS AS (data->>'key') STORED NOT NULL,
      home text GENERATED ALWAYS AS (data->>'home') STORED,
      away text GENERATED ALWAYS AS (data->>'away') STORED,
      home_score integer GENERATED ALWAYS AS ((data->>'homeSets')::integer) STORED,
      away_score integer GENERATED ALWAYS AS ((data->>'awaySets')::integer) STORED,
      PRIMARY KEY (scope, position)
    )`,
    sql`CREATE INDEX IF NOT EXISTS pbavn_matches_day ON public.pbavn_matches (day, event_id)`,
    sql`CREATE TABLE IF NOT EXISTS public.pbavn_sports_sync (
      id integer PRIMARY KEY CHECK (id = 1), next_check timestamptz NOT NULL
    )`,
  ]);
  console.log("Neon cache, directory and sports tables ready.");
} catch (error) {
  console.error("Neon setup failed.", error.code ?? error.name);
  process.exitCode = 1;
}
