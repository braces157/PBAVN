import { randomUUID } from "node:crypto";
import { database } from "../neon.ts";
import type { RawPlayer } from "./types";

type ReadPage = (page: number) => Promise<{ list: RawPlayer[]; total: number }>;

export async function collectDirectory(read: ReadPage): Promise<RawPlayer[]> {
  const players: RawPlayer[] = [];
  const seen = new Set<string>();
  let expected = 0;
  for (let page = 1; page <= 10; page++) {
    const { list, total } = await read(page);
    if (page === 1) expected = Number(total);
    if (!Number.isSafeInteger(expected) || expected <= 0 || Number(total) !== expected || !list.length) {
      throw new Error("Incomplete PBA directory");
    }
    for (const player of list) {
      const code = player.MemCode?.trim();
      if (!code || seen.has(code) || !(player.PlayerNameEN?.trim() || player.PlayerNameKO?.trim())) {
        throw new Error("Invalid PBA directory entry");
      }
      seen.add(code);
      players.push({ ...player, MemCode: code });
    }
    if (players.length === expected) return players;
    if (players.length > expected) break;
  }
  throw new Error("PBA directory count mismatch");
}

export async function syncDirectory(read: ReadPage) {
  const token = randomUUID();
  const [claim] = await database(3000)`
    UPDATE public.pbavn_directory_sync
    SET lease = ${token}, retry_at = now() + interval '5 minutes'
    WHERE id = 1 AND retry_at <= now() RETURNING id
  `;
  if (!claim) return false;

  const players = await collectDirectory(read);
  // Publish both tables atomically. A delayed worker cannot publish after another lease wins.
  const [result] = await database(12000)`
    WITH publish AS (
      UPDATE public.pbavn_directory_sync
      SET published = lease, published_at = now(), player_count = ${players.length},
          retry_at = now() + interval '1 hour', lease = NULL
      WHERE id = 1 AND lease = ${token} RETURNING published
    ), roster AS (
      SELECT player, position, published FROM publish
      CROSS JOIN jsonb_array_elements(${JSON.stringify(players)}::jsonb) WITH ORDINALITY AS feed(player, position)
    ), profiles AS (
      INSERT INTO public.pbavn_players (code, name_en, name_ko, short_en, short_ko, nation,
        league, gender, photo, photo_large, position, generation)
      SELECT player->>'MemCode', player->>'PlayerNameEN', player->>'PlayerNameKO',
        player->>'PlayerNameENShort', player->>'PlayerNameKOShort', player->>'NationCode',
        player->>'LeagueCode', player->>'Gender', player->>'ImgURL', player->>'ImgURLBig', position, published
      FROM roster
      ON CONFLICT (code) DO UPDATE SET
        name_en = excluded.name_en, name_ko = excluded.name_ko, short_en = excluded.short_en,
        short_ko = excluded.short_ko, nation = excluded.nation, league = excluded.league,
        gender = excluded.gender, photo = excluded.photo, photo_large = excluded.photo_large,
        position = excluded.position, generation = excluded.generation
      RETURNING code
    ), stats AS (
      INSERT INTO public.pbavn_player_stats (code, average, high_run, bank_shot_rate, wins,
        losses, draws, prize, prize_rank, points, points_rank)
      SELECT code, (player->>'Average')::numeric, (player->>'HR')::integer,
        (player->>'BankShotRate')::numeric, (player->>'Win')::integer, (player->>'Lose')::integer,
        (player->>'Draw')::integer, (player->>'Prize')::bigint, (player->>'PrizeRank')::integer,
        (player->>'RankingPoint')::numeric, (player->>'RankingPointRank')::integer
      FROM roster JOIN profiles ON code = player->>'MemCode'
      ON CONFLICT (code) DO UPDATE SET
        average = excluded.average, high_run = excluded.high_run, bank_shot_rate = excluded.bank_shot_rate,
        wins = excluded.wins, losses = excluded.losses, draws = excluded.draws,
        prize = excluded.prize, prize_rank = excluded.prize_rank,
        points = excluded.points, points_rank = excluded.points_rank
      RETURNING code
    )
    SELECT count(*)::int AS updated FROM stats
  `;
  if (result.updated !== players.length) throw new Error("Directory publication incomplete or superseded");
  return true;
}

export async function readDirectory(): Promise<RawPlayer[]> {
  const rows = await database(2500)`
    SELECT p.code AS "MemCode", p.name_en AS "PlayerNameEN", p.name_ko AS "PlayerNameKO",
      p.short_en AS "PlayerNameENShort", p.short_ko AS "PlayerNameKOShort",
      p.nation AS "NationCode", p.league AS "LeagueCode", p.gender AS "Gender",
      p.photo AS "ImgURL", p.photo_large AS "ImgURLBig", NULL AS "BirthDay",
      s.average::float8 AS "Average", s.high_run AS "HR", s.bank_shot_rate::float8 AS "BankShotRate",
      s.wins AS "Win", s.losses AS "Lose", s.draws AS "Draw", s.prize::float8 AS "Prize",
      s.prize_rank AS "PrizeRank", s.points::float8 AS "RankingPoint",
      s.points_rank AS "RankingPointRank", d.player_count AS tcnt
    FROM public.pbavn_directory_sync d
    JOIN public.pbavn_players p ON p.generation = d.published
    JOIN public.pbavn_player_stats s ON s.code = p.code
    WHERE d.id = 1 AND d.published_at > now() - interval '24 hours'
    ORDER BY p.position
  `;
  if (rows.length !== rows[0]?.tcnt) throw new Error("Missing or incomplete player directory");
  return rows as RawPlayer[];
}
