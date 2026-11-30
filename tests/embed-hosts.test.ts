// B27 QA — the id gate in front of both playback-URL builders.
//
// `tests/feed-source.test.ts` already pins `posterUrl`'s refusal for `'../../x'`, a 12-char id,
// `'short'`, `'has space'` and `''`. What nothing pinned, before this file, was the sharp case: an
// id of EXACTLY eleven characters whose characters are not in `[A-Za-z0-9_-]`. Length alone is not
// the rule, and an eleven-character id carrying `/`, `?`, `#`, `%`, `.` or a look-alike codepoint is
// precisely what a hostile feed row would carry into `src/lib/embeds/hosts.ts`. So the negatives
// below are length-correct by construction: every one of them is 11 code units long except where a
// second entry shows the length leg biting too.
//
// The positive assertions are here so this file cannot be satisfied by a builder that simply
// returns `''` for everything: each builder must produce the exact sanctioned string for a real id.

import { describe, expect, it } from 'vitest'

import { EMBED_ORIGIN, EMBED_PARAMS, POSTER_ORIGIN, embedSrc, posterUrl } from '../src/lib/embeds/hosts'

const GOOD = 'OGPsn1iSSps' // eleven characters, all inside the class
const BAD = [
  // 11 characters, wrong character class — the case the old list never reached.
  'AAAAAAAAA/A',
  'AAAAAAAAA?A',
  'AAAAAAAAA#A',
  'AAAAAAAAA.A',
  'AAAAAAAAA%A',
  'AAAAAAAAA A',
  'AAAAAAAAA\nA',
  'AAAAAAAAA\\A',
  // 11 code units, non-ASCII look-alikes: Cyrillic е/р and a fullwidth Ａ.
  'AAAAAAAAAеA',
  'AAAAAAAAAрA',
  'AAAAAAAAAＡ',
  // URL-shape payloads dressed up as ids.
  '../../../../etc/passwd',
  'a'.repeat(10) + '/',
  'a'.repeat(10) + '?',
  // The length leg, kept so a loosened quantifier is caught too.
  '',
  'O',
  'OGPsn1iSSp', // 10
  'OGPsn1iSSpsX', // 12
  'a'.repeat(12),
  'has space',
  '../../x',
]

describe('embeds/hosts: the video-id gate', () => {
  it('builds the sanctioned poster URL for a real id, on the poster host only', () => {
    expect(posterUrl(GOOD)).toBe(`${POSTER_ORIGIN}/vi/${GOOD}/hqdefault.jpg`)
    expect(posterUrl(GOOD)).toBe('https://i.ytimg.com/vi/OGPsn1iSSps/hqdefault.jpg')
  })

  it('builds the sanctioned IFrame source for a real id, on the privacy-enhanced host', () => {
    expect(embedSrc(GOOD)).toBe(`${EMBED_ORIGIN}/embed/${GOOD}?${new URLSearchParams(EMBED_PARAMS).toString()}`)
    expect(embedSrc(GOOD)).toBe('https://www.youtube-nocookie.com/embed/OGPsn1iSSps?rel=0&playsinline=1&controls=0&iv_load_policy=3&fs=0&disablekb=1')
    // The privacy-enhanced host is the contract. A plain youtube.com source is a different product.
    expect(embedSrc(GOOD)).not.toMatch(/\/\/(www\.)?youtube\.com/)
    expect(embedSrc(GOOD)).toContain('//www.youtube-nocookie.com')
  })

  it('carries the parameter set the card names, and nothing Phase C owns', () => {
    const params = new URLSearchParams(embedSrc(GOOD).split('?')[1])
    expect(Object.fromEntries(params)).toEqual({ rel: '0', playsinline: '1', controls: '0', iv_load_policy: '3', fs: '0', disablekb: '1' })
    // `origin` names this app's own host and `enablejsapi` belongs with the mounting: neither may
    // be spelled in the embed layer. `modestbranding` is retired upstream, so a dead parameter in
    // the one builder is a claim that outlives its author.
    for (const absent of ['origin', 'enablejsapi', 'modestbranding']) {
      expect(params.get(absent)).toBeNull()
    }
  })

  it('returns the empty string for every id outside [A-Za-z0-9_-]{11}, in BOTH builders', () => {
    expect(BAD.every((id) => id.length !== 11 || !/^[A-Za-z0-9_-]{11}$/.test(id))).toBe(true)
    for (const id of BAD) {
      expect(posterUrl(id), `posterUrl(${JSON.stringify(id)})`).toBe('')
      expect(embedSrc(id), `embedSrc(${JSON.stringify(id)})`).toBe('')
    }
  })

  it('lets no malformed id reach a URL by either builder, counted rather than assumed', () => {
    const built = BAD.flatMap((id) => [posterUrl(id), embedSrc(id)]).filter((s) => s !== '')
    expect(built, `hosts.ts built a URL out of a non-id: ${JSON.stringify(built)}`).toEqual([])
    // And the two good-id calls are the only places a URL is produced here.
    expect(posterUrl('AAAAAAAAAAA')).toBe('https://i.ytimg.com/vi/AAAAAAAAAAA/hqdefault.jpg')
    expect(embedSrc('AAAAAAAAAAA')).toContain('/embed/AAAAAAAAAAA?')
  })
})
