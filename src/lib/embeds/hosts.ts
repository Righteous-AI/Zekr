// THE PLAYBACK HOST TABLE. The only place under `src/` that writes the playback hosts: the
// poster CDN and the official YouTube IFrame player's privacy-enhanced host. It lives in
// `src/lib/embeds/` — the one location the network fence grants besides the seam. The gate is
// mechanical about it: `allowedLocationsFor()` in `tests/network-fence.test.ts` sends every
// embed host to this directory only, the poster host to this directory or the seam, and the feed
// host to `src/lib/api.ts` alone. Move one of these literals and that gate names the file.
//
// Host and URL knowledge only, which is what makes it legal: R-37 forbids self-hosted player
// code, and this file holds none. No element is created, no player script is loaded, no request
// is made — it answers "what string goes in the src attribute" and nothing else. Mounting the
// player stays Phase C's act.
//
// Both builders return the empty string for anything that is not an eleven-character video id,
// so a malformed id never reaches a URL — the rule `posterUrl` carried when it lived in the
// seam (landed in `ee463e8`), asserted by `tests/feed-source.test.ts`.

import { VIDEO_ID } from '../../types/reel'

/** The poster CDN — allow-list group (c). Spelled once, here and nowhere else. */
export const POSTER_ORIGIN = 'https://i.ytimg.com'
/** The poster this app asks for: 480x360, which is what a tile box is. */
export const POSTER_FILE = 'hqdefault.jpg'
/** The official IFrame player, privacy-enhanced host — allow-list group (b). Spelled once, here. */
export const EMBED_ORIGIN = 'https://www.youtube-nocookie.com'

/**
 * The parameter set the official player is addressed with, decided once so every reel is
 * mounted identically:
 *   rel=0         the player's end screen offers this channel instead of the platform's
 *   playsinline=1 the clip plays inside the tile instead of taking over the screen
 *   controls=1    the official player keeps its own controls: this app ships no player code to
 *                 replace them (R-37), so muting them would strand a reel with no way to pause
 *
 * Deliberately absent. `modestbranding`: YouTube retired it in 2024, and a dead parameter in the
 * one embed builder is a claim that outlives its author. `enablejsapi` and `origin`: those belong
 * to Phase C with the mounting, and `origin` names the app's own host — a host this file is not
 * allowed to name (the seam owns it alone).
 */
export const EMBED_PARAMS = {
  rel: '0',
  playsinline: '1',
  controls: '1',
}

/**
 * Poster URL for a clip id. The id is validated, not merely escaped: encoding alone keeps a
 * hostile id inside this origin, but it also asks the CDN for a poster that cannot exist. An id
 * that is not a YouTube video id gets no URL at all, and the tile renders without a picture.
 */
export function posterUrl(id: string): string {
  if (!VIDEO_ID.test(id)) return ''
  return `${POSTER_ORIGIN}/vi/${id}/${POSTER_FILE}`
}

/**
 * The player source for one clip, on the privacy-enhanced host. Validated exactly like
 * `posterUrl` and for the same reason: an id that is not a video id must not reach a URL,
 * whichever builder is handed it. Returns a string only — building or mounting an element is not
 * this file's act, and Phase C has not asked for one yet.
 */
export function embedSrc(id: string): string {
  if (!VIDEO_ID.test(id)) return ''
  return `${EMBED_ORIGIN}/embed/${id}?${new URLSearchParams(EMBED_PARAMS).toString()}`
}
