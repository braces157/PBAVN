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

## Mobile reader

The [Expo app](https://github.com/braces157/PBAVN-mobile) shares the live feeds, directory and upcoming matches. The read-only `/api/mobile/[topic]` endpoint exposes the same underlying services to native screens. Each response includes named sections, typed rows and the available selection options. The app follows the returned destinations and sends the selected values as query parameters. A partial response flags source failures so cached or incomplete results stay distinguishable from a quiet day.

- `calendar`, `schedule`, `event`, `world-event`, `watch`, `score`, `world-score`
- `rankings`, `records`, `athlete`, `world-player`, `compare`
- `teams`, `fixture`, `news`, `article`, `about`

Use `PBA_TEST_ORIGIN` to test another running instance. The contract checks use published historical results and require network access unless `PBA_OFFLINE=1` is set.

Unofficial project. All statistics and marks belong to their respective providers.
