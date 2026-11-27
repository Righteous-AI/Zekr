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
- Reel source: `src/data/reels.json` (schema `zekr-reels-v1`: id, platform, url,
  title, channel, tags, categories). Hand-picked rows only; titles/channels are
  filled at curation time with `scripts/fill-meta.mjs`. `src/data/reels.sample.json`
  is test-only data (HackerTube subset, see `NOTICE`); `src/data/source.ts` picks
  which one the app loads.
- Working paper (plans, briefs, verdicts) lives OUTSIDE this repository and is never
  published here. Do not create an `auditor/` directory in this repo — it is ignored.

## Network law — allow-list
- Sanctioned origins: the official YouTube IFrame player and the official TikTok embed player.
  Nothing else, for any reason.
- No analytics. No scraping. No downloading. No saved video files. No accounts.
- Gate wording for this app is "no non-embed origin requests", never "zero network".
- The shell, the layout and the reel list render with no network at all.
- A reel whose embed cannot load shows a clear offline message on that reel. The feed survives.

## Seam wall
- Pages import `src/lib/api.ts` only. Nothing else reaches the platform or the network.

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
- Keep the embed players the only network consumers; a "helpful" preload or thumbnail fetch
  from another origin breaks the allow-list.
- When a gate fails for a new reason, append one trap.
