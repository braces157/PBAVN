# Data layer

How PBA Hub caches upstream data, publishes the player directory and serves pages. Scheduled jobs, replay publishing and cleanup are covered in [media-and-sync.md](media-and-sync.md).

## Shared feed cache

The database is optional. Set `NEON_LINK` to the pooled Postgres URL in the server's `.env.local` and run `npm run db:setup` for each new or existing database. The command creates the cache, expiry index, replay, directory and sports tables and is safe to repeat. Set the same server-only variable on the deployment host before redeploying. Keep credentials out of Git and client code.

On a memory miss, the server checks Neon for public PBA and UMB feeds with refresh intervals of at least five minutes, including parsed UMB rankings and completed matches. A miss loads the source and stores a compressed snapshot. Expired entries are pruned separately by the scheduled cleanup job.

| Situation | Behaviour |
| --- | --- |
| Live scores, explicit fresh reads, photos | Bypass Neon |
| No `NEON_LINK`, or a static build | The Next.js caches apply |
| Database error | Falls back to the source and temporarily disables Neon reads |
| `PBA_OFFLINE=1` | Skips both Neon and upstream requests |

## Player directory

The Singapore deployment schedules a daily request to `/api/search-index` at 20:00 UTC. Search index and player directory renders also check for updates after sending the response. The database allows one refresh per hour across instances. A failed worker can be replaced after five minutes.

Each refresh checks all pages against the reported total and rejects duplicate player codes. Neon publishes profiles in `pbavn_players` and current career totals in `pbavn_player_stats` together. To read the current roster, join on `code` and filter the players' `generation` to the `published` value in `pbavn_directory_sync`. A failed refresh leaves the previous publication intact. If a full directory is unavailable or over a day old, the server can load the public feed.

## Sports data and rendered pages

Public overview routes reuse rendered HTML through the rewrite rules in [`next.config.ts`](../next.config.ts). Keep those rewrite conditions aligned whenever adding a server-side query filter. Match links that carry their context (`?tour=&round=` and UMB `?game=`) are rewritten to cached paths too; round spaces are written as `_` so the values stay URL-safe. Search, pagination, alternate seasons and other filtered views render on demand, while live widgets poll `/api/live` and `/api/umb/live` separately.

SQL consumers can query `pbavn_tournaments`, `pbavn_rankings`, `pbavn_team_stats` and `pbavn_matches`. Rows for a given scope (season/league/metric, team round, or event/date) are replaced atomically in one transaction.
