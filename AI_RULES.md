# AI_RULES — Zekr

Rules for this app only. Pipeline laws live in the skills, not here.

## Identity
- Directory: this repository (clone it anywhere; paths below are repo-relative).
- appId: `cloud.redseafire.zekr` — exact string, ALL LOWERCASE (operator ruling 2026-11-27).
  Immutable after the first release; no seat may "fix" its case.
- appName: `Zekr`
- Integration branch: `main`. Work on a step branch; never commit on `main`.

## Stack shape
- React 18, Vite, TypeScript, Tailwind, root-level Capacitor 8.
- Router: hash router via `createHashRouter` only — no path/history router.
- Vite config carries `base: './'`.
- Feed source: fetched at runtime from
  `https://zekr.theredsea.top/reels.json`
  (schema `zekr-reels-v3`: id, platform, url, title, channel, channelId, tags,
  categories, publishedAt, durationSec, plus a top-level `channels` table).
  The server rebuilds it daily; nothing in this repository generates it.
- Bundled fallback: `src/data/reels.sample.json`
  (schema `zekr-reels-v1`, ~30 rows, test/dev data — see `NOTICE`). It is the
  first-run, no-network copy and nothing more.
- `src/data/source.ts` is the ONLY module allowed to import a reel list, and it
  exports `bundledSample` only. `src/data/reels.json` is not imported by anything;
  a build that imports it ships a frozen feed in the APK (see Feed law).

## Network law — allow-list
The app may contact exactly three kinds of origin, for these purposes and no other:
1. `https://zekr.theredsea.top/reels.json`
   — the feed, GET only, conditional (see Feed law).
2. The YouTube embed domains (`youtube.com`, `youtube-nocookie.com`, `youtu.be`,
   `youtubeusercontent.com`) — the official IFrame player only. Written only in
   `src/lib/embeds/hosts.ts`.
3. `i.ytimg.com` — the poster image for a clip. Written only in `src/lib/embeds/hosts.ts`.
Nothing else, for any reason. No analytics. No scraping. No downloading. No saved
video files. No accounts. No self-hosted player code.
- Gate wording for this app is "no non-embed origin requests", never "zero network".
- The shell and the layout render with no network at all. A reel whose embed cannot
  load shows a clear offline message on that reel. The feed survives.

## Feed law (option C, operator ruling 2026-11-28)
- The full list is never bundled and never baked into the APK. It is ~3.6 MB and
  grows daily; bundling it would freeze "the daily feed" at build time.
- On launch the app sends a conditional GET with `If-None-Match` from the stored
  validator. Weak and strong validators are equivalent (`W/` is stripped before the
  comparison) — Cloudflare weakens validators and nginx has served both forms of
  this path within minutes, so a byte-exact comparison would re-transfer 3.6 MB on
  every launch.
- `304` → render the cached copy. `200` → replace the cache. Any error → the cached
  copy, then the bundled sample. A body that fails to parse is an error: a corrupt
  feed must not overwrite the only copy known to render.
- Cache and validator are stored as one record, replaced together, never merged.
- The chooser picks a channel first (uniform over the `channels` table), then a clip
  from it — never a clip from the whole list. A flat shuffle lets a 300-clip channel
  take 97% of the screen and bury a 3-clip channel forever.
- A feed with no usable `channelId` must say so on screen. Never fall back to a flat
  shuffle in silence.

## Seam wall
- `src/lib/api.ts` is the seam: the only file in `src/` that calls `fetch(` or names the
  feed origin. Pages import the seam. Nothing else reaches the network.
- `src/lib/embeds/hosts.ts` is the only file that names a playback host — the poster CDN and
  the official IFrame player. Host and URL knowledge only: no player code (R-37), and mounting
  the player stays Phase C's act. The seam re-exports `posterUrl` from it, so a page never
  spells a playback host and never has to know which file holds it.
- `src/lib/cap/**` is the only place that touches platform globals (storage today).
- The two exceptions the fence grants are the seam and `src/lib/embeds/` (YouTube
  embed hosts). Nothing else may live in either.
- `tests/network-fence.test.ts` is the gate that keeps all of this true.

## Languages
- EN and AR ship together. AR renders RTL.

## Version law (R-2, this app's own ruling)
- First release: `versionName "1"` with `versionCode 1`.
- `versionCode` gains +1 per signed release.
- `versionName` stays `"1"` until the operator names a new one.
- APK only — no AAB, no Play Console action, no upload.
- No seat bumps a version on its own initiative. A seat that thinks a bump is due files a
  finding and waits for the operator.

## Traps
- The appId is all-lowercase and immutable. Anything that capitalizes a segment of
  `cloud.redseafire.zekr` is a bug, and no seat may lowercase an id it did not write.
- `base: './'` and `createHashRouter` are load-bearing: absolute base or path history gives a
  blank WebView on device while looking fine in the browser.
- The three allow-listed origin kinds are the whole network surface. A "helpful" preload,
  analytics, or thumbnail fetch from anywhere else breaks the allow-list.
- `If-None-Match` is not a CORS-safelisted header: the browser preflights it. The feed
  origin must answer that preflight, or the conditional request never leaves the WebView and
  the app silently lives off the cache forever.
- The validator is compared after stripping `W/`. Never compare it byte-exact.
- When a gate fails for a new reason, append one trap.
