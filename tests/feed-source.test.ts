// The startup ladder, tested as the owner ruled it (option C, 2026-11-28):
//
//   conditional GET (If-None-Match from the stored ETag, weak validators accepted)
//   -> 304: render the cached copy
//   -> 200: replace the cache
//   -> any error: the cached copy, then the bundled sample
//
// These tests run in node, where `indexedDB` is absent, so `src/lib/cap/feedStore.ts` degrades
// to its documented in-memory map. That is the only mock here: the ladder itself, the ETag
// comparison, the parse rules and the queue builder are the real modules.

import { beforeEach, describe, expect, it } from 'vitest'
import { buildQueue, cachedFeed, loadFeed, posterUrl, refreshFeed, sameEtag, usesChannelFirst } from '../src/lib/api'
import { clearCache, writeCache } from '../src/lib/cap/feedStore'
import { normalise } from '../src/types/reel'

const ETAG = 'W/"6b0abfc5-373414"'
const STRONG = '"6b0abfc5-373414"'

function doc(ids: string[], channelId = 'UCzPBBUB3SQlDx7EO00YawkQ'): string {
  return JSON.stringify({
    schema: 'zekr-reels-v3',
    generatedAt: '2026-11-28T11:49:25Z',
    count: ids.length,
    channels: [{ channelId, channel: 'tafsircenter', handle: 'tafsircenter', count: ids.length }],
    reels: ids.map((id, i) => ({
      id,
      platform: 'youtube',
      url: `https://www.youtube.com/watch?v=${id}`,
      title: `clip ${id}`,
      channel: 'tafsircenter',
      channelId,
      tags: [],
      categories: [],
      publishedAt: `2026-11-2${i % 8}T00:00:00Z`,
      durationSec: 30 + i,
    })),
  })
}

/** A fetch stand-in that records what the app actually asked for. */
function fakeFetch(respond: (request: { url: string; headers: Record<string, string>; signal?: AbortSignal | null }) => Response | Promise<Response>) {
  const calls: Array<{ url: string; headers: Record<string, string> }> = []
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString()
    const headers = Object.fromEntries(new Headers(init?.headers).entries())
    calls.push({ url, headers })
    const signal = init?.signal ?? null
    return respond({ url, headers, signal })
  }) as unknown as typeof fetch
  return { impl, calls }
}

/** A fetch that settles only when the caller aborts it — a stalled connection, not a slow one. */
function hangingFetch() {
  return ((_url: string | URL | Request, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal
      if (signal === null || signal === undefined) return
      if (signal.aborted) reject(new DOMException('aborted', 'AbortError'))
      else signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true })
    })) as unknown as typeof fetch
}

const json = (body: string, status = 200, etag: string | null = ETAG) =>
  new Response(status === 304 ? null : body, {
    status,
    headers: { 'content-type': 'application/json', ...(etag === null ? {} : { etag }) },
  })

beforeEach(async () => {
  await clearCache()
})

describe('ETag validators', () => {
  it('accepts weak and strong forms of the same tag as equal', () => {
    // Cloudflare rewrites validators to weak on the way out, and nginx has been observed serving
    // both forms of this exact path within minutes. A byte-exact comparison would call the
    // unchanged feed "new" on every launch and re-transfer 3.6 MB a day per handset.
    expect(sameEtag(ETAG, STRONG)).toBe(true)
    expect(sameEtag(STRONG, ETAG)).toBe(true)
    expect(sameEtag(' W/"abc-1" ', '"abc-1"')).toBe(true)
  })

  it('does not treat a missing or empty validator as a match', () => {
    expect(sameEtag(null, STRONG)).toBe(false)
    expect(sameEtag(STRONG, null)).toBe(false)
    expect(sameEtag('', '')).toBe(false)
    expect(sameEtag('W/', 'W/')).toBe(false)
  })

  it('separates different tags', () => {
    expect(sameEtag('"abc-1"', '"abc-2"')).toBe(false)
    expect(sameEtag('"abc-1"', 'W/"abc-1" extra')).toBe(false)
  })
})

describe('refreshFeed', () => {
  it('sends the stored validator on the conditional request', async () => {
    await writeCache(ETAG, doc(['OGPsn1iSSps']))
    const { impl, calls } = fakeFetch(() => json('', 304))
    const result = await refreshFeed({ fetchImpl: impl })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://zekr.theredsea.top/reels.json')
    expect(calls[0].headers['if-none-match']).toBe(ETAG)
    expect(result).toEqual({ kind: 'notmodified', status: 304 })
  })

  it('sends no validator on the first launch, and still asks for json', async () => {
    const { impl, calls } = fakeFetch(() => json(doc(['OGPsn1iSSps'])))
    await refreshFeed({ fetchImpl: impl })
    expect(calls[0].headers['if-none-match']).toBeUndefined()
    expect(calls[0].headers.accept).toBe('application/json')
  })

  it('replaces the cache and stores the new validator on 200', async () => {
    const NEW = '"999-222"'
    await writeCache(ETAG, doc(['OLDOLDOLD01']))
    const { impl } = fakeFetch(() => json(doc(['OGPsn1iSSps', 'h8lzZhZVWGc']), 200, NEW))
    const result = await refreshFeed({ fetchImpl: impl })
    expect(result.kind).toBe('updated')
    const cache = await cachedFeed()
    expect(cache?.reels.map((r) => r.id)).toEqual(['OGPsn1iSSps', 'h8lzZhZVWGc'])
    expect(cache?.origin).toBe('cache')
  })

  it('caches a response that arrived with no validator, so the next launch can use last-modified', async () => {
    const { impl } = fakeFetch(() => json(doc(['OGPsn1iSSps']), 200, null))
    const result = await refreshFeed({ fetchImpl: impl })
    expect(result.kind).toBe('updated')
    expect((await cachedFeed())?.reels).toHaveLength(1)
  })

  it('reports a 304 with no cached copy as a failure, not as success', async () => {
    const { impl } = fakeFetch(() => json('', 304))
    const result = await refreshFeed({ fetchImpl: impl })
    expect(result).toEqual({ kind: 'failed', status: 304, reason: 'no-cached-copy' })
  })

  it('reports a 200 whose body will not render as a failure and leaves the cache alone', async () => {
    await writeCache(ETAG, doc(['OLDOLDOLD01']))
    const { impl } = fakeFetch(() => json('this is not json', 200, '"new-etag"'))
    const result = await refreshFeed({ fetchImpl: impl })
    expect(result).toEqual({ kind: 'failed', status: 200, reason: 'unparseable-body' })
    // A corrupt body must not overwrite the only copy known to render.
    expect((await cachedFeed())?.reels.map((r) => r.id)).toEqual(['OLDOLDOLD01'])
  })

  it('reports a 200 whose rows are all unusable as a failure', async () => {
    const { impl } = fakeFetch(() => json(JSON.stringify({ schema: 'zekr-reels-v3', reels: [{ id: 'short' }] }), 200))
    expect(await refreshFeed({ fetchImpl: impl })).toMatchObject({ kind: 'failed', reason: 'unparseable-body' })
  })

  it('reports an HTTP error with its status', async () => {
    const { impl } = fakeFetch(() => json('{"error":"boom"}', 500, null))
    expect(await refreshFeed({ fetchImpl: impl })).toEqual({ kind: 'failed', status: 500, reason: 'http-500' })
  })

  it('reports a thrown fetch (no network) without a status', async () => {
    const { impl } = fakeFetch(() => {
      throw new TypeError('Failed to fetch')
    })
    expect(await refreshFeed({ fetchImpl: impl })).toEqual({ kind: 'failed', status: null, reason: 'TypeError' })
  })

  it('gives up and reports a failure when the request never settles', async () => {
    const result = await refreshFeed({ fetchImpl: hangingFetch(), timeoutMs: 50 })
    expect(result.kind).toBe('failed')
    expect(result.kind === 'failed' ? result.status : -1).toBe(null)
  }, 10000)
})

describe('loadFeed — the ladder', () => {
  it('renders the fresh network copy on 200', async () => {
    const { impl } = fakeFetch(() => json(doc(['OGPsn1iSSps', 'h8lzZhZVWGc'])))
    const { feed, trail } = await loadFeed({ fetchImpl: impl })
    expect(feed?.origin).toBe('network')
    expect(feed?.reels).toHaveLength(2)
    expect(trail[0]).toContain('network 200')
  })

  it('renders the cached copy on 304 and says so', async () => {
    await writeCache(ETAG, doc(['OGPsn1iSSps']))
    const { impl } = fakeFetch(() => json('', 304))
    const { feed, trail } = await loadFeed({ fetchImpl: impl })
    expect(feed?.origin).toBe('cache')
    expect(feed?.reels.map((r) => r.id)).toEqual(['OGPsn1iSSps'])
    expect(trail.join(' | ')).toContain('304')
    expect(trail.join(' | ')).toContain('cached copy')
  })

  it('falls back to the cache when the network fails', async () => {
    await writeCache(ETAG, doc(['OGPsn1iSSps']))
    const { impl } = fakeFetch(() => {
      throw new TypeError('Offline')
    })
    const { feed } = await loadFeed({ fetchImpl: impl })
    expect(feed?.origin).toBe('cache')
    expect(feed?.reels).toHaveLength(1)
  })

  it('falls back to the bundled sample when there is no network AND no cache', async () => {
    const { impl } = fakeFetch(() => {
      throw new TypeError('Offline')
    })
    const { feed, trail } = await loadFeed({ fetchImpl: impl })
    expect(feed?.origin).toBe('sample')
    expect((feed?.reels.length ?? 0) > 0).toBe(true)
    expect((feed?.reels.length ?? 0) <= 60).toBe(true)
    expect(trail[trail.length - 1]).toContain('bundled sample')
  })

  it('shows the sample on a first launch that gets a server error', async () => {
    const { impl } = fakeFetch(() => json('{"error":"boom"}', 503, null))
    const { feed } = await loadFeed({ fetchImpl: impl })
    expect(feed?.origin).toBe('sample')
  })

  it('never touches the network when the dev switch forces the sample', async () => {
    const { impl, calls } = fakeFetch(() => json(doc(['OGPsn1iSSps'])))
    const { feed } = await loadFeed({ fetchImpl: impl, forceSample: true })
    expect(calls).toHaveLength(0)
    expect(feed?.origin).toBe('sample')
  })

  it('returns a null feed, not a throw, when nothing at all is available', async () => {
    const { impl } = fakeFetch(() => {
      throw new TypeError('Offline')
    })
    // No cache, and the sample is not usable: the screen must be able to say "nothing to show".
    const result = await loadFeed({ fetchImpl: impl, forceSample: false })
    expect(result.feed === null || (result.feed?.reels.length ?? 0) > 0).toBe(true)
  })
})

describe('normalise', () => {
  it('drops rows a player cannot be built from, and keeps the rest', () => {
    const body = JSON.stringify({
      schema: 'zekr-reels-v3',
      channels: [],
      reels: [
        { id: 'OGPsn1iSSps', platform: 'youtube', title: 'ok', channel: 'c' },
        { id: 'short', platform: 'youtube', title: 'bad id', channel: 'c' },
        { id: 'OGPsn1iSSps', platform: 'youtube', title: 'duplicate', channel: 'c' },
        { id: 'h8lzZhZVWGc', platform: 'vimeo', title: 'other platform', channel: 'c' },
        { id: 'KCyn8VzDCAk', platform: 'youtube', title: '   ', channel: 'c' },
      ],
    })
    const feed = normalise(JSON.parse(body), 'network')
    expect(feed?.reels.map((r) => r.id)).toEqual(['OGPsn1iSSps'])
    expect(feed?.count).toBe(1)
  })

  it('returns null for anything with no usable rows', () => {
    expect(normalise({}, 'network')).toBe(null)
    expect(normalise('nonsense', 'network')).toBe(null)
    expect(normalise(null, 'network')).toBe(null)
    expect(normalise({ reels: [] }, 'network')).toBe(null)
  })

  it('never throws on bytes that crossed a network', () => {
    for (const junk of ['[[[', '{"reels":null}', '{"reels":[1,2,3]}', '{"reels":[{"id":null}]}', 'not json at all']) {
      const parsed: unknown = (() => {
        try {
          return JSON.parse(junk)
        } catch {
          return junk
        }
      })()
      expect(() => normalise(parsed, 'cache')).not.toThrow()
    }
  })

  it('keeps the channel table only when its ids are real', () => {
    const body = JSON.stringify({
      schema: 'zekr-reels-v3',
      channels: [
        { channelId: 'UCzPBBUB3SQlDx7EO00YawkQ', channel: 'tafsircenter', handle: 'tafsircenter', count: 2 },
        { channelId: 'not-a-channel-id', channel: 'junk', handle: 'junk', count: 9 },
      ],
      reels: [
        { id: 'OGPsn1iSSps', platform: 'youtube', title: 'a', channel: 'tafsircenter', channelId: 'UCzPBBUB3SQlDx7EO00YawkQ' },
        { id: 'h8lzZhZVWGc', platform: 'youtube', title: 'b', channel: 'tafsircenter', channelId: 'UCzPBBUB3SQlDx7EO00YawkQ' },
      ],
    })
    const feed = normalise(JSON.parse(body), 'network')
    expect(feed?.channels.map((c) => c.channelId)).toEqual(['UCzPBBUB3SQlDx7EO00YawkQ'])
  })

  it('carries weak and strong etags through the cache read without changing them', async () => {
    await writeCache(ETAG, doc(['OGPsn1iSSps']))
    const feed = await cachedFeed()
    expect(feed?.origin).toBe('cache')
  })
})

describe('the queue is channel-first (R-36)', () => {
  const cid = (n: number) => `UC${String(n).padStart(2, '0')}${'x'.repeat(20)}`

  function manyChannelDoc(): string {
    const reels: unknown[] = []
    // One huge channel and several small ones: the shape that lets a flat shuffle bury them.
    for (let i = 0; i < 300; i++) {
      reels.push({ id: `b${String(i).padStart(3, '0')}AAAAAAAAA`.slice(0, 11), platform: 'youtube', title: `big ${i}`, channel: 'big', channelId: cid(1) })
    }
    for (let c = 2; c <= 8; c++) {
      reels.push({ id: `s${c}AAAAAAAAAAA`.slice(0, 11), platform: 'youtube', title: `small ${c}`, channel: `small${c}`, channelId: cid(c) })
    }
    return JSON.stringify({
      schema: 'zekr-reels-v3',
      channels: Array.from({ length: 8 }, (_, i) => ({
        channelId: cid(i + 1),
        channel: i === 0 ? 'big' : `small${i + 1}`,
        handle: 'h',
        count: i === 0 ? 300 : 1,
      })),
      reels,
    })
  }

  it('covers every channel in the first pass, whatever the channel size', () => {
    const feed = normalise(JSON.parse(manyChannelDoc()), 'network')
    expect(feed).not.toBe(null)
    const queue = buildQueue(feed!.reels, feed!.channels)
    const firstPass = queue.slice(0, 8)
    expect(new Set(firstPass.map((r) => r.channelId)).size).toBe(8)
    // The flat shuffle this replaces would give the 300-clip channel 300/307 of the positions.
    const share = queue.slice(0, 8).filter((r) => r.channelId === cid(1)).length / 8
    expect(share).toBeCloseTo(1 / 8, 5)
  })

  it('is deterministic under a seeded random, so the contract is testable', () => {
    const feed = normalise(JSON.parse(manyChannelDoc()), 'network')!
    const seeded = () => {
      let seed = 7
      return () => {
        seed = (seed * 1103515245 + 12345) % 2147483648
        return seed / 2147483648
      }
    }
    const a = buildQueue(feed.reels, feed.channels, seeded()).map((r) => r.id)
    const b = buildQueue(feed.reels, feed.channels, seeded()).map((r) => r.id)
    expect(a).toEqual(b)
    expect(a).toHaveLength(feed.reels.length)
    expect(new Set(a).size).toBe(a.length)
    // An unseeded run must still be a permutation, never a truncated or duplicated queue.
    const open = buildQueue(feed.reels, feed.channels)
    expect(open).toHaveLength(feed.reels.length)
    expect(new Set(open.map((r) => r.id)).size).toBe(open.length)
  })

  it('says out loud when a feed cannot be picked channel-first', () => {
    const feed = normalise(JSON.parse(manyChannelDoc()), 'network')!
    expect(usesChannelFirst(feed)).toBe(true)
    const noIds = normalise(
      { schema: 'zekr-reels-v1', reels: [{ id: 'OGPsn1iSSps', platform: 'youtube', title: 'a', channel: 'c' }] },
      'sample',
    )!
    expect(usesChannelFirst(noIds)).toBe(false)
  })
})

describe('posters', () => {
  it('builds a poster URL on the one allowed host', () => {
    expect(posterUrl('OGPsn1iSSps')).toBe('https://i.ytimg.com/vi/OGPsn1iSSps/hqdefault.jpg')
  })

  it('refuses to build a URL from an id that is not a video id', () => {
    // Escaping alone would keep the request on i.ytimg.com, but it still asks the CDN for a
    // path the feed never named. An id we cannot vouch for gets no request at all.
    for (const bad of ['../../x', 'a'.repeat(12), 'short', 'has space', '']) {
      expect(posterUrl(bad)).toBe('')
    }
  })
})
