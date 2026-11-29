// B38 — DATA TRUTH. The shipped feed surface pinned by a test, not rebuilt.
//
// This file asserts what the seam (`src/lib/api.ts`), the parser (`src/types/reel.ts`), the cache
// (`src/lib/cap/feedStore.ts`) and the two JSON files under `src/data/` ALREADY do at the frozen base
// `8a036ce`: the 30-row sample the bundle carries, the `zekr-reels-v3` decode, the ETag 304 ladder,
// the cache round-trip, and the picker facts. Facts about shipped bytes only — nothing here asks the
// app to become something it is not. Card: `auditor/PLAN.md` Step B38; the card's `- verify:` greps
// lean on the five anchor names (`sameEtag`, `refreshFeed`, `SAMPLE_FEED`, `buildQueue`,
// `usesChannelFirst`) and on six `it(`-legs, one per surface below.
//
// Deliberately ABSENT, and named so nobody adds it later under this card's number:
//   * any client-side `cap 300` or newest-first assertion. No cap limit exists anywhere in `src/`
//     (measured census at base), the trim is a property of the owner-side build the operator ruled
//     SKIP (paper `3d29566`), and the order rows arrive in is a server property. A leg for either
//     would be a test of a file that does not exist.
//   * the timeout/abort path and the poster builder, already pinned by name in
//     `tests/feed-source.test.ts`. Where this file re-fires a fact that file also holds (the 304
//     kinds, the drop rules), it re-fires it as a statement about the DATA with different
//     assertions — the overlap is named here so neither file gets deleted later as dead weight.
//
// node environment, no DOM, no dependency, no network. The only stand-in is the `fetchImpl` the seam
// already accepts, and `feedStore` degrades to its documented process-lifetime map where `indexedDB`
// is absent — that is the module's own tested path, not a mock of it.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  FEED_ORIGIN,
  FEED_TIMEOUT_MS,
  FEED_URL,
  SAMPLE_FEED,
  buildQueue,
  cachedFeed,
  loadFeed,
  refreshFeed,
  sameEtag,
  usesChannelFirst,
} from '../src/lib/api'
import { clearCache, readCache, writeCache } from '../src/lib/cap/feedStore'
import { normalise, type Feed } from '../src/types/reel'

const SAMPLE_PATH = join('src', 'data', 'reels.sample.json')
const TOMBSTONE_PATH = join('src', 'data', 'reels.json')

const VIDEO_ID = /^[0-9A-Za-z_-]{11}$/
const cid = (n: number) => `UC${String(n).padStart(2, '0')}${'k'.repeat(20)}`
/** 11 characters, so the parser accepts it as a video id. */
const vid = (n: number) => `V${String(n).padStart(10, '0')}`

/** The validator as nginx answers this path: weak, quoted. */
const WEAK = 'W/"6b0abfc5-6d6d4"'
const STRONG = '"6b0abfc5-6d6d4"'

function row(n: number, channelId: string | null, platform = 'youtube') {
  return {
    id: vid(n),
    platform,
    url: 'https://www.youtube.com/watch?v=' + vid(n),
    title: 'clip ' + n,
    channel: 'channel ' + n,
    ...(channelId === null ? {} : { channelId }),
    tags: [],
    categories: [],
    publishedAt: '2026-11-2' + (n % 8) + 'T00:00:00Z',
    durationSec: 30 + n,
  }
}

/** A v3 document with one duplicate id, one unusable id, one foreign platform, one ghost channel. */
function v3Doc() {
  return {
    schema: 'zekr-reels-v3',
    generatedAt: '2026-11-28T11:49:25Z',
    count: 6,
    channels: [
      { channelId: cid(1), channel: 'alpha', handle: '@alpha', count: 2 },
      { channelId: cid(2), channel: 'beta', handle: '@beta', count: 1 },
      // declared, but no row today: the table is filtered to what is present, never synthesised.
      { channelId: cid(3), channel: 'gamma', handle: '@gamma', count: 9 },
      { channelId: 'not-a-channel-id', channel: 'junk', handle: 'junk', count: 4 },
    ],
    reels: [
      row(1, cid(1)),
      row(2, cid(1)),
      row(3, cid(2)),
      row(1, cid(1)), // duplicate id: dropped, the copy is one clip not two
      { ...row(4, cid(3)), id: 'short' }, // not an 11-char video id: dropped
      row(5, cid(3), 'vimeo'), // not YouTube: dropped, this build ships one player
    ],
  }
}

const v3Body = (rows: number) =>
  JSON.stringify({
    schema: 'zekr-reels-v3',
    generatedAt: '2026-11-28T11:49:25Z',
    channels: [{ channelId: cid(1), channel: 'alpha', handle: '@alpha', count: rows }],
    reels: Array.from({ length: rows }, (_, i) => row(i + 1, cid(1))),
  })

/** Three declared channels of different sizes, one undeclared channel, and two rows with no id. */
function pickerDoc() {
  const sizes = new Map<string, number>([
    [cid(1), 5],
    [cid(2), 2],
    [cid(3), 1],
  ])
  const reels: unknown[] = []
  let n = 1
  for (const [channelId, size] of sizes) {
    for (let i = 0; i < size; i++) reels.push(row(n++, channelId))
  }
  for (let i = 0; i < 2; i++) reels.push(row(n++, cid(9))) // rows whose channel nobody declared
  for (let i = 0; i < 2; i++) reels.push(row(n++, null)) // sample-shaped rows: nothing to group by
  return {
    schema: 'zekr-reels-v3',
    generatedAt: '2026-11-28T11:49:25Z',
    channels: [...sizes.keys()].map((channelId, i) => ({
      channelId,
      channel: 'channel ' + (i + 1),
      handle: '@c' + (i + 1),
      count: sizes.get(channelId) as number,
    })),
    reels,
  }
}

/** A fetch stand-in that records the request the seam actually made. */
function fakeFetch(respond: () => Response) {
  const calls: Array<{ url: string; headers: Record<string, string> }> = []
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString()
    calls.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()) })
    return respond()
  }) as unknown as typeof fetch
  return { impl, calls }
}

const json = (body: string, status = 200, etag: string | null = WEAK) =>
  new Response(status === 304 ? null : body, {
    status,
    headers: { 'content-type': 'application/json', ...(etag === null ? {} : { etag }) },
  })

/** A deterministic generator: two runs of the same seed must agree, or the queue is untestable. */
function seeded(start: number) {
  let s = start
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

beforeEach(async () => {
  // The in-memory fallback is process-lifetime: each leg starts from "this device has never cached".
  await clearCache()
})

describe('data truth: the sample the bundle ships', () => {
  it('is 30 usable v1 rows with no channel ids, and it is exactly what SAMPLE_FEED and a no-network first launch render', async () => {
    const raw = readFileSync(SAMPLE_PATH, 'utf8')
    const doc = JSON.parse(raw) as { schema: string; note?: string; reels: Array<Record<string, unknown>>; channels?: unknown[] }
    expect(doc.schema).toBe('zekr-reels-v1')
    expect(doc.reels).toHaveLength(30)
    expect(raw.match(/"id":/g) ?? [], 'one id key per row, and no second list').toHaveLength(30)
    for (const r of doc.reels) {
      expect(VIDEO_ID.test(String(r.id)), String(r.id)).toBe(true)
      expect(r.platform).toBe('youtube')
      expect('channelId' in r).toBe(false)
    }
    // v1 carries no channel table, which is why the picker refuses to call this feed balanced.
    expect(Array.isArray(doc.channels)).toBe(false)

    // The curator scratch file beside it is empty: one data source, never two.
    const tombstone = JSON.parse(readFileSync(TOMBSTONE_PATH, 'utf8')) as { schema: string; reels: unknown[] }
    expect(tombstone.reels).toEqual([])
    expect(normalise(tombstone, 'sample')).toBe(null)

    // What the bundle actually hands the seam, parsed once at module load.
    expect(SAMPLE_FEED).not.toBe(null)
    expect(SAMPLE_FEED?.schema).toBe('zekr-reels-v1')
    expect(SAMPLE_FEED?.count).toBe(30)
    expect(SAMPLE_FEED?.reels).toHaveLength(30)
    expect(SAMPLE_FEED?.origin).toBe('sample')
    expect(SAMPLE_FEED?.channels).toHaveLength(0)
    expect(SAMPLE_FEED?.reels.every((r) => r.channelId === null)).toBe(true)

    // The last rung of the ladder, on a device with neither cache nor network.
    const cold = fakeFetch(() => {
      throw new TypeError('no network')
    })
    const { feed, trail } = await loadFeed({ fetchImpl: cold.impl })
    expect(feed?.origin).toBe('sample')
    expect(feed?.count).toBe(30)
    expect(trail[trail.length - 1]).toContain('bundled sample')
    expect(trail[trail.length - 1]).toContain('30 clips')

    // The dev switch renders the same copy without sending a request at all.
    const forced = fakeFetch(() => {
      throw new TypeError('must never be called')
    })
    const result = await loadFeed({ fetchImpl: forced.impl, forceSample: true })
    expect(forced.calls).toHaveLength(0)
    expect(result.feed?.count).toBe(30)
    expect(result.trail[0]).toContain('forced')
  })
})

describe('data truth: the ETag ladder', () => {
  it('sameEtag compares validators the way If-None-Match means them and never matches a missing one', () => {
    // Weak and strong forms of one tag are one validator; a byte-exact test would re-download
    // 3.6 MB a day per handset.
    expect(sameEtag(WEAK, STRONG)).toBe(true)
    expect(sameEtag(STRONG, WEAK)).toBe(true)
    expect(sameEtag(WEAK, WEAK)).toBe(true)
    expect(sameEtag(' W/"abc-1" ', '"abc-1"')).toBe(true)
    // Different opaque tags, and the empty cases that must never be read as a match.
    expect(sameEtag(STRONG, '"6b0abfc5-6d6d5"')).toBe(false)
    expect(sameEtag(STRONG, 'W/"6b0abfc5-6d6d4" extra')).toBe(false)
    expect(sameEtag('W/', 'W/')).toBe(false)
    expect(sameEtag('', STRONG)).toBe(false)
    expect(sameEtag(null, STRONG)).toBe(false)
    expect(sameEtag(STRONG, null)).toBe(false)
    expect(sameEtag(null, null)).toBe(false)
  })

  it('refreshFeed sends the stored validator, answers 304 as the notmodified kind, and calls a 304 with no cached copy a failure', async () => {
    const body = v3Body(3)
    await writeCache(WEAK, body)

    const first = fakeFetch(() => json('', 304))
    const result = await refreshFeed({ fetchImpl: first.impl })
    expect(first.calls).toHaveLength(1)
    expect(first.calls[0].url).toBe(FEED_URL)
    expect(FEED_URL.startsWith(FEED_ORIGIN)).toBe(true)
    // Byte-exact, weak prefix kept: the validator is stored as the server sent it.
    expect(first.calls[0].headers['if-none-match']).toBe(WEAK)
    expect(first.calls[0].headers.accept).toBe('application/json')
    expect(result).toEqual({ kind: 'notmodified', status: 304 })
    // A 304 transfers nothing and changes nothing: the stored copy is still the same bytes.
    const after = await readCache()
    expect(after?.body).toBe(body)
    expect(after?.etag).toBe(WEAK)

    // A 304 with nothing stored is the next rung, not a success: there is no copy to render.
    await clearCache()
    const second = fakeFetch(() => json('', 304))
    expect(await refreshFeed({ fetchImpl: second.impl })).toEqual({
      kind: 'failed',
      status: 304,
      reason: 'no-cached-copy',
    })

    // First launch: no validator stored, so none is sent, and the timeout the seam declares is the one shipped.
    const third = fakeFetch(() => json('', 304))
    await refreshFeed({ fetchImpl: third.impl })
    expect(third.calls[0].headers['if-none-match']).toBeUndefined()
    expect(FEED_TIMEOUT_MS).toBe(10000)
  })
})

describe('data truth: the cache', () => {
  it('holds one copy whose body and validator come back byte-identical, and forgets them together', async () => {
    const body = v3Body(2)
    await writeCache(STRONG, body)
    const stored = await readCache()
    expect(stored?.body).toBe(body)
    expect(stored?.etag).toBe(STRONG)
    expect(Number.isNaN(Date.parse(stored?.storedAt ?? ''))).toBe(false)
    // The cached copy goes through the same validator as a network body, and says where it came from.
    const throughFeed = await cachedFeed()
    expect(throughFeed?.origin).toBe('cache')
    expect(throughFeed?.count).toBe(2)

    // A write REPLACES: the cache never holds two feeds stitched together.
    await writeCache(WEAK, v3Body(1))
    expect((await readCache())?.body).toBe(v3Body(1))
    expect((await readCache())?.etag).toBe(WEAK)
    expect((await cachedFeed())?.count).toBe(1)

    // Body and validator are one decision: clearCache drops both, and there is no half-state.
    await clearCache()
    expect(await readCache()).toBe(null)
    expect(await cachedFeed()).toBe(null)

    // An empty body is refused, so the cache cannot store a copy that renders nothing.
    await writeCache(STRONG, '')
    expect(await readCache()).toBe(null)

    // Bytes that will not parse are a cache MISS for the feed, and still readable bytes for a diagnostic.
    await writeCache(null, 'not json at all')
    expect((await readCache())?.body).toBe('not json at all')
    expect((await readCache())?.etag).toBe(null)
    expect(await cachedFeed()).toBe(null)
  })
})

describe('data truth: the v3 payload decode', () => {
  it('turns a zekr-reels-v3 document into the feed the screen renders, through normalise and through the seam', async () => {
    const doc = v3Doc()
    const feed = normalise(doc, 'network')
    expect(feed).not.toBe(null)
    expect(feed?.schema).toBe('zekr-reels-v3')
    expect(feed?.generatedAt).toBe('2026-11-28T11:49:25Z')
    // Six rows arrive, three survive: a duplicate id, a non-video id and a foreign platform.
    expect(feed?.count).toBe(3)
    expect(feed?.reels.map((r) => r.id)).toEqual([vid(1), vid(2), vid(3)])
    // The declared table survives only where a row is present; the ghost channel and the junk id do not.
    expect(feed?.channels.map((c) => c.channelId)).toEqual([cid(1), cid(2)])
    expect(feed?.origin).toBe('network')
    // The row shape the player and the picker consume.
    expect(feed?.reels[0].channelId).toBe(cid(1))
    expect(feed?.reels[0].durationSec).toBe(31)
    expect(feed?.reels[0].publishedAt).toBe('2026-11-21T00:00:00Z')
    expect(feed?.reels[0].platform).toBe('youtube')

    // The same bytes arriving over the seam land in the cache with the validator the server sent.
    const { impl } = fakeFetch(() => json(JSON.stringify(doc), 200, STRONG))
    const result = await refreshFeed({ fetchImpl: impl })
    expect(result.kind).toBe('updated')
    expect(result.kind === 'updated' ? result.status : null).toBe(200)
    expect(result.kind === 'updated' ? result.feed.count : 0).toBe(3)
    expect((await readCache())?.etag).toBe(STRONG)
    expect((await cachedFeed())?.count).toBe(3)

    // And the ladder reports the fresh copy as the one it rendered.
    const fresh = fakeFetch(() => json(JSON.stringify(doc), 200, STRONG))
    const loaded = await loadFeed({ fetchImpl: fresh.impl })
    expect(loaded.feed?.origin).toBe('network')
    expect(loaded.trail[0]).toContain('network 200')
    expect(loaded.trail[0]).toContain('3 clips')
  })
})

describe('data truth: the picker facts', () => {
  it('buckets rows per channel, places one clip per channel in the first pass, appends orphans last, and stays a seeded permutation; usesChannelFirst names when that is honest', () => {
    const feed = normalise(pickerDoc(), 'network') as Feed
    expect(feed.count).toBe(12)
    const random = seeded(11)
    const queue = buildQueue(feed.reels, feed.channels, random)

    // A permutation of the rows it was given: nothing invented, nothing dropped.
    expect(queue).toHaveLength(feed.reels.length)
    expect(new Set(queue.map((r) => r.id)).size).toBe(queue.length)

    // First pass: one clip from every channel that has rows — the declared roster and the
    // undeclared channel alike, whatever the channel's size.
    const grouped = new Set(feed.reels.map((r) => r.channelId).filter((c) => c !== null))
    expect(grouped.size).toBe(4)
    const firstPass = queue.slice(0, grouped.size)
    expect(new Set(firstPass.map((r) => r.channelId)).size).toBe(4)
    // The 5-clip channel takes exactly one of the first four positions, not five.
    expect(firstPass.filter((r) => r.channelId === cid(1))).toHaveLength(1)

    // Rows with no channel id are appended after every grouped row: the picker cannot balance what
    // it cannot group, and it says so rather than smuggling them into the rotation.
    const orphanIds = feed.reels.filter((r) => r.channelId === null).map((r) => r.id)
    expect(orphanIds).toHaveLength(2)
    expect(queue.slice(queue.length - orphanIds.length).map((r) => r.id).sort()).toEqual([...orphanIds].sort())

    // Deterministic under a seed, and still a permutation without one.
    expect(buildQueue(feed.reels, feed.channels, seeded(11)).map((r) => r.id)).toEqual(queue.map((r) => r.id))
    const open = buildQueue(feed.reels, feed.channels)
    expect(open).toHaveLength(feed.reels.length)
    expect(new Set(open.map((r) => r.id)).size).toBe(open.length)

    // The question the screen asks before trusting any of the above.
    expect(usesChannelFirst(feed)).toBe(true)
    expect(usesChannelFirst(SAMPLE_FEED as Feed)).toBe(false)
  })
})
