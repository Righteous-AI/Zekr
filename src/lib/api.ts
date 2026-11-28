// THE SEAM. The only file in `src/` that names the feed origin, and the only file that calls
// `fetch(` (AI_RULES.md → "Network law", enforced literal-by-literal by
// `tests/network-fence.test.ts`). One host, spelled once, auditable in one breath:
//
//   https://zekr.theredsea.top   the feed, the app's own server
//
// The playback hosts are not this file's business. `src/lib/embeds/hosts.ts` owns the poster
// derivation and the official player's source builder, because that is the only other location
// the fence grants. `posterUrl` is re-exported at the foot of this file, so no page had to
// change its import when the host moved.
//
// Startup ladder (owner decision, option C, 2026-11-28):
//
//   1. conditional GET of reels.json, `If-None-Match` built from the stored ETag
//   2. 304             -> render the cached copy; same validator, no new bytes
//   3. 200             -> parse, validate, replace cache + validator, render it
//   4. any other error -> the cached copy
//   5. no cache        -> the bundled ~30-clip sample
//   6. none of those   -> `feed: null`, and the screen says so
//
// The full list is never imported anywhere in this app (see `src/data/source.ts`): 10,461 rows
// baked into the APK would freeze "the daily feed" at build time and grow the install forever.

import { bundledSample } from '../data/source'
import { normalise, type ChannelRow, type Feed, type Reel } from '../types/reel'
import { readCache, writeCache } from './cap/feedStore'

export const FEED_ORIGIN = 'https://zekr.theredsea.top'
/**
 * The feed endpoint, spelled once, in one piece. Not built from parts at the call site: the
 * network fence reads this file for the literal, and a concatenated origin is exactly what a
 * URL-scan fence cannot see.
 */
export const FEED_URL = 'https://zekr.theredsea.top/reels.json'

/** How long to wait for the feed before falling through to a local copy. */
export const FEED_TIMEOUT_MS = 10000

/** The bundled fallback: 30 clips, one per channel. Parsed once at module load. */
export const SAMPLE_FEED: Feed | null = normalise(bundledSample, 'sample')

type FetchImpl = typeof fetch

export interface FeedLoadOptions {
  /** Injected in tests and in the preview build. Defaults to the platform `fetch`. */
  fetchImpl?: FetchImpl
  /** `?sample=1` (dev) skips the network entirely and shows the bundled copy. */
  forceSample?: boolean
  timeoutMs?: number
}

export type Refresh =
  | { kind: 'updated'; feed: Feed; status: number }
  | { kind: 'notmodified'; status: number }
  | { kind: 'failed'; status: number | null; reason: string }

/**
 * ETag comparison that accepts weak validators.
 *
 * nginx answers this path with `W/"…"` and Cloudflare rewrites validators to weak on the way
 * out, so a byte-exact comparison would call the unchanged feed "new" on every launch and
 * transfer 3.6 MB a day per handset for nothing. `W/` changes the meaning of `If-Match` only;
 * for `If-None-Match` it carries no condition, so comparing the opaque tag after dropping the
 * prefix is the correct comparison here, not a tolerance.
 */
export function sameEtag(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return false
  const strip = (s: string) => s.trim().replace(/^W\//, '')
  const left = strip(a)
  const right = strip(b)
  return left !== '' && right !== '' && left === right
}

/**
 * One conditional GET. Never throws. A 200 whose body will not parse into renderable rows is
 * reported as `failed`, because the ladder needs the next rung, not a partial truth — and the
 * cache is left untouched, since it is the only copy known to render.
 */
export async function refreshFeed(options: FeedLoadOptions = {}): Promise<Refresh> {
  const doFetch = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? FEED_TIMEOUT_MS

  const cache = await readCache()
  const headers: Record<string, string> = { accept: 'application/json' }
  if (cache?.etag) headers['if-none-match'] = cache.etag

  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), timeoutMs)
  let response: Response
  try {
    response = await doFetch(FEED_URL, { method: 'GET', headers, signal: abort.signal })
  } catch (error) {
    clearTimeout(timer)
    return { kind: 'failed', status: null, reason: error instanceof Error ? error.name : 'fetch-threw' }
  }
  clearTimeout(timer)

  if (response.status === 304) {
    return cache === null
      ? { kind: 'failed', status: 304, reason: 'no-cached-copy' }
      : { kind: 'notmodified', status: 304 }
  }
  if (!response.ok) return { kind: 'failed', status: response.status, reason: `http-${response.status}` }

  let feed: Feed | null = null
  let body = ''
  try {
    body = await response.text()
    feed = normalise(JSON.parse(body) as unknown, 'network')
  } catch {
    feed = null
  }
  if (feed === null || body === '') return { kind: 'failed', status: response.status, reason: 'unparseable-body' }

  const etag = response.headers.get('etag')
  await writeCache(etag && etag !== '' ? etag : null, body)
  return { kind: 'updated', feed, status: response.status }
}

/** The cached copy, put through the same validator as a network body. */
export async function cachedFeed(): Promise<Feed | null> {
  const cache = await readCache()
  if (cache === null) return null
  try {
    return normalise(JSON.parse(cache.body) as unknown, 'cache')
  } catch {
    return null
  }
}

export interface FeedResult {
  feed: Feed | null
  /** What was tried and what happened, in order. Rendered in the status strip. */
  trail: string[]
}

/** Run the ladder. The only entry point the app uses to obtain clips. */
export async function loadFeed(options: FeedLoadOptions = {}): Promise<FeedResult> {
  if (options.forceSample) {
    return SAMPLE_FEED === null
      ? { feed: null, trail: ['sample:empty'] }
      : { feed: SAMPLE_FEED, trail: [`sample:${SAMPLE_FEED.count} (forced)`] }
  }

  const refresh = await refreshFeed(options)
  const trail = [
    refresh.kind === 'updated'
      ? `network ${refresh.status} · ${refresh.feed.count} clips`
      : refresh.kind === 'notmodified'
        ? 'network 304 · unchanged'
        : `network failed (${refresh.reason})`,
  ]
  if (refresh.kind === 'updated') return { feed: refresh.feed, trail }

  const cache = await cachedFeed()
  if (cache !== null) {
    trail.push(`cached copy · ${cache.count} clips · generated ${cache.generatedAt ?? 'unknown'}`)
    return { feed: cache, trail }
  }
  if (SAMPLE_FEED !== null) {
    trail.push(`bundled sample · ${SAMPLE_FEED.count} clips (no cached copy yet)`)
    return { feed: SAMPLE_FEED, trail }
  }
  trail.push('nothing to show')
  return { feed: null, trail }
}

/**
 * `posterUrl` re-exported, not implemented here. The poster derivation — and the official
 * player's source builder that joins it — live in `src/lib/embeds/hosts.ts`, the only location
 * besides this seam that the fence lets name a playback host. Pages and tests keep importing
 * `posterUrl` from the seam, so moving the host cost them nothing; a caller that needs a player
 * source imports it from the embed layer directly.
 */
export { posterUrl } from './embeds/hosts'

// ---------------------------------------------------------------------------
// The picker (R-36: choose a CHANNEL first, then a clip — never a clip from the flat list).
// ---------------------------------------------------------------------------

/**
 * Round-robin one clip per channel, channels in random order.
 *
 * On a flat shuffle of 10,461 rows, `tafsircenter` (300 clips) takes 2.9 % of the queue and a
 * 3-clip channel takes 0.03 %: the 58 channels never all appear. Here the first pass places
 * one clip from every channel, so the first 58 positions cover 58/58 channels — 1/58 each,
 * whatever the channel's size. Once the small channels run out, the big ones legitimately
 * take the remaining positions.
 */
export function buildQueue(
  reels: Reel[],
  channels: ChannelRow[],
  random: () => number = Math.random,
): Reel[] {
  const byChannel = new Map<string, Reel[]>()
  const orphans: Reel[] = []
  for (const reel of reels) {
    if (reel.channelId === null) {
      orphans.push(reel)
      continue
    }
    const list = byChannel.get(reel.channelId)
    if (list) list.push(reel)
    else byChannel.set(reel.channelId, [reel])
  }

  const shuffle = <T,>(items: T[]): T[] => {
    const out = [...items]
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }

  // Randomize each channel's clips first (so a channel does not always start with its newest),
  // then walk the channels in random order, taking one clip from each per pass.
  // The `channels` table is the universe the pass walks: a channel the feed declares is a
  // channel the screen balances over, whether or not today's rows happen to include it. A
  // channel that shows up in rows but is missing from the table still gets served — after the
  // declared roster — so an undeclared channel can never jump the queue.
  const declared = shuffle(channels.map((c) => c.channelId)).filter((id) => byChannel.has(id))
  const declaredSet = new Set(declared)
  const undeclared = shuffle([...byChannel.keys()].filter((id) => !declaredSet.has(id)))
  const pools = declared.concat(undeclared).map((id) => shuffle(byChannel.get(id) as Reel[]))
  const order: Reel[] = []
  let remaining = pools.filter((p) => p.length > 0)
  while (remaining.length > 0) {
    const next: Reel[][] = []
    for (const pool of remaining) {
      const clip = pool.shift()
      if (clip !== undefined) order.push(clip)
      if (pool.length > 0) next.push(pool)
    }
    remaining = next
  }
  // Rows with no channel id (the bundled sample) get appended in random order: the picker
  // cannot balance what it cannot group, and `usesChannelFirst` below says so out loud.
  return order.concat(shuffle(orphans))
}

/** True when the queue above is honestly channel-first for this feed. */
export function usesChannelFirst(feed: Feed): boolean {
  return feed.channels.length > 0 && feed.reels.some((r) => r.channelId !== null)
}
