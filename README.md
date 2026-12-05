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
npm run refresh-data # refresh committed lookup JSONs under src/lib/pba/data/
```

Unofficial project. All statistics and marks belong to the Professional Billiards Association (`pbatour.org`).