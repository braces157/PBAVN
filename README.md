# PBA Hub

Web client for the Professional Billiards Association (PBA / LPBA / Team League) powered by the `pbatour.org` public API and scoring terminals.

## Commands

Requires Node 22.12+.

```bash
npm ci
npm run dev          # http://localhost:3100
npm run lint         # tsc --noEmit
npm test             # parsers, match analytics, security, architecture checks
npm run build        # production build (PBA_OFFLINE=1 for offline build)
npm run verify       # headless browser interaction suite
node scripts/test-mobile.mjs # check the Android and iOS data contract against localhost:3100
npm run refresh-data # refresh committed lookup JSONs under src/lib/pba/data/
```

## Shared feed cache

Set `NEON_LINK` to the pooled Postgres URL in the server's `.env.local` and run
`npm run db:setup` for each new or existing database. The command creates the
cache, expiry index, directory and sports tables and is safe to repeat. Set the same server-only variable on
the deployment host before redeploying. Keep credentials out of Git and client code.

On a memory miss, PBAVN checks Neon for public PBA and UMB feeds with refresh
intervals of at least five minutes, including parsed UMB rankings and completed
matches. A miss loads the source and stores a compressed snapshot; expired
entries are pruned separately by the scheduled cleanup job in
[docs/media-and-sync.md](docs/media-and-sync.md). Live scores, explicit fresh
reads and photos bypass Neon. Without `NEON_LINK`, and during static builds,
the original Next.js caches apply. Database errors fall back to the source and
temporarily disable Neon reads. `PBA_OFFLINE=1` skips both Neon and upstream
requests.

## Player directory and page caching

The Singapore deployment schedules a daily request to `/api/search-index` at
20:00 UTC. Search index and player directory renders also check for updates
after sending the response. The database allows one refresh per hour across
instances. A failed worker can be replaced after five minutes.

Each refresh checks all pages against the reported total and rejects duplicate
player codes. Neon publishes profiles in `pbavn_players` and current career
totals in `pbavn_player_stats` together. Join on `code` and filter the players'
`generation` to the `published` value in `pbavn_directory_sync` for the current
roster. A failed refresh leaves the previous publication intact. If a full
directory is unavailable or over a day old, the server can load the public feed.

## Sports data and rendered pages

Public overview routes reuse rendered HTML via the rewrite rules in
`next.config.ts`; keep those rewrite conditions aligned whenever adding new
server-side query filters. Search, pagination, alternate seasons and specific
events render on demand, while live widgets poll `/api/live` and `/api/umb/live`
separately.

SQL consumers can query `pbavn_tournaments`, `pbavn_rankings`, `pbavn_team_stats`
and `pbavn_matches`. Rows for a given scope (season/league/metric, team round, or
event/date) are replaced atomically in one transaction. See
[docs/media-and-sync.md](docs/media-and-sync.md) for scheduled refresh cadence,
replay/image publishing, and cleanup behavior.

## Mobile reader

The [Expo app](https://github.com/braces157/PBAVN-mobile) shares the live feeds, directory and upcoming matches. The read-only `/api/mobile/[topic]` endpoint exposes the same underlying services to native screens. Each response includes named sections, typed rows and the available selection options. The app follows the returned destinations and sends the selected values as query parameters. A partial response flags source failures so cached or incomplete results stay distinguishable from a quiet day.

- `calendar`, `schedule`, `event`, `world-event`, `watch`, `score`, `world-score`
- `rankings`, `records`, `athlete`, `world-player`, `compare`
- `teams`, `fixture`, `news`, `article`, `about`

Use `PBA_TEST_ORIGIN` to test another running instance. The contract checks use published historical results and require network access unless `PBA_OFFLINE=1` is set.

Unofficial project. All statistics and marks belong to their respective providers.
