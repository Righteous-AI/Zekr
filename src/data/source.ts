// The only reel list the bundle contains: the small sample the app ships as its first-run,
// no-network fallback. This file is the single place allowed to name that JSON module.
//
// The full feed is NEVER imported here or anywhere else. It is fetched at runtime by the seam
// (`src/lib/api.ts`), revalidated with `If-None-Match`, and kept in the offline cache — so the
// bundle and the APK stay the same size whether the feed has 10,000 clips or 100,000, and the
// app's first screen is never frozen on the day the APK was built. The historical static import
// of a full-list JSON (the `SAMPLE` switch that lived here) is retired with option C, and
// `tests/network-fence.test.ts` fails any file that imports a `reels.json`.
export { default as bundledSample } from './reels.sample.json';
