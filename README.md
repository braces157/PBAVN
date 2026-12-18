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
intervals of at least five minutes, including the parsed UMB rankings and completed
matches. A miss loads the source and stores a compressed snapshot. Writes prune
expired entries. Live scores, explicit fresh reads and photos bypass Neon.
Without the variable, and during static builds, the original Next.js caches apply.
Database errors fall back to the source and temporarily disable Neon reads.
`PBA_OFFLINE=1` skips both Neon and upstream requests.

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

The homepage and default schedule revalidate after a minute. The live widget
requests `/api/live` on mount and polls separately. The player directory and
rankings reuse rendered HTML for five minutes for the default view, PBA,
LPBA and Dream Tour. The circuit point tables also have cached views. Search,
pagination, alternate seasons and specific events render on demand. Keep the
rewrite conditions in `next.config.ts` aligned with new server-side filters.

Homepage regeneration and the search index trigger background updates. A
database check limits the work across instances to once per five minutes.
Each job reads the current season's tournaments, full-season prize and point
rankings, team standings and the most recent prior match day. Older seasons,
rounds and dates populate on demand. The daily search-index cron also runs
when traffic is quiet.

Use `pbavn_tournaments`, `pbavn_rankings`, `pbavn_team_stats` and `pbavn_matches`
for SQL queries. Each row has indexed or generated fields and the original
data needed for rendering. Rows for the same season, league and metric, team
round, or event and date are replaced in one transaction. A completed match
day is reusable for 24 hours. Incomplete or still-live boards skip that cache.
Today's schedule uses the Korea date and a 60-second refresh interval.

## Mobile reader

The [Expo app](https://github.com/braces157/PBAVN-mobile) shares the live feeds, directory and upcoming matches. The read-only `/api/mobile/[topic]` endpoint exposes the same underlying services to native screens. Each response includes named sections, typed rows and the available selection options. The app follows the returned destinations and sends the selected values as query parameters. A partial response flags source failures so cached or incomplete results stay distinguishable from a quiet day.

- `calendar`, `schedule`, `event`, `world-event`, `watch`, `score`, `world-score`
- `rankings`, `records`, `athlete`, `world-player`, `compare`
- `teams`, `fixture`, `news`, `article`, `about`

Use `PBA_TEST_ORIGIN` to test another running instance. The contract checks use published historical results and require network access unless `PBA_OFFLINE=1` is set.

Unofficial project. All statistics and marks belong to their respective providers.
