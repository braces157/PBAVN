# Media and scheduled data refresh

## Setup

Run `npm run db:setup` with the project's Neon connection in `NEON_LINK`. It creates missing tables without replacing existing data. Avoid pulling Vercel variables into an existing local environment file. Sensitive production values are masked on download.

The Singapore Vercel Blob store holds public replay archives and resized portraits and logos. Only the publishing scripts need `BLOB_READ_WRITE_TOKEN`. Keep the token and database connection out of source control. The public URLs in the catalog contain no credentials.

## Publish an image

Run `node --env-file=.env.local scripts/publish-image.mjs /players/PBA/big/example.jpg 256 portrait.webp` with a verified public WebP rendition and the exact source path. Use a supported width (64, 128, 256, 384, 512, 768, 1200 or 1600). Commit the updated `data/images.json` after verification. Rerun if the new object is still propagating. The proxy only reads immutable images selected by this manifest. Other requests use the upstream image and ordinary caches.

## Publish a tournament

1. Export the replay files into `data/replays` named `<numeric-match-id>.json.gz` (matching `scripts/publish-replays.mjs`). Only publish public match data. Include `tourCode` and `tourTitle` in the export input for each tournament.
2. Run `npm run replays:publish`. For a single tournament with new files that lack metadata, supply the code and title with `npm run replays:publish -- 276 "Harim PBA Championship 2026"`. Already indexed matches retain their tournament unless their input supplies different metadata.
3. Check the verified shot counts and review the updated `data/replays/index.json`. Commit the index for builds without Neon. Keep the untracked archives locally as backups.

The publisher verifies the uploaded digest before updating Neon. The replay API checks the digest before decompressing the file. The library refreshes every five minutes and the CDN can keep an existing replay response for a day. Purge the relevant cached response if an urgent correction cannot wait.

## Scheduled refresh

Set the same random `PBAVN_SYNC_SECRET` in Vercel production and GitHub Actions. The scheduled workflow posts to `/api/sync` every ten minutes on the default branch. GitHub may delay scheduled jobs. Use the workflow's manual trigger to test it after merging. The API requires a bearer token and never returns its value.

Each job reports its own status. A skipped job did not acquire its lease. A retry status fails the workflow with HTTP 503 while retaining successful work. Cleanup runs independently and removes up to 3,000 expired feeds per invocation. A remaining backlog triggers retry on the next run. Normal site requests can also trigger the jobs. Each sports run considers the previous active day and the first 100 prize and point ranking positions per circuit. It processes up to six eligible profiles in pairs. Failed profile or history loads keep the last complete snapshot. On databases without the new tables, run setup before enabling the schedule.
