# PBA Hub

[![CI](https://github.com/braces157/PBAVN/actions/workflows/ci.yml/badge.svg)](https://github.com/braces157/PBAVN/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node.js 22.12+](https://img.shields.io/badge/node-%3E%3D22.12-339933.svg)
![Next.js 15](https://img.shields.io/badge/Next.js-15-000000.svg)

An English-language web app for Korea's professional billiards tours (PBA, LPBA and Team League), with coverage of UMB world three-cushion events.

**Live site:** [pba-hub-beige.vercel.app](https://pba-hub-beige.vercel.app)

> PBA Hub is an unofficial project. It is not affiliated with or endorsed by the PBA or the UMB.

![PBA Hub home page](docs/screenshots/home-hero.webp)

## Features

| Area | What you get |
| --- | --- |
| **Live arena** | Tables in play with running scores, point race charts and inning logs |
| **Match scorecards** | Set-by-set results, each player's cue ball colour, inning-by-inning scoring, shot statistics and video replays where available |
| **Tournaments** | Calendar, event details and interactive brackets that trace a player's path |
| **Players** | Profiles, season and career statistics, match history, head-to-head comparison and a follow list |
| **Rankings and stats** | Prize money and ranking points by circuit, season and event, plus leaders and records |
| **Team League** | Standings, fixtures, individual bouts and rosters |
| **UMB** | World tournament schedules, match scorecards, rankings, player profiles and live tables |
| **News** | Korean-language tour news translated into English |

The interface works on phones and desktops, supports light and dark themes, and shows match times in local or Korea time.

## Screenshots

| Match scorecard | Tournament bracket |
| --- | --- |
| ![Match scorecard with set tabs, score chart and match statistics](docs/screenshots/match-centre.webp) | ![Tournament bracket with progression summary](docs/screenshots/event.webp) |
| **Rankings** | **Player profile** |
| ![PBA Tour prize money rankings](docs/screenshots/rankings.webp) | ![Player profile with season statistics](docs/screenshots/player.webp) |

<p align="center">
  <img src="docs/screenshots/mobile-match.webp" alt="Match scorecard on a phone" width="260">
  &nbsp;&nbsp;
  <img src="docs/screenshots/mobile-player.webp" alt="Player profile on a phone" width="260">
</p>

## Tech stack

- [Next.js 15](https://nextjs.org) (App Router), React 19 and TypeScript
- Tailwind CSS 4 and Radix UI
- [Neon](https://neon.tech) Postgres as an optional shared cache and sports data store
- [Vercel Blob](https://vercel.com/docs/vercel-blob) for replay archives and resized images
- Hosted on Vercel, with GitHub Actions for CI and scheduled refreshes

## Getting started

You need **Node.js 22.12 or later** and npm.

```bash
git clone https://github.com/braces157/PBAVN.git
cd PBAVN
npm ci
npm run dev
```

Open [http://localhost:3100](http://localhost:3100).

No database or API keys are required. The app reads the public upstream feeds directly, so it needs network access to show data.

To run a production build:

```bash
npm run build
npm start
```

## Configuration

All variables are optional for local development. Put them in `.env.local`, and never commit that file.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for links and social previews. Defaults to `https://pba-hub-beige.vercel.app`. |
| `NEON_LINK` | Pooled Postgres URL for the shared cache and tables. Run `npm run db:setup` after setting it. |
| `PBAVN_SYNC_SECRET` | Bearer token that authorises `POST /api/sync` in production and GitHub Actions. |
| `BLOB_READ_WRITE_TOKEN` | Needed only to publish replay archives and images to Vercel Blob. |
| `GOOGLE_TRANSLATE_API_KEY`, `DEEPL_API_KEY`, `GEMINI_API_KEY` | Optional translation APIs tried before falling back to free public endpoints. |
| `PBA_OFFLINE` | Set to `1` to skip all upstream and database requests (useful for testing offline or degraded states). |
| `NODE_EXTRA_CA_CERTS` | Extra certificate bundle, for example behind a TLS-inspecting proxy. |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server on port 3100 |
| `npm run build` | Create a production build |
| `npm start` | Serve the production build on port 3100 |
| `npm run lint` | Type-check the project |
| `npm test` | Run the parser, analytics, security, architecture and UI test suites |
| `npm run verify` | Run browser interaction checks against a running server (needs Chrome or Edge) |
| `node scripts/test-mobile.mjs` | Check the mobile API contract against a running server |
| `npm run refresh-data` | Regenerate the committed PBA lookup and calendar data in `src/lib/pba/data/` |
| `npm run build-umb-players` | Regenerate the committed UMB player index in `src/lib/umb/data/players.json` |
| `npm run db:setup` | Create or update the Neon database tables |
| `npm run replays:publish` | Upload shot replay archives to Vercel Blob and update Neon and `data/replays/index.json` |

`npm run verify` reads `CHROME_PATH` and `VERIFY_BASE_URL`. The mobile check reads `PBA_TEST_ORIGIN`.

## Architecture

```mermaid
flowchart LR
  PBA["pbatour.org API<br/>and scoring terminals"] --> APP
  UMB["UMB sources<br/>SOOP Billiards, Cuesco, umb-carom.org"] --> APP
  APP["Next.js server<br/>fetch, parse, translate"] <--> DB[("Neon Postgres<br/>(optional)")]
  BLOB[("Vercel Blob<br/>replays and images")] --> APP
  APP --> WEB["Web app"]
  APP --> API["/api/mobile"] --> NATIVE["Mobile app"]
```

Pages are rendered on the server from public upstream feeds and cached. Live views poll `/api/live` and `/api/umb/live`. See [docs/data-layer.md](docs/data-layer.md) for caching, directory publication and database tables.

## Mobile app

A companion [Expo app](https://github.com/braces157/PBAVN-mobile) reads from the `/api/mobile/[topic]` endpoint. Each response contains named sections, typed rows and available filter options, and sets `"partial": true` when an upstream source fails so incomplete data can be told apart from a quiet day.

| Group | Topics |
| --- | --- |
| Schedule and scores | `calendar`, `schedule`, `event`, `world-event`, `world-schedule`, `watch`, `score`, `world-score` |
| Players and rankings | `rankings`, `records`, `athlete`, `world-player`, `compare` |
| Teams and news | `teams`, `fixture`, `news`, `article`, `about` |

## Project structure

```text
src/
  app/          Routes and API handlers
  components/   domain/ (features), site/ (page shell), ui/ (primitives)
  lib/          Data clients and parsers: pba/, umb/, translation/, mobile/
scripts/        Tests, data refresh and publishing tools
  replay/       Python pipeline that locates shots in match video
data/           Replay and image manifests
docs/           Data layer and operations guides
tests/          Test fixtures
```

## Deployment

The production site runs on Vercel in the Singapore region (`sin1`).

- A Vercel cron calls `/api/search-index` daily at 20:00 UTC to refresh the player directory and sports snapshots.
- A GitHub Actions workflow posts to `/api/sync` every ten minutes to refresh sports data, update the player directory and prune expired cache rows.
- CI runs the type check, tests, production build, lookup data check and browser checks on every push and pull request to `main`.

Setup, replay publishing and cleanup are described in [docs/media-and-sync.md](docs/media-and-sync.md).

## Contributing

Report bugs or data problems through the [issue templates](https://github.com/braces157/PBAVN/issues/new/choose). Before opening a pull request, run:

```bash
npm run lint
npm test
npm run build
```

For UI changes, also run `npm run verify` against a running build (`npm start`).

## License and attribution

The source code is released under the [MIT License](LICENSE). Statistics, player photos, names and trademarks belong to their respective owners.
