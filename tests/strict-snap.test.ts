// THE STRICT STEP, graded (B57, ORDERS-2026-11-30 §5 first clause): ONE swipe moves EXACTLY ONE reel.
//
// The law this file holds to has one element and two consumers. The tile's own height class IS the
// page's step -- the scroller's content box is the viewport, so a tile at 100% of it is one step --
// and `snap-always` pins `scroll-snap-stop` so a fling cannot carry a reader past a reel. The
// arithmetic that answers "which tile is on screen" reads that very element back, so the CSS side and
// the arithmetic side are ONE law: change the step in one place and the other reddens.
//
// WITNESS SHAPE, and its honest limit. This lane ships no DOM environment (D-14/B31 owns that door),
// so there is NO render here and no simulated fling: QA's shell-leg rule (a rendered census either
// seeds data or names its shell scope) is honoured by having no rendered census at all. Every leg is
// therefore either (a) a SOURCE law read off the page's own bytes -- the class, the pairing, the
// absence family, the four decoder pins -- or (b) ONE MIRRORED ARITHMETIC fired at real offsets,
// where the mirror is spelled out below so the rounding and the clamps are graded as BEHAVIOUR and
// not as a substring. What is NOT graded anywhere here, named so nobody reads it as graded: the FELT
// snap, whether a fling really stops at one reel, and the geometry on glass -- those are E12's device
// legs, and no instrument here pretends a WebView was flung.
//
// `tests/strict-snap.test.ts` is a `.ts` file: JSX is not legal in it, and nothing here mounts.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const pageSource = readFileSync(new URL('../src/pages/FeedPage.tsx', import.meta.url), 'utf8')
const pageLines = pageSource.split('\n')

/** The whole step, as ONE class string on ONE element -- the byte the instrument also pins. */
const TILE_CLASS = 'className="h-full snap-start snap-always"'

/** The decoder's opening byte, byte-pinned by the instrument so a slice has honest anchors. */
const SCROLLER_OPENER = 'const onScroll = (event: UIEvent<HTMLDivElement>) => {'
const HANDLER_OPENER = 'const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {'

/** Every occurrence of a literal, not every line carrying one (NOTE-1's counting law). */
function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

/** The lines carrying a token, 0-based, so a failure can name the line it found. */
function linesWith(source: string, token: string): number[] {
  return source
    .split('\n')
    .map((line, at) => (line.includes(token) ? at : -1))
    .filter((at) => at >= 0)
}

/** A block sliced from its byte-pinned opener to the closing brace at the opener's own indentation. */
function bodyOf(source: string, opener: string): string {
  const lines = source.split('\n')
  const opens = lines.map((line) => line.includes(opener)).indexOf(true)
  expect(opens, `the slice opens at its pinned line: ${opener}`).toBeGreaterThan(-1)
  const line = lines[opens]
  const indent = line.slice(0, line.length - line.trimStart().length)
  const closes = lines.findIndex((one, at) => at > opens && one === `${indent}}`)
  expect(closes, 'and that block closes at the indentation it opened at').toBeGreaterThan(opens)
  return lines.slice(opens, closes + 1).join('\n')
}

/**
 * The page's step arithmetic, MIRRORED ON PURPOSE (the `WINDOW` precedent from B50's witness): the
 * four bytes the instrument pins are the law's SHAPE, and a mirror is what makes a changed rounding
 * or a moved clamp fail HERE as behaviour instead of hiding inside a longer line. It is a copy of
 * the page's formula, not a re-derivation of it: if the two ever disagree, the page is wrong.
 */
function indexFromOffset(offsetPx: number, stepPx: number, queueLength: number): number | null {
  if (stepPx <= 0) return null
  return Math.min(Math.max(Math.round(offsetPx / stepPx), 0), Math.max(queueLength - 1, 0))
}

/** A viewport-ish step in CSS pixels and a queue long enough for the clamps to have work to do. */
const STEP = 800
const QUEUE = 40

describe('the tile IS the step: one element, two consumers', () => {
  it('the step is ONE class string, and the pairing leg pins it to the tile line itself', () => {
    expect(occurrences(pageSource, TILE_CLASS), 'the step is spelled once in the page').toBe(1)
    expect(occurrences(pageSource, 'snap-always'), 'and the stop is written nowhere else').toBe(1)
    // The pairing: the ONE element carrying the stop is the ONE element carrying the key. A stop
    // parked on the outer window satisfies a stylesheet-only witness and leaves the law off the
    // element the law is about -- so it is the same line that must carry both.
    const carrying = pageLines.filter((line) => line.includes('snap-always'))
    expect(carrying, 'exactly one line carries the stop').toHaveLength(1)
    expect(carrying[0].trim(), 'and that line IS the keyed tile').toMatch(/^<article key=.*snap-always/)
    expect(
      pageLines.filter((line) => /<article key=.*snap-always/.test(line)).length,
      'the tile line carries the step and the stop together, once',
    ).toBe(1)
  })

  it('the partial-height step byte is GONE from the page, not merely unused', () => {
    expect(occurrences(pageSource, '70vh'), 'the B55 partial step left the file entirely').toBe(0)
    expect(pageSource, 'no arbitrary min-height step is smuggled in beside it').not.toContain('min-h-[')
    expect(occurrences(pageSource, 'h-full'), 'the whole-viewport step is the one height class').toBe(1)
  })

  it('the window is one viewport and the scroller is the ONE box between window and tile', () => {
    expect(
      linesWith(pageSource, 'className="relative flex h-dvh w-full flex-col bg-black text-white"'),
      'the window line is written once',
    ).toHaveLength(1)
    expect(occurrences(pageSource, 'overflow-y-auto'), 'exactly one scrolling box exists').toBe(1)
    const scroller = pageLines.filter((line) => line.includes('overflow-y-auto'))
    expect(scroller, 'and it is one line').toHaveLength(1)
    expect(scroller[0], 'that box is the flex child that gets the leftover viewport height').toContain('flex-1')
    expect(scroller[0], 'and min-h-0 is what lets it shrink instead of growing past the step').toContain('min-h-0')
    expect(occurrences(pageSource, '<article'), 'ONE tile element is rendered, from the queue map').toBe(1)
  })

  it('the snap is mandatory and never a suggestion: proximity and none are absent', () => {
    expect(occurrences(pageSource, 'snap-mandatory'), 'the scroller pages mandatorily, once').toBe(1)
    expect(occurrences(pageSource, 'snap-proximity'), 'a suggested snap would let a fling choose').toBe(0)
    expect(occurrences(pageSource, 'snap-none'), 'and no element opts out of snapping').toBe(0)
    expect(occurrences(pageSource, 'onScroll={onScroll}'), 'exactly one decoder is wired').toBe(1)
    expect(
      occurrences(bodyOf(pageSource, SCROLLER_OPENER), 'setActiveIndex'),
      'the decoder owns the cursor decision alone inside itself',
    ).toBe(1)
  })
})

describe('the decoder reads the same step the CSS snaps to', () => {
  it('the four bytes of the step law are each written once, and the readers are not deleted', () => {
    // B59's restatements, NAMED AS RESTATEMENTS (NOTE-1 family law): the step law is unchanged in
    // FORMULA and in SPELLING and it now has TWO consumers -- the decoder that answers who is in
    // view, and the doorway that decides how far to travel. Two consumers, one spelling: a doorway
    // that measured the step a different way would be a second step law, and these counts are what
    // stop that. The offset read below is the UNCHANGED one-reader law and it does not move.
    const stepLaws: [string, number][] = [
      ['const scroller = event.currentTarget', 1],
      ['const step = scroller.firstElementChild?.clientHeight ?? 0', 2],
      ['if (step <= 0) return', 2],
      ['const index = Math.min(Math.max(Math.round(', 1],
    ]
    for (const [token, times] of stepLaws) {
      expect(occurrences(pageSource, token), `${token} is the law, written ${times} time(s)`).toBe(times)
    }
    expect(
      occurrences(pageSource, 'firstElementChild'),
      'the step is measured off the FIRST TILE -- the same element the step class is on -- by both consumers',
    ).toBe(2)
    expect(occurrences(pageSource, 'clientHeight'), 'one height read, two consumers, ONE spelling').toBe(2)
    expect(occurrences(pageSource, 'scrollTop'), 'one offset read, one consumer').toBe(1)
  })

  it('the offset-to-index arithmetic answers one tile per step at real offsets', () => {
    expect(indexFromOffset(0, STEP, QUEUE), 'at rest the cursor is on tile 0').toBe(0)
    expect(indexFromOffset(STEP, STEP, QUEUE), 'one whole step down is tile 1').toBe(1)
    expect(indexFromOffset(STEP - 1, STEP, QUEUE), 'one pixel short of a step is still tile 1').toBe(1)
    expect(indexFromOffset(STEP * 7 + 100, STEP, QUEUE), 'a settled fling reads the tile it landed on').toBe(7)
    expect(indexFromOffset(STEP * 39, STEP, QUEUE), 'the last tile of the tail is reachable').toBe(39)
    expect(indexFromOffset(-STEP, STEP, QUEUE), 'overscroll above tile 0 clamps, never goes negative').toBe(0)
    expect(indexFromOffset(STEP * 900, STEP, QUEUE), 'overscroll below the tail clamps to the last tile').toBe(39)
    expect(indexFromOffset(STEP, STEP, 1), 'a one-tile queue has nowhere to go').toBe(0)
  })

  it('the rounding is load-bearing: a tile half-passed is the tile AHEAD, not the one behind', () => {
    const halfWay = indexFromOffset(STEP / 2, STEP, QUEUE)
    const justUnder = indexFromOffset(STEP / 2 - 1, STEP, QUEUE)
    expect(halfWay, 'exactly half a step already counts as the next tile').toBe(1)
    expect(justUnder, 'one pixel under half a step is still the tile you left').toBe(0)
    expect(
      Math.floor((STEP * 3) / 2 / STEP),
      'a floor would have answered the PREVIOUS tile at 1.5 steps -- which is why this is watched',
    ).toBe(1)
    expect(indexFromOffset((STEP * 3) / 2, STEP, QUEUE), 'the shipped law answers tile 2').toBe(2)
  })

  it('a zero-height or negative-height tile cannot move the cursor at all', () => {
    expect(indexFromOffset(STEP * 5, 0, QUEUE), 'an unmeasurable step is no step: the guard answers').toBeNull()
    expect(indexFromOffset(STEP, -STEP, QUEUE), 'a negative step is refused the same way').toBeNull()
    expect(indexFromOffset(0, 0, QUEUE), 'even at rest a zero step means no answer').toBeNull()
  })
})

describe('the page drives the box EXACTLY ONCE: the programmed-scroll family, narrowed by B59', () => {
  it('every other member of the family is absent, each method with its call bracket', () => {
    // B59 (ORDERS-2026-11-30 §4) narrowed this family BY DESIGN, in the open, and paid for it
    // as this file's role in the field: §4 orders that an ended clip carries the reader to the
    // next reel, and no formulation exists that moves the box while this five-member ban stays
    // whole. So ONE member is admitted at ONE site -- the box's own smooth call, censused to exactly
    // one immediately below -- and every other member stays banned wholesale. The instrument pins
    // the OLD five-token line ABSENT and pins this narrowed loop whole-line (chain legs 40 and 167),
    // which is what makes the narrowing auditable instead of a seat quietly deleting a witness.
    for (const token of ['scrollBy(', 'scroll(', 'scrollIntoView', 'scrollLeft']) {
      expect(occurrences(pageSource, token), `${token} never appears: the page reads, it does not drive`).toBe(0)
    }
    expect(occurrences(pageSource, 'scrollTo('), 'the box is moved by one call, spelled once').toBe(1)
  })

  it('the two READ tokens are censused at one each, so the ban cannot be met by deleting the reader', () => {
    expect(occurrences(pageSource, 'scrollTop'), 'the offset is read exactly once').toBe(1)
    expect(occurrences(pageSource, 'clientHeight'), 'the step is read by the two consumers and nobody else').toBe(2)
    expect(
      bodyOf(pageSource, SCROLLER_OPENER),
      'and both reads live inside the one decoder that uses them',
    ).toMatch(/clientHeight[\s\S]*scrollTop/)
  })

  it('the gesture handler carries no scroll byte at all and takes only the settings door', () => {
    const body = bodyOf(pageSource, HANDLER_OPENER)
    expect(body, 'no scroll token of any spelling inside the handler').not.toMatch(/scroll/i)
    for (const token of ['setActiveIndex', 'advancePast', 'ReelPlayer', 'activeIndex +', 'activeIndex -']) {
      expect(body, `the handler never touches ${token}`).not.toContain(token)
    }
    expect(body, 'the one thing it may do is take the mounted path').toContain("navigate('/settings')")
    const vertical = body.indexOf('isRefreshSwipe')
    const sideways = body.indexOf('isSettingsSwipe')
    expect(vertical, 'it asks the vertical question').toBeGreaterThan(-1)
    expect(sideways, 'and the sideways question').toBeGreaterThan(-1)
    expect(vertical, 'the vertical question is asked FIRST, so a refresh is never swallowed').toBeLessThan(sideways)
  })

  it('the one admitted call moves the box itself, and no stylesheet byte drives it', () => {
    // Why the narrowing is honest and not a loophole: what §4 ordered is the box's OWN motion,
    // spelled ONCE, so the offsets still pass through the page's single offset reader and the snap
    // still settles the way a hand settles it. An instant jump would break that pairing, and a CSS
    // behaviour would move the law into a stylesheet the step law does not read.
    expect(occurrences(pageSource, "behavior: 'smooth'"), 'the smooth option is spelled once, at the one call').toBe(1)
    expect(occurrences(pageSource, 'scroll-behavior'), 'smoothness here is a JS option, never a CSS rule').toBe(0)
    expect(occurrences(pageSource, 'targetPx'), 'the doorway names its target once and hands it over once').toBe(2)
    expect(
      occurrences(pageSource, 'const targetPx = next * step'),
      'the target is the step TIMES a tile count -- the same step the CSS snaps to',
    ).toBe(1)
  })

  it('the stop is spelled as the framework utility, never as a hand-written property', () => {
    expect(pageSource, 'the page names the Tailwind utility, not the CSS property').toContain('snap-always')
    expect(
      occurrences(pageSource, '[scroll-snap-stop'),
      'no arbitrary-property spelling smuggles a private copy of the rule into the page',
    ).toBe(0)
    expect(occurrences(pageSource, 'scroll-snap-stop'), 'the property name lives in the framework, not here').toBe(0)
  })
})
