/**
 * B28 — the poster guard becomes assertable, and the catalog becomes the only place strings live.
 *
 * Both halves run in vitest's default `node` environment. The structural half renders a component
 * with `renderToStaticMarkup` from `react-dom/server` — react and react-dom are already
 * dependencies — so no DOM library, no `vitest.config.*`, no `test.environment` line (that route is
 * decision D-14, the operator's, filed in `auditor/CARD-DEFECT-B28.md`). The limit that comes with
 * it is stated rather than hidden: the server renderer runs no effects, so these legs pin the
 * branch SHAPE of the guard. They say nothing about `loadFeed`, effect cancellation or cleanup,
 * which are out of this card's scope and belong to the bench.
 *
 * B33 adds a third KIND of leg to this file: a source-shape leg. It reads `src/pages/FeedPage.tsx`
 * as text with `readFileSync` and asserts the page still reaches its posters only through the
 * exported guard, which is the one thing the legs above could not see — they render `PosterSlot` in
 * isolation, so deleting the call site and inlining a raw `img` used to keep the whole suite green.
 * Still no DOM and no environment change: the shape of a source file is not a rendering question,
 * and the DOM environment stays decision D-14 (carded as B31, not taken early here).
 */

import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { posterUrl } from '../src/lib/api'
import { PosterSlot } from '../src/pages/FeedPage'
import { MESSAGES, t, type Lang, type MessageKey } from '../src/i18n/messages'

/** An id-shaped value and the poster string the seam builds for it — pinned, not computed twice. */
const GOOD_ID = 'abc12345678'
const GOOD_POSTER = 'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg'
/** Measured markup of the guard's empty branch, so a class-name or attribute change is a decision. */
const PLACEHOLDER_HTML = '<div class="max-h-[260px] w-full bg-zinc-900" aria-hidden="true"></div>'

describe('poster guard (B28)', () => {
  // --- the pure leg: the decision the guard is built on -------------------------------------
  it('posterUrl builds a URL for an id and nothing at all for anything else', () => {
    expect(posterUrl(GOOD_ID)).toBe(GOOD_POSTER)
    for (const bad of [
      '', 'a', 'abc1234567', 'abc123456789', ' abc12345678', 'abc12345678 ', 'abc12345678\n',
      'abc1234567.', 'abc123456/', '\\abc123456', '//evil.example/x', 'https://evil.example/x',
      'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg',
    ]) {
      expect(posterUrl(bad), `posterUrl(${JSON.stringify(bad)}) must build nothing`).toBe('')
    }
  })

  // --- the structural leg: both branches, in the same run ----------------------------------
  it('an empty poster value renders the aria-hidden placeholder and no img element', () => {
    const html = renderToStaticMarkup(<PosterSlot poster="" />)
    expect(html).toBe(PLACEHOLDER_HTML)
    expect(html).toContain('aria-hidden="true"')
    expect(html.match(/<img/g) ?? [], 'no img anywhere in the empty branch').toHaveLength(0)
  })

  it('a good poster value renders exactly one img whose src is the value it was given', () => {
    const html = renderToStaticMarkup(<PosterSlot poster={GOOD_POSTER} />)
    expect(html.match(/<img/g) ?? [], 'one img').toHaveLength(1)
    expect(html).toContain(`src="${GOOD_POSTER}"`)
    expect(html).not.toContain('aria-hidden')
    expect(html).not.toContain(PLACEHOLDER_HTML)
  })

  // --- teeth: prove the two markup assertions bite, so no one-branch stub can pass ----------
  it('teeth: a tile that always renders an img, and a placeholder hiding one, both fail the empty-value bar', () => {
    // Wrong tiles live HERE, never in src/. Each is wrong in exactly one direction, and the
    // assertion the card demands is what separates them from the real component.
    const AlwaysImg = ({ poster }: { poster: string }) => <img src={poster || GOOD_POSTER} alt="" />
    const HiddenImg = ({ poster }: { poster: string }) => (
      <div aria-hidden="true">
        <img src={poster || GOOD_POSTER} alt="" />
      </div>
    )
    const AlwaysPlaceholder = () => <div className="max-h-[260px] w-full bg-zinc-900" aria-hidden="true" />

    for (const [name, WrongTile] of [['always-img', AlwaysImg], ['img-hidden-inside-placeholder', HiddenImg]] as const) {
      const empty = renderToStaticMarkup(<WrongTile poster="" />)
      expect(empty, `${name}: the empty branch must not carry an img`).toContain('<img')
    }
    // The always-placeholder stub passes the empty bar and fails the good-id bar — which is why
    // both branches are graded in the same run.
    expect(renderToStaticMarkup(<AlwaysPlaceholder />)).toBe(PLACEHOLDER_HTML)
    expect(renderToStaticMarkup(<AlwaysPlaceholder />)).not.toContain(`src="${GOOD_POSTER}"`)

    const real = renderToStaticMarkup(<PosterSlot poster="" />)
    expect(real.match(/<img/g) ?? [], 'the real component clears the bar the stubs miss').toHaveLength(0)
  })
})

describe('poster guard call site (B33)', () => {
  /**
   * The page read as TEXT in the node environment — no DOM, no render, no dependency. B28 made the
   * guard assertable; this closes the hole that left behind. Both halves are needed and neither
   * substitutes for the other: the call-site half cannot see the guard's own markup being moved
   * away, and the one-`img` half cannot see a call site being swapped for a copy of the markup.
   *
   * THE LEG THIS CARD REJECTS, named so nobody re-adds it: `d-zekr` proposed
   * `test -z "$(grep -n '<img' src/pages/FeedPage.tsx || true)"`. It reads rc 1 on the PRISTINE
   * tree, because `PosterSlot` legitimately owns the page's single `img` element (measured by
   * `cl-zekr`, re-fired by `h-zekr` at `9e72c57`, re-fired again by the pen in a scratch copy).
   * Copying it would red a green tree and dangle "delete the guard" as the fix. The honest leg is
   * exactly-one, never zero.
   */
  const pageSource = readFileSync(new URL('../src/pages/FeedPage.tsx', import.meta.url), 'utf8')

  it('FeedPage reaches its posters only through the exported PosterSlot guard', () => {
    // Half 1 — the call site is live. The needle is the card's own grep string:
    // `grep -q '<PosterSlot poster={poster}' src/pages/FeedPage.tsx`.
    expect(pageSource).toContain('<PosterSlot poster={poster}')

    // Half 2 — the page holds exactly ONE `img` literal: the one inside PosterSlot's own definition.
    // `grep -c` counts matching LINES, so the two counts below are asserted separately rather than
    // silently merged. The occurrence count is deliberately the stricter half, and says so: a second
    // `img` smuggled onto the same line as the first fails here even while the instrument's
    // `grep -c` leg would still read 1.
    const imgLines = pageSource.split('\n').filter((line) => line.includes('<img')).length
    const imgOccurrences = pageSource.match(/<img/g) ?? []
    expect(imgLines, 'exactly one line of the page carries an img literal').toBe(1)
    expect(imgOccurrences, 'exactly one img literal in the page').toHaveLength(1)
  })
})

describe('string catalog (B28)', () => {
  /** The seven pairs B28 moved out of `src/pages/FeedPage.tsx`. New keys may join; none may vanish. */
  const MOVED: MessageKey[] = ['loading', 'live', 'cache', 'sample', 'balanced', 'unbalanced', 'empty']

  // What this file does NOT check, said here because it is tempting: whether the AR half is written
  // in Arabic script. That would catch an English string dropped into an `ar:` slot, and it would
  // also go red for a legitimate proper-noun or numeral pair, on a card that never touched i18n.
  // The card's leg is that both halves exist and are not blank; content is the operator's review.

  it('every catalog entry is a pair: exactly en and ar, both non-empty strings', () => {
    const keys = Object.keys(MESSAGES) as MessageKey[]
    expect(keys.length, 'the catalog is not empty').toBeGreaterThan(0)
    for (const key of keys) {
      const entry = MESSAGES[key]
      expect(Object.keys(entry).sort(), `${key} carries exactly two languages`).toEqual(['ar', 'en'])
      for (const lang of ['en', 'ar'] as Lang[]) {
        const value: string = entry[lang]
        expect(typeof value, `${key}.${lang} is a string`).toBe('string')
        expect(value.trim(), `${key}.${lang} is not blank`).not.toBe('')
      }
      expect(entry.en, `${key}: AR is not a copy of EN`).not.toBe(entry.ar)
    }
  })

  it('the seven pairs that left the page are all present, both halves, read through t()', () => {
    expect(MOVED).toHaveLength(7)
    for (const key of MOVED) {
      expect(t(key, 'en'), `${key}.en`).not.toBe('')
      expect(t(key, 'ar'), `${key}.ar`).not.toBe('')
    }
    for (const key of Object.keys(MESSAGES) as MessageKey[]) {
      expect(t(key, 'en')).toBe(MESSAGES[key].en)
      expect(t(key, 'ar')).toBe(MESSAGES[key].ar)
    }
  })
})
