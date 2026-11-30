// THE PLAYBACK HOST TABLE. The only place under `src/` that writes the playback hosts: the
// poster CDN and the official YouTube IFrame player's privacy-enhanced host. It lives in
// `src/lib/embeds/` — the one location the network fence grants besides the seam. The gate is
// mechanical about it: `allowedLocationsFor()` in `tests/network-fence.test.ts` sends every
// embed host to this directory only, the poster host to this directory or the seam, and the feed
// host to `src/lib/api.ts` alone. Move one of these literals and that gate names the file.
//
// Host and URL knowledge only, which is what makes it legal: R-37 forbids self-hosted player
// code, and this file holds none. No element is created, no player script is loaded, no request
// is made — it answers "what string goes in the src attribute", "which parameters go with it" and
// "which script installs the platform's own player", and nothing else. The mounting arrived as
// `src/components/ReelPlayer.tsx` in B42: it imports the constants below and adds no host of its
// own, which is the only reason this file's rule survives the mounting.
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
 *   controls=1    the official player's own bar is the control (native-controls branch): its
 *                 play/pause circle and seek bar belong to YouTube, and this app ships no player
 *                 code to replace them
 *
 * Deliberately absent. `modestbranding`: YouTube retired it in 2024, and a dead parameter in the
 * one embed builder is a claim that outlives its author. `enablejsapi` and `origin`: they belong to
 * the player OBJECT and not to this source string — they enter through `PLAYER_PARAMS` below, where
 * the first one lives, and `origin` is never spelled in this file at all because it names the app's
 * own host and is read at runtime by the mounting. `tests/embed-hosts.test.ts` pins this builder's
 * parameter set exactly.
 */
export const EMBED_PARAMS = {
  rel: '0',
  playsinline: '1',
  controls: '1',
  iv_load_policy: '3',
  fs: '0',
  disablekb: '1',
}

/**
 * Poster URL for a clip id. The id is validated, not merely escaped: encoding alone keeps a
 * hostile id inside this origin, but it also asks the CDN for a poster that cannot exist. An id
 * that is not a YouTube video id gets no URL at all, and the tile renders without a picture.
 */
/**
 * The script that installs the platform's own player namespace. Spelled once, and here, because
 * this directory is the only place the network fence will accept a playback host: this URL rides the
 * SAME `youtube.com` allow-list entry the privacy-enhanced embed host rides, through the fence's
 * dot-boundary rule (`host === allowed || host.endsWith('.' + allowed)`, measured at
 * `tests/network-fence.test.ts:92` at this card's base). That is why this constant needed no new
 * allow-list entry, and why the fence's digest equality leg is in this card's instrument: the
 * allow-list is the promise, and the digest is the proof nobody widened it. Loading the script is the
 * mounting's act (it appends the tag from an effect), never this file's.
 */
export const IFRAME_API_URL = 'https://www.youtube.com/iframe_api'

/**
 * The parameters the player OBJECT is addressed with: the embed set above plus the one that only
 * means something once something can be told to do things —
 *   enablejsapi=1  the mounting may reach the player at all (play, pause, mute, unmute, destroy)
 *
 * `origin` is deliberately NOT held here. Its value is this app's own host, and this file may not
 * name one: the mounting reads it from `window.location.origin` at runtime, so the string exists in
 * exactly one place — the reader's own address — and in no source file. `EMBED_PARAMS` is spread in
 * rather than repeated, so a clip is addressed identically whether it is only pictured or played.
 */
export const PLAYER_PARAMS = {
  ...EMBED_PARAMS,
  enablejsapi: '1',
}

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
